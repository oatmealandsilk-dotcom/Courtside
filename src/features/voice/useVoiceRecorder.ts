import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { micInUse } from '@/lib/stopMusicOnOpen';
import { pauseVoiceNotes } from '@/features/voice/nowPlaying';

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
const VOICE_OPTIONS: RecordingOptions = webVoiceType
  ? { ...RecordingPresets.HIGH_QUALITY, web: { ...RecordingPresets.HIGH_QUALITY.web, mimeType: webVoiceType } }
  : RecordingPresets.HIGH_QUALITY;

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
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const live = useRef(false);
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
    gen.current += 1;
    if (micMode.current) void toSpeaker();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async (): Promise<'ok' | 'denied' | 'failed' | 'cancelled'> => {
    const mine = ++gen.current;
    lastStart.current = mine;
    const stale = () => gen.current !== mine;
    // A browser that can only record what an iPhone can't play records nothing (the mic isn't offered there).
    if (!canRecordVoice) return 'failed';
    // A voice note playing in the chat pauses, so it never plays over the recording (features/voice/nowPlaying).
    pauseVoiceNotes();
    try {
      asking.current = true;
      const permission = await requestRecordingPermissionsAsync().finally(() => { asking.current = false; });
      if (!permission.granted) return 'denied';
      if (stale()) return 'cancelled';
      micMode.current = true;
      // The app coming back to the front meanwhile leaves the microphone's setting alone (it would stop the recording).
      micInUse(micMode, true);
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      if (!stale()) await recorder.prepareToRecordAsync();
      if (stale()) {
        // Back to playing through the speaker, unless a newer start has the microphone now.
        if (lastStart.current === mine) await toSpeaker();
        return 'cancelled';
      }
      recorder.record();
      live.current = true;
      startedAt.current = Date.now();
      setElapsed(0);
      setRecording(true);
      tick.current = setInterval(() => setElapsed(Date.now() - startedAt.current), 200);
      return 'ok';
    } catch {
      // It could not start once the phone was set up for the microphone (busy with a call, say): set back for playing,
      // unless a newer start has the microphone now.
      if (micMode.current && lastStart.current === mine) await toSpeaker();
      return stale() ? 'cancelled' : 'failed';
    }
  };

  const finish = async (): Promise<{ uri: string; ms: number } | null> => {
    // Also calls off a start still getting ready.
    gen.current += 1;
    if (!live.current) return null;
    live.current = false;
    if (tick.current) { clearInterval(tick.current); tick.current = null; }
    const ms = Math.min(VOICE_LIMIT_MS, Date.now() - startedAt.current);
    try { await recorder.stop(); } catch { /* already stopped */ }
    setRecording(false);
    setElapsed(0);
    await toSpeaker();
    const uri = recorder.uri;
    return uri && ms >= 500 ? { uri, ms } : null;
  };

  /** Whether a start is waiting on the phone's microphone question (asked the first time only). */
  const isAsking = () => asking.current;

  return { start, finish, recording, elapsed, isAsking };
}

export const clock = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
