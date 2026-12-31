import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { micInUse } from '@/lib/stopMusicOnOpen';
import { pauseVoiceNotes } from '@/features/voice/nowPlaying';
import { isMicOff, micSwitchRead } from '@/features/voice/micSwitch';
import { packLevels, toLevel } from '@/features/voice/levels';
import { stayAwake } from '@/lib/stayAwake';

/** Longest voice note: two minutes, then it stops by itself. */
export const VOICE_LIMIT_MS = 120_000;

/*
 * What a browser records in. Left to itself it records WebM, which an iPhone
 * cannot play at all (the note sat silent there), so it is asked for MP4 with
 * AAC sound, which every phone plays: Safari makes it, and Chrome and Edge do
 * on most computers. A browser that can't (Firefox, say) offers no mic, so it
 * never sends a voice note half the chat can't hear. Phones record M4A (AAC)
 * already.
 */
const WEB_VOICE_TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4;codecs="mp4a.40.2"'];
const webVoiceType = Platform.OS === 'web' && typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
  ? WEB_VOICE_TYPES.find((type) => { try { return MediaRecorder.isTypeSupported(type); } catch { return false; } })
  : undefined;
/** Whether voice notes can be recorded here: always on a phone; in a browser, only one that records MP4 (see above). */
export const canRecordVoice = Platform.OS !== 'web' || !!webVoiceType;
const VOICE_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  // How loud it is comes with the recorder's state, for the bars.
  isMeteringEnabled: true,
  ...(webVoiceType ? { web: { ...RecordingPresets.HIGH_QUALITY.web, mimeType: webVoiceType } } : null),
};
/** How often the loudness is read: one bar each time. */
const LEVEL_EVERY_MS = 80;
const NATIVE = Platform.OS !== 'web';
/** In a browser, the longest time between two ticks of the clock below while awake: any more, and the computer slept. */
const ASLEEP_MS = 10_000;
/** Who keeps the screen on (lib/stayAwake). */
const AWAKE_TAG = 'voice-note';

/** A finished recording: the file, how long it runs, and its bars (voice/levels). */
export interface VoiceRecording { uri: string; ms: number; levels?: string }
/** The recording's loudness as it goes, read by the bars alone so nothing else redraws with each word. */
export interface LiveLevels { now: () => number[]; watch: (onLevel: () => void) => () => void }

/**
 * Recording a voice note, on the phone or in a browser. The microphone is
 * asked for the first time, not before. `finish` hands back the recording
 * (anything under half a second counts as a slip and is dropped).
 */
