import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { VideoView, createVideoPlayer, type SurfaceType, type VideoPlayer } from 'expo-video';
import { videoSource } from '@/lib/videoSource';
import { linkState, noteClipLoad } from '@/lib/netSpeed';
import { useIsFocusedNow } from '@/lib/useIsFocused';
import { useWindowsHeld } from '@/features/feed/feedWindows';
import { forgetLeft, noteLeft, peekLeft, takeLeft } from '@/features/feed/clipResume';
import { RELEASE_LATER_MS, noteClipCovered, noteClipFirstFrame, noteClipPlaying, reelHoldsPlayers } from '@/features/feed/reelHandOver';
import { usePageLeaving } from '@/features/feed/pageLeaving';
import { setSoundMuted } from '@/features/feed/sound';
import {
  EARLY_STALL_MS, PRELOAD_SECONDS, STALL_CONFIRM_MS, decideStart, heavyTrack, noteEarlyStall, noteOpeningCached,
  openingCached, quickStartOn, stalledEarly, type StartProbe, type TrackInfo,
} from '@/features/feed/quickStart';

/**
 * A clip on a phone. Plays on its own and loops, the way a feed expects —
 * `active` is the only control the page has over it. A trimmed clip loops
 * over the part its author kept.
 */
export interface ClipVideoHandle {
  seek: (seconds: number) => void;
  /** The native player, for a second view of the same stream (full screen). */
  player: VideoPlayer | null;
  /**
   * Shows the player here again after a second view of it has gone (Android):
   * there a player is drawn in one view at a time, and the full-screen view
   * took it away from this one without handing it back.
   */
  reattach: () => void;
}

/**
 * Every live player on the phone. Only one clip may make sound at a time,
 * so the one that starts silences every other one first — whatever state
 * the others were left in by a fast flick or a feed rebuild.
 */
const livePlayers = new Set<VideoPlayer>();

/** The clip that started last (one plays at a time): the only one that may carry on by itself after the phone paused it (`yieldsToMusic`). */
let lastStarted: VideoPlayer | null = null;
/** How long a clip must stay stopped, while it should be playing and nothing of ours stopped it, to count as paused by the phone. */
const YIELD_CHECK_MS = 700;

/**
 * The app is not in front: on its way to the background, or covered by the
 * phone itself — the app switcher, Control Centre, Notification Centre, Siri,
 * a call taking the whole screen. The toolkit stops its players only once
 * the app is fully in the background, so until then a clip would carry on,
 * sound and all, behind whatever the phone is showing. An unknown state (the
 * first instant of a launch) counts as in front, so nothing waits on it.
 */
const away = () => AppState.currentState === 'background' || AppState.currentState === 'inactive';

/** Android's default drawing surface for a clip (an iPhone ignores it). */
const ANDROID_SURFACE: SurfaceType | undefined = Platform.OS === 'android' ? 'textureView' : undefined;