export function useVoiceRecorder() {
  const recorder = useAudioRecorder(VOICE_OPTIONS);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const startedAt = useRef(0);
  /**
   * How long it has recorded. A phone's recorder stops while the app is away (the lock button, a call, another app) and
   * goes on when it is back, so its own clock says: by the clock on the wall a note left for two minutes was sent by
   * itself on coming back, and a shorter one went out minutes long. A browser's goes on meanwhile, except while the
   * computer sleeps: its time is added up tick by tick, and the time asleep left out.
   */
  const awake = useRef({ ms: 0, at: 0, slept: false });
  const ranFor = () => {
    const wall = Date.now() - startedAt.current;
    if (!NATIVE) {
      const sum = awake.current;
      const since = Date.now() - sum.at;
      sum.at = Date.now();
      if (since > ASLEEP_MS) sum.slept = true;
      else sum.ms += Math.max(0, since);
      return sum.ms;
    }
    try { const ms = recorder.getStatus().durationMillis; return ms > 0 ? Math.min(ms, wall) : wall; } catch { return wall; /* the recorder is being let go */ }
  };
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const live = useRef(false);
  /**
   * What a browser had recorded when it ended the recording by itself (the microphone was unplugged, or taken away): kept
   * as it comes, for Send. The recorder itself waits, on Send and on the bin, for a sound that has come already, and both
   * waited for good (sweep Dec 30).
   */
  const cutOff = useRef<{ uri: string; ms: number } | null>(null);
  const browserRecorder = () => (NATIVE ? null : (recorder as unknown as { mediaRecorder?: MediaRecorder | null }).mediaRecorder ?? null);
  const heard = useRef<number[]>([]);
  const watchers = useRef(new Set<() => void>());
  const listen = useRef<ReturnType<typeof setInterval> | null>(null);
  const levels = useMemo<LiveLevels>(() => ({
    now: () => heard.current,
    watch: (onLevel) => { watchers.current.add(onLevel); return () => { watchers.current.delete(onLevel); }; },
  }), []);
  const stopListening = () => { if (listen.current) clearInterval(listen.current); listen.current = null; };
  // Counts every start and finish, so a start still getting ready (the
  // microphone question up, the phone slow to set up) knows it was let go
  // of or thrown away meanwhile, and records nothing.
  const gen = useRef(0);
  const lastStart = useRef(0);
  // The phone's sound is still set up for the microphone by a start here. Left that way it mixes with other apps' sound,
  // and no clip of ours could stop the person's music (ClipVideo) until the next voice note was sent or binned.
  const micMode = useRef(false);
  // The phone's microphone question is up (the first voice note ever): a hold that ends meanwhile was ended by it.
  const asking = useRef(false);
  // The start before this one, still letting go of the microphone: two quick taps never set it up at once.
  const settled = useRef<Promise<void>>(Promise.resolve());
  /**
   * Lets go of a microphone that was opened but never (or no longer) recorded from. A browser keeps it open, its red
   * dot showing, until each sound track is stopped; Android won't set a recorder up twice without a stop between.
   */
  const letGo = async () => {
    try {
      if (Platform.OS === 'web') (recorder as unknown as { stream?: MediaStream | null }).stream?.getTracks().forEach((track) => track.stop());
      else await recorder.stop();
    } catch { /* nothing to let go of */ }
  };
  /** Back to playing through the speaker, not the earpiece. */
  const toSpeaker = () => {
    micMode.current = false;
    micInUse(micMode, false);
    return setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
  };

  // The box going away mid-recording, or while a start is still getting ready (the chat left without Send or the bin):
  // a start still waiting records nothing, and the phone's sound is set back for playing.
  useEffect(() => () => {
    if (tick.current) clearInterval(tick.current);
    stopListening();
    gen.current += 1;
    // (A phone's recorder goes with the box; a browser's has to be told.)
    if (live.current) stayAwake(AWAKE_TAG, false);
    if (live.current && Platform.OS === 'web') void letGo();
    live.current = false;
    if (micMode.current) void toSpeaker();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async (): Promise<'ok' | 'denied' | 'failed' | 'cancelled'> => {
    const mine = ++gen.current;
    lastStart.current = mine;
    // Turned off meanwhile (features/voice/micSwitch) counts as called off.
    const stale = () => gen.current !== mine || isMicOff();
    // A browser that can only record what an iPhone can't play records nothing (the mic isn't offered there).
    if (!canRecordVoice) return 'failed';
    // A voice note playing in the chat pauses, so it never plays over the recording (features/voice/nowPlaying).
    pauseVoiceNotes();
    const before = settled.current;
    let done = () => {};
    settled.current = new Promise((resolve) => { done = resolve; });
    try {
      await micSwitchRead;
      if (isMicOff()) return 'cancelled';
      asking.current = true;
      const permission = await requestRecordingPermissionsAsync().finally(() => { asking.current = false; });
      if (!permission.granted) return 'denied';
      await before;
      if (stale()) return 'cancelled';
      micMode.current = true;
      // The app coming back to the front meanwhile leaves the microphone's setting alone (it would stop the recording).
      micInUse(micMode, true);
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      let opened = false;
      if (!stale()) { await recorder.prepareToRecordAsync(); opened = true; }
      if (stale()) {
        if (opened) await letGo();
        // Back to playing through the speaker, unless a newer start has the microphone now.
        if (lastStart.current === mine) await toSpeaker();
        return 'cancelled';
      }
      cutOff.current = null;
      browserRecorder()?.addEventListener('dataavailable', (e) => {
        // (Ended here, by Send, the bin or leaving: the recorder has it.)
        if (!live.current || gen.current !== mine) return;
        cutOff.current = { uri: URL.createObjectURL(e.data), ms: Math.min(VOICE_LIMIT_MS, ranFor()) };
        if (tick.current) { clearInterval(tick.current); tick.current = null; }
        stopListening();
      });
      recorder.record();
      live.current = true;
      startedAt.current = Date.now();
      awake.current = { ms: 0, at: startedAt.current, slept: false };
      setElapsed(0);
      setRecording(true);
      stayAwake(AWAKE_TAG, true);
      tick.current = setInterval(() => {
        const ms = ranFor();
        // One the computer slept through is never sent by itself (it stops at the limit, and waits there for Send or the bin):
        // whoever opened the computer again may not know it was still going.
        if (awake.current.slept && ms >= VOICE_LIMIT_MS) {
          if (tick.current) { clearInterval(tick.current); tick.current = null; }
          stopListening();
          try { recorder.pause(); } catch { /* the recorder is being let go */ }
          setElapsed(VOICE_LIMIT_MS - 1);
          return;
        }
        setElapsed(ms);
      }, 200);
      heard.current = [];
      stopListening();
      listen.current = setInterval(() => {
        try {
          const now = recorder.getStatus();
          // (Stopped while the app is away: no bars for it.)
          if (NATIVE && !now.isRecording) return;
          heard.current.push(toLevel(now.metering));
        } catch { return; /* the recorder is being let go */ }
        watchers.current.forEach((w) => w());
      }, LEVEL_EVERY_MS);
      return 'ok';
    } catch {
      await letGo();
      // It could not start once the phone was set up for the microphone (busy with a call, say): set back for playing,
      // unless a newer start has the microphone now.
      if (micMode.current && lastStart.current === mine) await toSpeaker();
      return stale() ? 'cancelled' : 'failed';
    } finally {
      // Called off while the start before it still had the microphone's setting: that one left it to this one to set back.
      await before;
      if (!live.current && micMode.current && lastStart.current === mine) await toSpeaker();
      done();
    }
  };

  const finish = async (): Promise<VoiceRecording | null> => {
    // Also calls off a start still getting ready.
    gen.current += 1;
    if (!live.current) return null;
    live.current = false;
    if (tick.current) { clearInterval(tick.current); tick.current = null; }
    stopListening();
    const levels = packLevels(heard.current);
    const cut = cutOff.current;
    cutOff.current = null;
    const over = !!cut || browserRecorder()?.state === 'inactive';
    const ms = cut ? cut.ms : Math.min(VOICE_LIMIT_MS, ranFor());
    stayAwake(AWAKE_TAG, false);
    if (!over) try { await recorder.stop(); } catch { /* already stopped */ }
    setRecording(false);
    setElapsed(0);
    await toSpeaker();
    const uri = over ? cut?.uri : recorder.uri;
    return uri && ms >= 500 ? { uri, ms, ...(levels ? { levels } : null) } : null;
  };

  /** Whether a start is waiting on the phone's microphone question (asked the first time only). */
  const isAsking = () => asking.current;

  return { start, finish, recording, elapsed, isAsking, levels };
}

export const clock = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