export const ClipVideo = forwardRef<ClipVideoHandle, {
  uri: string; poster?: string; active?: boolean; muted?: boolean; paused?: boolean; fit?: 'cover' | 'contain';
  trimStart?: number; trimEnd?: number; speed?: number; volume?: number;
  onProgress?: (fraction: number, seconds: number, length: number) => void;
  onReady?: (ready: boolean) => void;
  onSize?: (width: number, height: number) => void;
  onGone?: () => void;
  onFailed?: (atLoad: boolean) => void;
  held?: boolean;
  surfaceType?: SurfaceType;
  onFirstFrame?: () => void;
  onSoundRefused?: () => void;
  yieldsToMusic?: boolean;
  startWhenShown?: boolean;
  card?: boolean;
}>(function ClipVideo({ uri, active: wanted = true, muted = true, paused = false, fit = 'cover', trimStart = 0, trimEnd, speed, volume, onProgress, onReady, onSize, onGone, onFailed, held = false, surfaceType, onFirstFrame, yieldsToMusic = false, startWhenShown = false, card = false }: {
  uri: string; poster?: string; active?: boolean; muted?: boolean; paused?: boolean; fit?: 'cover' | 'contain';
  trimStart?: number; trimEnd?: number;
  /** The author's playback edits, honoured by the player rather than cut into the file: a rate (1 is normal) and a level (0–1). */
  speed?: number; volume?: number;
  /** How far through the clip it is, 0..1, a few times a second. */
  onProgress?: (fraction: number, seconds: number, length: number) => void;
  /** True once the clip has its first frame and can play; false while it fetches. */
  onReady?: (ready: boolean) => void;
  /** The video's own width and height in pixels, once known. */
  onSize?: (width: number, height: number) => void;
  /** Its player was freed (the page left, or the clip changed): whatever it had fetched is gone with it. */
  onGone?: () => void;
  /**
   * It could not load, told once per player and just before `onReady(true)`: `atLoad`, before it ever had a picture
   * to show (its page keeps the cover up); false, it stopped part way and holds its last frame. A new player (a new
   * `key`) is the way to try again.
   */
  onFailed?: (atLoad: boolean) => void;
  /**
   * The clip is on the comments stage: it counts as on top although the
   * comments page is over it, so it plays on, shrunk above the sheet.
   */
  held?: boolean;
  /** Android only: 'textureView' can be shrunk and moved smoothly (the comments stage); the default can't. */
  surfaceType?: SurfaceType;
  /** Its first frame is on screen (the card's cover can go). */
  onFirstFrame?: () => void;
  /** A browser's only (ClipVideo.web): a phone never refuses to play with sound. */
  onSoundRefused?: () => void;
  /**
   * iPhone, a silent clip card playing by itself (features/motion/moveIn's FEED_AUTOPLAY): it stops the person's music
   * as it starts, as every clip of ours does, but if the person starts their music again while it plays (AirPods, an
   * Apple Watch, the car), the phone pauses it for that music; it then plays on, still silent, beside the music rather
   * than holding a frozen frame. Its next start stops the music again.
   */
  yieldsToMusic?: boolean;
  /**
   * A silent card made ahead (features/motion/moveIn's INSTANT_VIDEO): once wanted, it starts as soon as its player has its
   * first frame and says it can play, rather than waiting for its first seconds to be counted in. (Playing at the first
   * frame alone, before the player says it can play, held a frozen frame for most of a second: simulator, Dec 1.)
   */
  startWhenShown?: boolean;
  /**
   * A clip card playing by itself (features/feed/postVideos): it goes by what its card shows, never by the swipe rule
   * (clipResume). Held still by its list, it carries on from the frame it stands on, however long that took; a new
   * player always starts from the first kept frame, the one the card has shown until then.
   */
  card?: boolean;
}, ref) {
  // Plays only on the screen you are looking at: a page pushed over this one
  // (a profile, a thread, the comments) or a tab slid off screen holds it,
  // whatever the page that drew it asked for, and it carries on when you
  // come back. A clip's own page needs to say nothing for this. The one
  // exception is the comments stage, which keeps its clip playing above it.
  // Covered, it stops in the same go as the page opening over it, also with taps answering sooner (useIsFocusedNow).
  // On a feed page a swipe has just been decided away from, it stops (silent
  // first) as the finger lifts, before the next page has landed (pageLeaving).
  // The Feed's windows up: held on this frame, and on from it when they close (features/feed/feedWindows).
  const windowsHeld = useWindowsHeld();
  const onTop = (useIsFocusedNow() && !windowsHeld) || held;
  const leaving = usePageLeaving();
  const active = wanted && onTop && !leaving;
  // The player is made and freed by hand rather than by the toolkit's hook:
  // the hook freed a still-playing player when a page left the feed, and
  // its sound could run on after. Here it is silenced and stopped first,
  // then freed.
  const player = useMemo(() => {
    const p = createVideoPlayer(videoSource(uri));
    // Looping is done by hand below, so a trimmed clip loops back to the
    // start its author kept rather than to the very beginning.
    p.loop = false;
    p.muted = true;
    p.timeUpdateEventInterval = 0.2;
    // The person's music stops once a clip of ours plays, as Instagram's does (owner, Nov 30: "Music or stuff playing in
    // background like YouTube music, should stop like instagrams"): every clip, a silent one too (a clip card playing by
    // itself in a feed), from the moment it plays, never while it only waits (its cover, a page fetched ahead, the app
    // just opened). That is the iPhone player's 'doNotMix': expo-video turns the phone's sound over to us (a session that
    // does not mix) only while a player so set is actually playing, muted or not, and never hands it back, so the music
    // stays stopped until the person starts it again, as with Instagram (a silent card then plays on beside it:
    // yieldsToMusic). It is the iPhone player's own default already (expo-video 57's docs say 'auto', which would let a
    // muted clip leave the music on): said here so the rule never rests on an unwritten default. Our own sound is as
    // before (heard with the phone on silent too); Android as it was.
    if (Platform.OS === 'ios') { try { p.audioMixingMode = 'doNotMix'; } catch { /* an older player: its default, the same */ } }
    // A card's trimmed clip waits at its kept start from the outset (expo-video keeps the move till the clip is set): sent
    // there only once it can play (below), a quick link drew the part its author cut off first (review, Dec 14).
    if (card && trimStart > 0.05) { try { p.currentTime = trimStart; } catch { /* sent there below */ } }
    return p;
  }, [uri]); // eslint-disable-line react-hooks/exhaustive-deps
  // Whether this clip's opening was on the phone before this player asked for it (primed ahead,
  // or fetched by an earlier page this session): read once, as the player is made, so its own
  // fetch never counts (features/feed/quickStart).
  const openingWasIn = useMemo(() => openingCached(uri), [uri]);
  // Whether its picture is heavy (HDR, or a camera file's data rate), once the player says.
  const track = useRef<'unknown' | 'light' | 'heavy'>('unknown');
  const noteTrack = (info: TrackInfo | null | undefined) => {
    if (!info || track.current === 'heavy') return;
    track.current = heavyTrack(info) ? 'heavy' : 'light';
  };
  // The viewer paused the clip on the page itself, moved it by hand while it
  // was stopped, or a page was pushed over it: the next play carries on from
  // exactly where it stands instead of following the swipe rule (clipResume).
  const playFromHere = useRef(false);
  // Whether the current wish to play has already been honoured: the
  // readiness clock and the status event can both fire, and a second start
  // must not seek the clip back to its beginning.
  const started = useRef(false);
  // This player plays on beside the person's own music (yieldsToMusic), until its next start.
  const gaveWay = useRef(false);
  const cardRef = useRef(card);
  cardRef.current = card;
  // When the clip last came on screen: the swipe rule counts from then, even
  // if the player was still loading and only starts a moment later.
  const wantedAt = useRef(0);
  const latestGone = useRef(onGone);
  latestGone.current = onGone;
  useEffect(() => () => {
    // Freed while it was the clip on screen (the feed rebuilt its pages, or a
    // page above yours went away): its spot is kept, so the player built in
    // its place carries on from there rather than starting over.
    if (started.current || playFromHere.current) { try { if (!cardRef.current) noteLeft(uri, player.currentTime); noteClipCovered(uri, player.currentTime, player); } catch { /* already freed */ } }
    // (Muted only if it is not: saying it again sets the phone's sound up anew, under a voice note just begun.)
    try { if (!player.muted) player.muted = true; player.pause(); } catch { /* already freed */ }
    // A moved-in reel shrinking back (features/feed/reelHandOver): its picture keeps this player's last frame until it has
    // landed, so the player is let go a moment later rather than leaving a blank page to shrink. Silent and still already.
    const free = () => { try { player.release(); } catch { /* already freed */ } };
    if (reelHoldsPlayers()) setTimeout(free, RELEASE_LATER_MS); else free();
    // The feed shows the page's cover again if it is rebuilt: a new player starts its fetch from nothing.
    latestGone.current?.();
  }, [player]);
  // The native player can be freed before a late effect reaches it; a call
  // on a freed player must be a no-op, not a crash in the feed.
  const safely = (work: () => void) => { try { work(); } catch { /* player already released */ } };
  const latestProgress = useRef(onProgress);
  latestProgress.current = onProgress;
  const latestReady = useRef(onReady);
  latestReady.current = onReady;
  const latestFailed = useRef(onFailed);
  latestFailed.current = onFailed;
  const latestSize = useRef(onSize);
  latestSize.current = onSize;
  useEffect(() => {
    track.current = 'unknown';
    const report = (info: (TrackInfo & { size?: { width: number; height: number } }) | null | undefined) => {
      const was = track.current;
      noteTrack(info);
      // Known only now (an iPhone names the track a moment after it says the clip can play): look again.
      if (was !== track.current && quickStartOn()) checkNow.current();
      const size = info?.size;
      if (size && size.width > 0 && size.height > 0) latestSize.current?.(size.width, size.height);
    };
    safely(() => report((player as unknown as { videoTrack?: (TrackInfo & { size?: { width: number; height: number } }) | null }).videoTrack));
    const a = player.addListener('sourceLoad', ({ availableVideoTracks }) => report(availableVideoTracks?.[0]));
    const b = player.addListener('videoTrackChange', ({ videoTrack }) => report(videoTrack));
    return () => { a.remove(); b.remove(); };
  }, [player]); // eslint-disable-line react-hooks/exhaustive-deps
  // A clip is "ready" only once its first seconds are actually fetched, not
  // merely once the player can name it. Clips straight off a phone's camera
  // are heavy (a 13 Mb/s HDR file was seen), and starting one on a thin
  // buffer ran the small sound track while the picture stalled on its first
  // frame. So a clip counts as loaded once its first three seconds are in.
  // The one on screen may start sooner, once about a second is in, where that
  // is safe: a quick link or its opening already on the phone, a light clip,
  // and no early stall this session (the quick rule, admins first:
  // features/feed/quickStart). A page waiting off screen still reports ready
  // only once its three seconds are in, so the Feed's next fetches wait for it
  // as before. The wish to play is kept, and honoured the moment enough is in.
  const wantPlay = useRef(false);
  const begin = useRef<() => void>(() => undefined);
  // Where the clip waits before it plays, and so where its first seconds are fetched from.
  const placedAt = useRef(trimStart);
  /** What the player says right now: its state, length and how far it is fetched; null if it cannot say. */
  const probe = (): StartProbe | null => {
    let now: StartProbe | null = null;
    safely(() => { now = { status: player.status, length: player.duration || 0, buffered: player.bufferedPosition, from: placedAt.current }; });
    return now;
  };
  // Its first three seconds (or all of it) are in.
  const loadedRef = useRef(false);
  const readyRef = useRef(false);
  // When it last started on the quick rule, before its three seconds were in (0: it did not): a
  // stall soon after says the link cannot keep up with a quick start (below).
  const quickFrom = useRef(0);
  // Where that quick start began: only a wait after the picture has moved on from here is a stall.
  const quickAt = useRef(0);
  // The readiness check, run at once when the clip comes on screen or the app comes back, not at the next tick.
  const checkNow = useRef<() => void>(() => undefined);
  // Its first frame is drawn (startWhenShown).
  const framed = useRef(false);
  const startWhenShownRef = useRef(startWhenShown);
  startWhenShownRef.current = startWhenShown;
  useEffect(() => { framed.current = false; }, [player]);
  useEffect(() => {
    readyRef.current = false;
    loadedRef.current = false;
    placedAt.current = trimStart;
    const askedAt = Date.now();
    // Only the first time this player is in says anything about the
    // connection: a later stall, or the wait after a loop's jump back, would
    // record the whole time since the page was built and make a fast
    // connection look slow.
    let measured = false;
    // A trimmed clip waits at the start its author kept, not at the very
    // beginning: that is the frame it shows before it plays, the part it
    // fetches ahead, and where it starts without a jump. Done once, as soon
    // as the player can take a move. A player built while its clip is already
    // the one on screen, coming back within the swipe rule's few seconds (the
    // feed rebuilt its pages under you), waits at the spot it is about to
    // carry on from instead, so it fetches from there and starts without a
    // second wait. A page built off screen still waits at the start.
    let placed = false;
    // Said once that it could not load (onFailed).
    let toldFailed = false;
    // Checked on a short clock until it is in; the player has no event for buffering progress.
    const check = () => {
      if (!placed && !started.current && !playFromHere.current) {
        safely(() => {
          if (player.status !== 'readyToPlay') return;
          placed = true;
          const at = (wantPlay.current && !cardRef.current ? peekLeft(uri, wantedAt.current) : null) ?? trimStart;
          placedAt.current = at;
          if (Math.abs(player.currentTime - at) > 0.05) player.currentTime = at;
        });
      }
      // A video that cannot load (a link that only ever worked on the phone
      // that made it) counts as arrived: the page shows, with its poster,
      // instead of holding the reader on a placeholder for good.
      let failed = false;
      try { failed = player.status === 'error'; } catch { /* player already released */ }
      if (track.current === 'unknown' && quickStartOn()) safely(() => noteTrack((player as unknown as { videoTrack?: TrackInfo | null }).videoTrack));
      // Off screen: ready once its three seconds are in, as before. On screen: sooner, on the quick
      // rule, where it applies. For admins, once ready it stays ready while its player can play
      // (features/feed/quickStart); for everyone else exactly as before.
      const { loaded, opening, ready: readyByRule } = decideStart({
        probe: probe(), failed, wanted: wantPlay.current, wasReady: readyRef.current,
        on: quickStartOn(), link: linkState(), cached: openingWasIn,
        // Not known to be light yet counts as heavy: the phone names a clip's track only after it can
        // play, and a primed opening is in at once, so an HDR camera file must not slip through first.
        heavy: track.current !== 'light', stalledBefore: stalledEarly(),
      });
      // A card made ahead (startWhenShown), wanted now: its first frame drawn and its player saying it can play is enough.
      let shownReady = false;
      if (!readyByRule && startWhenShownRef.current && wantPlay.current && framed.current) {
        safely(() => { shownReady = player.status === 'readyToPlay'; });
      }
      const ready = readyByRule || shownReady;
      // Its first second is in: from now on a page built for this clip finds its opening on the phone.
      if (opening) noteOpeningCached(uri);
      loadedRef.current = loaded;
      if (failed && !toldFailed) { toldFailed = true; latestFailed.current?.(!readyRef.current); }
      if (ready !== readyRef.current) {
        readyRef.current = ready;
        latestReady.current?.(ready);
      }
      // How long its three seconds took is the phone's best measure of the connection, whenever it started.
      if ((loaded || failed) && !measured) { measured = true; noteClipLoad(Date.now() - askedAt); }
      if (ready && wantPlay.current) begin.current();
      if (loaded || failed) { clearInterval(timer); }
    };
    checkNow.current = check;
    const timer = setInterval(check, 150);
    check();
    const sub = player.addListener('statusChange', check);
    return () => { clearInterval(timer); sub.remove(); checkNow.current = () => undefined; };
  }, [player, trimStart]); // eslint-disable-line react-hooks/exhaustive-deps
  // A clip that is not the one on screen is silent, whatever it was asked for. A card that gave way to the person's music
  // (below) and has its sound turned back on takes the phone's sound back, stopping that music again, as Instagram does.
  useEffect(() => {
    safely(() => {
      const quiet = muted || !active;
      if (!quiet && gaveWay.current && Platform.OS === 'ios') { gaveWay.current = false; player.audioMixingMode = 'doNotMix'; }
      player.muted = quiet;
    });
  }, [player, muted, active]);
  // Speed keeps the voice's pitch; a level under full is the author's choice, silence is `muted`.
  // On an iPhone, giving the player a speed also sets it playing (the phone's
  // player treats any speed above zero as "play"): a clip built while it was
  // already the one on screen started from its very first frame, with sound,
  // before it had loaded or found its place. So the speed is set only when it
  // actually changes, and a clip that is not meant to be playing right now
  // (still loading, paused, off screen, or the app is away) is stopped again
  // at once. The next play keeps the new speed.
  // A player that has not started yet is given its speed only as it starts (begin, `applySpeed`): even a moment's
  // "play" from a speed set on a waiting player (a card made ahead, a page fetched ahead) could stop the person's
  // music ('doNotMix') for a clip that never plays.
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const applySpeed = () => safely(() => {
    const rate = speedRef.current ?? 1;
    if (player.playbackRate !== rate) player.playbackRate = rate;
  });
  useEffect(() => {
    safely(() => {
      player.preservesPitch = true;
      if (!started.current) return;
      const rate = speed ?? 1;
      if (player.playbackRate === rate) return;
      player.playbackRate = rate;
      if (!wantPlay.current || !started.current || away()) player.pause();
    });
  }, [player, speed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { safely(() => { player.volume = volume ?? 1; }); }, [player, volume]);
  // Every clip keeps a few seconds buffered ahead — enough for a page
  // waiting off screen to start the instant it arrives, without pulling whole
  // videos down. Set once: changing it as a page went live made the player
  // re-buffer, a blip of the loading disc over a clip already playing.
  useEffect(() => {
    safely(() => { player.bufferOptions = { preferredForwardBufferDuration: PRELOAD_SECONDS }; });
  }, [player]);
  // The end of the clip starts it over from the trim's start — and, if the
  // app has just left the front, waits there instead of playing on.
  useEffect(() => {
    const sub = player.addListener('playToEnd', () => {
      if (!wantPlay.current) return;
      safely(() => { player.currentTime = trimStart; if (!away()) player.play(); });
    });
    return () => sub.remove();
  }, [player, trimStart]);
  useEffect(() => {
    const sub = player.addListener('timeUpdate', ({ currentTime }) => {
      safely(() => {
        const end = trimEnd ?? player.duration;
        if ((trimEnd !== undefined && currentTime >= trimEnd) || currentTime < trimStart - 0.5) { player.currentTime = trimStart; return; }
        const length = Math.max(0.01, end - trimStart);
        latestProgress.current?.(Math.max(0, Math.min(1, (currentTime - trimStart) / length)), currentTime - trimStart, length);
      });
    });
    return () => sub.remove();
  }, [player, trimStart, trimEnd]);
  // Android: a new view takes the player back (see reattach).
  const [viewKey, setViewKey] = useState(0);
  useImperativeHandle(ref, () => ({
    seek: (seconds) => {
      safely(() => { player.currentTime = seconds; });
      if (!started.current) playFromHere.current = true;
    },
    player,
    reattach: () => { if (Platform.OS === 'android') setViewKey((k) => k + 1); },
  }), [player]); // eslint-disable-line react-hooks/exhaustive-deps
  begin.current = () => {
    // Not while the app is out of the front: the wish is kept, and coming
    // back (below) starts it. A clip that finished loading just after you
    // left must not start playing behind the phone's home screen.
    if (started.current || away()) return;
    started.current = true;
    for (const other of livePlayers) if (other !== player) { try { other.pause(); } catch { /* released */ } }
    lastStarted = player;
    // A fresh start stops the person's music again, as every start of ours does, though this card played on beside it before.
    if (gaveWay.current) { gaveWay.current = false; safely(() => { player.audioMixingMode = 'doNotMix'; }); }
    if (playFromHere.current) {
      playFromHere.current = false;
      quickFrom.current = 0;
      forgetLeft(uri);
      applySpeed();
      safely(() => player.play());
      noteClipPlaying(uri, player);
      return;
    }
    // Back within a few seconds of swiping away: on from where it was, even
    // on a player rebuilt meanwhile. Later, or a first play: the trim's start.
    const target = (cardRef.current ? null : takeLeft(uri, wantedAt.current)) ?? trimStart;
    // Starting before its three seconds are in, from where they were being fetched: the quick
    // rule's start, watched for an early stall (below). A jump elsewhere is not its test.
    quickFrom.current = !loadedRef.current && Math.abs(target - placedAt.current) < 0.5 ? Date.now() : 0;
    quickAt.current = target;
    // Only a real move is a seek; the first play of a clip sitting at its start is a plain play.
    safely(() => { if (Math.abs(player.currentTime - target) > 0.05) player.currentTime = target; });
    applySpeed();
    safely(() => player.play());
    noteClipPlaying(uri, player);
  };
  // A clip that started on the quick rule and stalls in its first seconds (its player waiting for
  // more of it while it should be playing) shows this link cannot keep up with a quick start: every
  // clip waits for its three seconds again for the rest of the session (features/feed/quickStart).
  // The stall itself is handled as any stall is: the picture holds until the player has more.
  useEffect(() => {
    let confirm: ReturnType<typeof setTimeout> | undefined;
    const sub = player.addListener('statusChange', ({ status }) => {
      if (status !== 'loading' || !quickFrom.current) return;
      if (Date.now() - quickFrom.current > EARLY_STALL_MS) { quickFrom.current = 0; return; }
      if (confirm) clearTimeout(confirm);
      // A wait that has not cleared this much later is a stall, not the player's instant check on play.
      confirm = setTimeout(() => {
        confirm = undefined;
        safely(() => {
          // The phone's own short wait before a first frame moves (it holds picture and sound together)
          // is not a stall: only one after the clip has played on from its start turns the rule off.
          if (quickFrom.current && wantPlay.current && started.current && !away() && player.status === 'loading'
            && player.currentTime > quickAt.current + 0.2) { quickFrom.current = 0; noteEarlyStall(); }
        });
      }, STALL_CONFIRM_MS);
    });
    return () => { if (confirm) clearTimeout(confirm); sub.remove(); };
  }, [player]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (active && !paused) {
      if (!wantPlay.current) wantedAt.current = Date.now();
      wantPlay.current = true;
      // Ready (or able to start on the quick rule right now): it starts at once.
      if (readyRef.current) begin.current(); else checkNow.current();
    } else if (active || !onTop || leaving) {
      // Paused by the viewer, or covered: a page pushed over the feed (the
      // comments, a profile) or its tab slid away. Neither is a swipe, so it
      // holds right here and picks up from this spot however long that took.
      // So does a swipe decided away from it (pageLeaving) until the feed has
      // landed elsewhere: turned round, however slowly, it carries on from
      // here (and a pause the viewer chose stays); landed elsewhere, the
      // swipe rule below takes over from then.
      if (started.current) {
        playFromHere.current = true;
        // Where it stands, for a card a reel moved in out of (features/feed/reelHandOver): Back lands on this frame.
        safely(() => { player.pause(); noteClipCovered(uri, player.currentTime, player); });
      }
      wantPlay.current = false;
      started.current = false;
      quickFrom.current = 0;
      safely(() => player.pause());
    } else {
      // Swiped away (or uncovered on a feed that has moved on meanwhile). A
      // resume point only for a clip that had actually played (even if it was
      // paused just before the swipe): a page that mounted off screen would
      // otherwise "resume" at zero and then jump to its trimmed start a moment
      // into the sound.
      if (started.current || playFromHere.current) {
        safely(() => { if (!cardRef.current) noteLeft(uri, player.currentTime); noteClipCovered(uri, player.currentTime, player); });
        playFromHere.current = cardRef.current;
      }
      wantPlay.current = false;
      started.current = false;
      quickFrom.current = 0;
      // Each native call stands on its own: a position read that fails must
      // never take the pause down with it, or the clip plays on after the swipe.
      safely(() => player.pause());
    }
  }, [player, active, paused, trimStart, onTop, leaving]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { livePlayers.add(player); return () => { livePlayers.delete(player); if (lastStarted === player) lastStarted = null; }; }, [player]);
  // The app leaves the front (home, lock, the app switcher, Control Centre, a
  // call): the clip stops right there, picture and sound, where it stood.
  // Back in front, the clip that was playing carries on from that spot, and
  // it alone makes sound; one that was still loading when you left starts
  // now. A clip you had paused yourself stays paused, and one that is no
  // longer the clip on screen (wantPlay is false for it) stays still.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') { quickFrom.current = 0; safely(() => player.pause()); return; }
      if (state !== 'active' || !wantPlay.current) return;
      if (!started.current) { if (readyRef.current) begin.current(); else checkNow.current(); return; }
      for (const other of livePlayers) if (other !== player) { try { other.pause(); } catch { /* released */ } }
      lastStarted = player;
      safely(() => player.play());
    });
    return () => sub.remove();
  }, [player]); // eslint-disable-line react-hooks/exhaustive-deps
  // A card the phone paused for the person's own music (yieldsToMusic): the phone stops a clip of ours when other
  // sound starts (our sound does not mix while a clip plays), and nothing here would start it again, so it held one
  // frame, its cover gone, until scrolled away. Stopped a moment with nothing of ours having stopped it (not left the
  // front, not paused, covered or swiped, not the end of a loop, not waiting on the network, no other clip started
  // since), it plays on beside that music, once per start: muted, as Instagram's feed does, the sound switch every clip
  // shares turned off with it (features/feed/sound), so its speaker says so and a tap on it brings the sound back.
  useEffect(() => {
    if (Platform.OS !== 'ios' || !yieldsToMusic) return undefined;
    let confirm: ReturnType<typeof setTimeout> | undefined;
    const sub = player.addListener('playingChange', ({ isPlaying }) => {
      if (confirm) { clearTimeout(confirm); confirm = undefined; }
      if (isPlaying) return;
      confirm = setTimeout(() => {
        confirm = undefined;
        safely(() => {
          if (gaveWay.current || lastStarted !== player || !wantPlay.current || !started.current || away()) return;
          if (player.playing || player.status !== 'readyToPlay') return;
          gaveWay.current = true;
          if (!player.muted) { player.muted = true; setSoundMuted(true); }
          player.audioMixingMode = 'mixWithOthers';
          player.play();
        });
      }, YIELD_CHECK_MS);
    });
    return () => { if (confirm) clearTimeout(confirm); sub.remove(); };
  }, [player, yieldsToMusic]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={StyleSheet.absoluteFill}>
      {/* Android draws on a texture unless told otherwise: a "surface" is punched through the
          window, so rounded corners, a crop's zoom and fades would not apply to it (Oct 5). */}
      <VideoView key={viewKey} player={player} style={StyleSheet.absoluteFill} contentFit={fit} nativeControls={false} allowsPictureInPicture={false} surfaceType={surfaceType ?? ANDROID_SURFACE} onFirstFrameRender={() => { framed.current = true; onFirstFrame?.(); noteClipFirstFrame(uri); if (startWhenShownRef.current && wantPlay.current && !readyRef.current) checkNow.current(); }} />
    </View>
  );
});
