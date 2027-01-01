import { useTheme } from '@/theme/ThemeProvider';
import { useSoundMuted } from '@/features/feed/sound';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useContext, useEffect, useLayoutEffect, useRef, useState, memo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fontFamily } from '@/theme';
import { CLIPS_TAKE_TURNS, comesBack, goesFirst, takesWhatIsLeft } from '@/features/feed/clipRoom';
import { onSpaceBar } from '@/features/feed/keyboard';
import { onSide } from '@/features/feed/holdSides';
import { forgetHeld, holdUntilBack, pageAway } from '@/features/feed/pauseWhenHidden';
import { CourtSpinner } from './CourtSpinner';
import { TOP_SHADE } from './ReelCaption';
import { cropCss, cropped, inWideBox, WIDE_SHAPE, wideBoxIn } from '@/lib/crop';
import { reduceMotionNow } from '@/lib/useReducedMotion';
import type { MediaCrop } from '@/data/types';
import { useIsFocusedNow } from '@/lib/useIsFocused';
import { useWindowsHeld } from '@/features/feed/feedWindows';
import { forgetLeft, noteLeft, takeLeft } from '@/features/feed/clipResume';
import { usePageHeading, usePageLeaving } from '@/features/feed/pageLeaving';
import { TopBandContext } from '@/features/feed/topBand';
import { noteClipLoad } from '@/lib/netSpeed';
import { markFirstClipPlaying, useFirstClipPlayed } from '@/features/feed/firstPlay';
import { POST_VIDEOS_ON } from '@/features/feed/postVideos';

/** How long a clip on screen may wait on its cover before the loading disc shows (the phone's ClipPlayback: 2.2 s since Oct 28). */
const SPIN_AFTER_MS = 2200;

/**
 * A tap this soon after the player opened is the second half of the quick double tap that opened it from a Feed card,
 * not a pause: it is let go, so the clip keeps playing (sweep Dec 15: it opened paused). The same on a phone (ClipPlayback).
 */
const OPEN_TAP_MS = 300;

/** The feed's top shade (see TOP_SHADE) as a browser gradient. */
const TOP_SHADE_CSS = `linear-gradient(${TOP_SHADE.colors.map((c, i) => `${c} ${TOP_SHADE.locations[i] * 100}%`).join(', ')})`;

function ClipPlaybackInner({ uri, poster, active: asked, onDeck = false, preload = false, warmOnly = false, next = false, onSteady, onDoubleTap, fit = 'cover', trimStart = 0, trimEnd, speed, volume, silent = false, bare = false, stilled = false, discInk, discPinned = false, letterbox = false, onReady, crop, held = false, onStage = false, onPaused }: {
  uri: string; poster?: string; active: boolean; preload?: boolean; onDoubleTap?: () => void; fit?: 'cover' | 'contain'; trimStart?: number; trimEnd?: number; silent?: boolean;
  /**
   * The swipe followed (features/feed/swipeFollow): the Feed would play this clip were it the page
   * on show. A swipe decided onto its page (pageLeaving's `heading`) then starts it at once, sound
   * and all, as it slides in, rather than once it has landed (the phone's ClipPlayback does the same).
   */
  onDeck?: boolean;
  /** Built ahead on a page not opened yet (the Feed warming up out of sight): fetch only the clip's opening, not the whole file. */
  warmOnly?: boolean;
  /** The page just below the one on screen: the one a swipe lands on next (see the wake-up below). */
  next?: boolean;
  /**
   * It has three seconds in hand, or all of it (its `onReady` is only its first frame): on screen,
   * playing with that much fetched ahead of where it is (`onScreen` true); waiting off screen,
   * that much from its start. The Feed fetches further ahead only once the link has room to spare.
   */
  onSteady?: (onScreen: boolean) => void;
  /** The author's rate (1 is normal) and level (0–1), honoured at playback. */
  speed?: number; volume?: number;
  /** Nothing over the picture at all: no sound disc, no length line. */
  bare?: boolean;
  /** Held still by its page for as long as a finger rests on it (an Instant): not a pause the viewer chose, so no play mark. */
  stilled?: boolean;
  /**
   * Colour of the sound icon; with it the disc wears the page colour, like the
   * mark's tile. Only the feed passes it, and only the feed has the mark and
   * the disc over the top of the picture, so it also brings the light top
   * shade that keeps them readable on a bright sky.
   */
  discInk?: string;
  /** Keep the sound disc showing instead of fading it — the very first reel, so it is found. */
  discPinned?: boolean;
  /** A landscape clip: the picture sits in a wide box mid-screen with black around; the disc and line keep to the screen's edges. */
  letterbox?: boolean;
  /**
   * True once the first frame is in and it can play; the feed uses this to
   * know a page is warm. False only when the clip leaves the page, so a
   * rebuilt page is known to be fetching again (a stall mid-play is not reported).
   */
  onReady?: (ready: boolean) => void;
  /** A zoom and shift inside the frame, chosen in the editor. */
  crop?: MediaCrop;
  /** On the comments stage: plays on, shrunk above the sheet, although the comments page is on top. */
  held?: boolean;
  /** Its page is on the comments stage, held or not (a page opened over the comments holds it still): a pause the viewer chose stays. */
  onStage?: boolean;
  /** The viewer paused (true) or played (false) this clip with a tap: the Feed's top row comes back on a pause, as on Reels. */
  onPaused?: (paused: boolean) => void;
}) {
  // Hears a theme change, so its own colours never lag the page's.
  useTheme();
  // Plays only on the screen you are looking at: a page pushed over this one,
  // or a tab slid away, holds it until you come back (the phone's player does
  // the same in ClipVideo). The comments stage keeps its clip playing.
  // Covered, it stops in the same go as the page opening over it (useIsFocusedNow), as the phone's does.
  // A swipe decided away from its page stops it as the finger lifts, before
  // the next page has landed (pageLeaving), as the phone's ClipVideo does.
  // The Feed's windows up: held on this frame, and on from it when they close (features/feed/feedWindows).
  const windowsHeld = useWindowsHeld();
  const onTop = (useIsFocusedNow() && !windowsHeld) || held;
  const leaving = usePageLeaving();
  // On show, or (the swipe followed) its page is where a decided swipe is heading.
  const heading = usePageHeading(onDeck);
  const wanted = asked || heading;
  const shown = wanted && onTop;
  const active = shown && !leaving;
  const insets = useSafeAreaInsets();
  // Under the Feed's top row the disc steps down out of its band (features/feed/topBand).
  const drop = useContext(TopBandContext);
  const video = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const lastTap = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  // When this player opened (OPEN_TAP_MS).
  const openedAt = useRef(Date.now());
  // Whether the clip has been started since it came on screen, and whether
  // its next play carries on from exactly where it stands (the viewer paused
  // it, or a page was pushed over it) rather than following the swipe rule.
  const started = useRef(false);
  const fromHere = useRef(false);
  // Whether it is the clip playing on screen right now, for a refusal that arrives after it has gone.
  const onScreen = useRef(false);
  const [paused, setPaused] = useState(false);
  const onPausedRef = useRef(onPaused);
  onPausedRef.current = onPaused;
  const pausedNow = useRef(paused);
  pausedNow.current = paused;
  // A pause the viewer chose (a tap, the space bar), never one the browser forced (autoplay refused).
  const togglePause = () => { const next = !pausedNow.current; pausedNow.current = next; setPaused(next); onPausedRef.current?.(next); };
  // Hold either side of a clip and it plays at double speed until you let
  // go, the way Instagram's Reels do. A drag (the feed scrolling) cancels it.
  const [fast, setFast] = useState(false);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const swallowClick = useRef(false);
  const endHold = () => {
    if (hold.current) { clearTimeout(hold.current.timer); hold.current = null; }
    if (fast) setFast(false);
  };
  // Sound is one switch for every clip; a clip posted without sound stays silent regardless.
  const [muted, setMuted] = useSoundMuted();
  const [ready, setReadyState] = useState(false);
  // Whether it has had its first frame since it came on the page: until then its cover is what shows.
  const [framed, setFramed] = useState(false);
  const setReady = (ok: boolean) => { setReadyState(ok); if (ok) { setFramed(true); onReady?.(true); } };
  // A video that cannot load is a fact, not a wait: the page shows its poster
  // and a line saying so, rather than a placeholder that never clears.
  const [failed, setFailed] = useState(false);
  const fail = () => { setFailed(true); setReadyState(false); onReady?.(true); };
  // A tap, or coming back to its page, asks for it again, as on the phone (ClipPlayback's tryAgain). `attempt` starts it.
  const [attempt, setAttempt] = useState(0);
  const tryAgain = () => {
    setFailed(false);
    if (pausedNow.current) togglePause();
    video.current?.load();
    setAttempt((n) => n + 1);
  };
  const latestReady = useRef(onReady);
  latestReady.current = onReady;
  // The loading disc only for a wait you would notice: a clip fetched ahead to its first frame
  // asks for its next seconds as it starts, a moment's 'waiting' that is no loading page. One still
  // on its cover (the video's poster, fetched ten pages ahead: postersAhead) shows that for a
  // couple of seconds first, as on Instagram, and on a phone (SPIN_AFTER_MS).
  const [spin, setSpin] = useState(false);
  useEffect(() => {
    if (ready || !active) { setSpin(false); return undefined; }
    const t = setTimeout(() => setSpin(true), poster && !framed ? SPIN_AFTER_MS : 300);
    return () => clearTimeout(t);
  }, [ready, active, poster, framed]);
  // How quick the connection is (lib/netSpeed), as a phone measures it: only real waits on
  // screen count. A clip that came on screen without enough to play, the time until it played;
  // a stall of half a second or more mid-play, a slow reading. A clip fetched ahead that starts
  // at once says nothing. The Feed fetches further ahead only on a quick connection.
  const waitFrom = useRef(0);
  const stallFrom = useRef(0);
  const latestSteady = useRef(onSteady);
  latestSteady.current = onSteady;
  const played = (el: HTMLVideoElement) => {
    const now = Date.now();
    if (waitFrom.current) { noteClipLoad(now - waitFrom.current); waitFrom.current = 0; }
    if (stallFrom.current) { const stalled = now - stallFrom.current; stallFrom.current = 0; if (stalled >= 500) noteClipLoad(Math.max(2000, stalled)); }
    steadyCheck(el);
  };
  // Said once each time it comes on screen or leaves it (onSteady).
  const steady = useRef(false);
  // Started by a swipe still gliding in (the swipe followed): the Feed hears it once the page has
  // landed, never mid-glide, when hearing it would draw the whole Feed again under the moving pages.
  const early = useRef(false);
  early.current = heading && !asked;
  const steadyCheck = (el: HTMLVideoElement) => {
    if (steady.current || (onScreen.current && el.paused) || (!onScreen.current && !preload)) return;
    if (early.current && onScreen.current) return;
    const length = el.duration;
    if (!Number.isFinite(length) || length <= 0) return;
    let end = 0;
    for (let i = 0; i < el.buffered.length; i += 1) if (el.buffered.start(i) <= el.currentTime + 0.1 && el.buffered.end(i) >= el.currentTime) end = el.buffered.end(i);
    if (end >= length - 0.1 || end - el.currentTime >= 3) { steady.current = true; latestSteady.current?.(onScreen.current); }
  };
  const stalled = (el: HTMLVideoElement) => { if (onScreen.current && !waitFrom.current && !stallFrom.current && el.currentTime > 0.1) stallFrom.current = Date.now(); };
  // What the browser is asked to fetch: the clip on screen all of itself; the ones beside it what that one can spare
  // (features/feed/clipRoom); a feed warming up out of sight only its opening. (Never 'metadata' for a page you may land
  // on: a clip Chrome parked there does not fetch on when told 'auto', only once it plays, and stalls then.)
  // Until the visit's first clip has started (firstPlay), the ones lined up after it fetch nothing, so
  // the first one has the whole connection.
  const firstPlayed = useFirstClipPlayed();
  const fetchHint = active ? 'auto' : !preload ? 'none' : warmOnly ? 'metadata' : firstPlayed && !CLIPS_TAKE_TURNS ? 'auto' : 'none';
  // (Never one still gliding away, or held under a page: that one stands on its frame.)
  const beside = !active && !warmOnly && firstPlayed && onTop && !leaving;
  useEffect(() => {
    const el = video.current;
    if (!el || !beside) return undefined;
    return takesWhatIsLeft(el, uri, trimStart, preload, () => { setReadyState(false); setFramed(false); });
  }, [beside, preload, uri, trimStart]);
  useEffect(() => {
    const el = video.current;
    if (!el || !active) return undefined;
    comesBack(el, uri);
    el.preload = 'auto';
    return goesFirst(el);
  }, [active, uri]);
  // Gone from the page (or given another clip): what it had fetched goes with it.
  useEffect(() => () => { latestReady.current?.(false); setFramed(false); }, [uri]);
  // The sound disc eases in when the clip starts and fades out quickly; a
  // tap up there toggles the sound and brings it back the same way.
  const [discOn, setDiscOn] = useState(false);
  const discTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showDisc = () => { setDiscOn(true); if (discTimer.current) clearTimeout(discTimer.current); discTimer.current = setTimeout(() => setDiscOn(false), 1800); };
  useEffect(() => {
    if (discPinned) { setDiscOn(true); return; }
    if (active && !silent && !bare) showDisc();
    return () => { if (discTimer.current) clearTimeout(discTimer.current); };
  }, [active, silent, bare, discPinned]); // eslint-disable-line react-hooks/exhaustive-deps

  // Next in line, fetched and paused: Chrome puts a paused clip's player to sleep once it has sat
  // idle for about 15 seconds, and one swiped onto then shows its first frame but does not move
  // until the browser has woken it (a still with no disc, up to two seconds on a slow link). A seek
  // to the very spot it stands on wakes it without changing its frame: done a moment after the
  // page before is landed on (never in the way of that clip's own start), and every 10 s it waits.
  useEffect(() => {
    if (!next || active || !preload || warmOnly) return undefined;
    const wake = () => {
      const el = video.current;
      if (!el || onScreen.current || !el.paused || el.seeking || el.readyState < 2) return;
      el.currentTime = el.currentTime; // eslint-disable-line no-self-assign
    };
    const first = setTimeout(wake, 600);
    const again = setInterval(wake, 10000);
    return () => { clearTimeout(first); clearInterval(again); };
  }, [next, active, preload, warmOnly]);

  // Swiped away and back within a few seconds, it picks up where it was (even
  // if its page was rebuilt meanwhile); later, it starts over (clipResume).
  // A tap to pause, or a page on top, is not a swipe: it carries on from right there.
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    onScreen.current = active && !paused && !stilled;
    // Time away from the page is not load time: a landing while the page is away does not start the clock.
    waitFrom.current = onScreen.current && !pageAway() && el.readyState < 3 ? Date.now() : 0;
    stallFrom.current = 0;
    steady.current = false;
    let place: (() => void) | null = null;
    if (active && !paused && !stilled) {
      if (fromHere.current) { fromHere.current = false; forgetLeft(uri); }
      else {
        const at = takeLeft(uri) ?? trimStart;
        // Only a real move is a seek, as on a phone: a clip fetched ahead already sits at its
        // start, and a seek to where it stands drops its frame while the browser looks again.
        if (Math.abs(el.currentTime - at) > 0.05) el.currentTime = at;
        // A video rebuilt a moment ago may not know its own length yet. Browsers
        // are meant to keep the spot and start there once it does; one that
        // drops it is given it again then, before anything has played.
        if (el.readyState < 1) {
          const settle = () => { if (Math.abs(el.currentTime - at) > 0.05) el.currentTime = at; };
          place = settle;
          el.addEventListener('loadedmetadata', settle, { once: true });
        }
      }
      started.current = true;
      // The page is away (another tab, or on a phone the app switcher and the
      // like): it waits there and starts once the page is back.
      if (pageAway()) holdUntilBack(el);
      // Browsers refuse a video that starts with sound until the page has been tapped: fall back to silent, and the disc says so.
      // Only that refusal: a play cut short by a pause (a swipe that crosses the middle and comes straight back) is not
      // a reason to silence every clip, nor to start this one again off screen.
      else el.play().catch((e: unknown) => {
        if ((e as { name?: string } | null)?.name !== 'NotAllowedError' || !onScreen.current) return;
        el.muted = true; setMuted(true); el.play().catch(() => setPaused(true));
      });
    } else if (active || !onTop || leaving) {
      // Paused by the viewer, or covered (a page pushed over the feed, another tab): held right here.
      // So is a swipe decided away from it (pageLeaving) until the feed lands elsewhere: turned round,
      // however slowly, it carries on from here; landed elsewhere, the swipe rule below takes over then.
      if (started.current) fromHere.current = true;
      started.current = false;
      // Stopped by the app or the viewer: the page coming back to the front does not start it again.
      forgetHeld(el);
      el.pause();
    } else {
      // Swiped away (or uncovered on a feed that has moved on): only a clip that had played has a spot to come back to.
      if (started.current || fromHere.current) noteLeft(uri, el.currentTime);
      started.current = false;
      fromHere.current = false;
      forgetHeld(el);
      el.pause();
    }
    return () => { if (place) el.removeEventListener('loadedmetadata', place); el.pause(); };
  }, [active, paused, stilled, trimStart, onTop, leaving, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (active && failed) tryAgain(); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  // Waiting off screen, a trimmed clip waits on its first kept frame, the one its poster is: the file's own first frame
  // (cut by its author) would show for a moment as it came on screen.
  const waitAtStart = (el: HTMLVideoElement) => {
    if (POST_VIDEOS_ON && trimStart > 0.05 && !onScreen.current && !started.current && !fromHere.current && el.currentTime < trimStart - 0.05) el.currentTime = trimStart;
  };
  // Taken off the page while it was the clip on screen (the feed rebuilt its
  // pages): its spot is kept, so the page built in its place carries on from there.
  const latestUri = useRef(uri);
  latestUri.current = uri;
  useEffect(() => {
    const el = video.current;
    return () => { if (el && (started.current || fromHere.current)) noteLeft(latestUri.current, el.currentTime); };
  }, []);
  // The author's speed and level, on the element; pitch is kept so voices stay voices.
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.playbackRate = (speed ?? 1) * (fast ? 2 : 1);
    el.defaultPlaybackRate = speed ?? 1;
    el.preservesPitch = true;
    el.volume = volume ?? 1;
  }, [speed, volume, fast]);
  // Landed after starting as it glided in (the swipe followed): the Feed hears now what it held back.
  useEffect(() => { if (asked && heading && video.current) steadyCheck(video.current); }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  // Swiped away or covered, a pause is forgotten; held still under a page
  // opened over the comments stage, a pause the viewer chose is kept. A swipe
  // still gliding away (pageLeaving) has not left yet: turned round, the pause stays.
  useEffect(() => { if (!shown && !onStage) setPaused(false); }, [shown, onStage]);
  // Space bar on a computer: play / pause the clip on screen.
  useEffect(() => { if (!active) return; return onSpaceBar(togglePause); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  // A trimmed clip loops over the part its author kept; the bottom line
  // follows along, eased over each report so it glides rather than steps.
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const tick = () => {
      if ((trimEnd !== undefined && el.currentTime >= trimEnd) || el.currentTime < trimStart - 0.5) { el.currentTime = trimStart; return; }
      const end = trimEnd ?? el.duration;
      if (!Number.isFinite(end) || !bar.current) return;
      const length = Math.max(0.01, end - trimStart);
      const fraction = Math.max(0, Math.min(1, (el.currentTime - trimStart) / length));
      bar.current.style.transition = fraction < 0.02 ? 'none' : 'width 260ms linear';
      bar.current.style.width = `${Math.min(100, (fraction + 0.25 / length) * 100)}%`;
    };
    el.addEventListener('timeupdate', tick);
    return () => el.removeEventListener('timeupdate', tick);
  }, [trimStart, trimEnd]);

  // Landscape: a wide video whole, with black around. An upright one given the wide frame (or one zoomed in the editor) shows
  // only what that frame kept, as everywhere else it is drawn. Its cover says which it is first, then the video itself.
  const root = useRef<HTMLDivElement | null>(null);
  const [upright, setUpright] = useState(false);
  const [page, setPage] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    if (!letterbox || !poster) return undefined;
    const cover = new Image();
    cover.onload = () => { if (cover.naturalHeight > cover.naturalWidth) setUpright(true); };
    cover.src = poster;
    return () => { cover.onload = null; };
  }, [letterbox, poster]);
  const boxed = letterbox && inWideBox(upright ? 0.5 : 0, crop);
  // (A cropped clip is laid out by the page's shape too: lib/crop's clipIn. Measured before it is first painted.)
  const sized = boxed || cropped(crop);
  useLayoutEffect(() => {
    const el = root.current;
    if (!sized || !el) return undefined;
    const measure = () => setPage({ w: el.clientWidth, h: el.clientHeight });
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [sized]);
  const shape = boxed ? WIDE_SHAPE : page && page.w > 0 && page.h > 0 ? page.w / page.h : undefined;

  return <div ref={root} style={{ position: 'absolute', inset: 0, background: letterbox ? '#000' : undefined, display: 'flex', alignItems: 'center' }}>
    <div style={boxed && page ? wideBoxIn(page) : { position: 'absolute', inset: 0 }}>
    <div style={{ ...cropCss(crop, shape), display: 'flex', alignItems: 'center' }}>
      <video ref={video} src={uri} poster={poster} loop muted={muted || silent} playsInline preload={fetchHint} onLoadedMetadata={(e) => { waitAtStart(e.currentTarget); if (letterbox && e.currentTarget.videoHeight > e.currentTarget.videoWidth) setUpright(true); }} onError={fail} onLoadedData={() => setReady(true)} onCanPlay={() => setReady(true)} onWaiting={(e) => { stalled(e.currentTarget); setReady(false); }} onPlaying={(e) => { played(e.currentTarget); setReady(true); if (onScreen.current) markFirstClipPlaying(); }} onPause={(e) => { if (e.currentTarget.paused) { waitFrom.current = 0; stallFrom.current = 0; } }} onProgress={(e) => steadyCheck(e.currentTarget)} onCanPlayThrough={(e) => steadyCheck(e.currentTarget)} onTimeUpdate={(e) => steadyCheck(e.currentTarget)} style={{ width: '100%', height: '100%', objectFit: letterbox && !boxed ? 'contain' : letterbox ? 'cover' : fit, pointerEvents: 'none' }} />
      {failed ? <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}><span style={{ padding: '8px 14px', borderRadius: 999, background: 'rgba(0,0,0,0.55)', color: 'white', font: `600 13px ${fontFamily.semibold}` }}>This video didn’t load</span></div> : null}
    </div>
    </div>
    {/* Over the picture, under the disc: the top shade darkens the video, never the disc. */}
    {discInk && !bare ? <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: insets.top + TOP_SHADE.below, background: TOP_SHADE_CSS, pointerEvents: 'none' }} /> : null}
    <button aria-label={failed ? 'This video didn’t load. Try again' : paused ? 'Play clip' : 'Pause clip'}
      onPointerDown={(e) => {
        const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
        if (paused || !onSide(e.clientX - box.left, box.width)) return;
        const start = { x: e.clientX, y: e.clientY };
        hold.current = { ...start, timer: setTimeout(() => { swallowClick.current = true; setFast(true); }, 250) };
      }}
      onPointerMove={(e) => { if (hold.current && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 10) endHold(); }}
      onPointerUp={endHold}
      onPointerCancel={endHold}
      onPointerLeave={endHold}
      onContextMenu={(e) => { if (fast || hold.current) e.preventDefault(); }}
      onClick={() => {
      // The click that ends a hold is not a tap.
      if (swallowClick.current) { swallowClick.current = false; return; }
      // The rest of the double tap that opened it (OPEN_TAP_MS).
      if (Date.now() - openedAt.current < OPEN_TAP_MS) return;
      // One tap plays or pauses, two likes. The pause is held back until the
      // double-tap window closes, or every like would also stop the video.
      const now = Date.now();
      if (onDoubleTap && now - lastTap.current < 280) { lastTap.current = 0; if (pending.current) { clearTimeout(pending.current); pending.current = null; } onDoubleTap(); return; }
      lastTap.current = now;
      if (pending.current) clearTimeout(pending.current);
      pending.current = setTimeout(() => { pending.current = null; if (failed) tryAgain(); else togglePause(); }, onDoubleTap ? 280 : 0);
    }} style={{ position: 'absolute', inset: 0, width: '100%', background: 'transparent', border: 0, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {/* A quick zoom and fade in and out, the same as the phone's (Oct 22 sweep, item 24). */}
      <span aria-hidden="true" style={{ width: 64, height: 64, borderRadius: 32, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', paddingLeft: 4, boxSizing: 'border-box', pointerEvents: 'none', ...pop(paused && ready) }}><Ionicons name="play" size={30} color="white" /></span>
    </button>
    {/* A feed disc fades with the words as its page goes onto the comments stage (data-stage-chrome, see useStageMotion.web). */}
    {silent || bare ? null : <div data-stage-chrome={discInk ? '' : undefined}><button aria-label={muted ? 'Unmute clip' : 'Mute clip'} onClick={() => { setMuted((v) => !v); if (!discPinned) showDisc(); }} style={{
      position: 'absolute', right: 18, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxSizing: 'border-box',
      // In the feed: the phone's tile, the same rounded square as the mark's at the other corner, centred level with it,
      // nearly solid so its icon stays crisp, with a hairline so it holds on a white sky. Elsewhere: a small dark disc.
      ...(discInk
        ? { top: insets.top + drop + 30, width: 36, height: 36, borderRadius: 18, background: 'rgba(16,18,17,0.34)', border: '0.5px solid rgba(255,255,255,0.28)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', boxShadow: '0 2px 10px rgba(0,0,0,0.18)' }
        : { top: insets.top + drop + 22, width: 30, height: 30, borderRadius: 15, background: 'rgba(0,0,0,0.55)', border: 0 }),
      opacity: discOn ? 1 : 0, transform: discOn ? 'scale(1)' : 'scale(0.86)', transition: discOn ? 'opacity 160ms ease-out, transform 160ms ease-out' : 'opacity 140ms ease-in, transform 140ms ease-in',
    }}><Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={17} color="white" /></button></div>}
    {bare ? null : <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, background: 'rgba(255,255,255,0.25)' }}>
      <div ref={bar} style={{ height: 2, width: '0%', background: 'rgba(255,255,255,0.9)' }} />
    </div>}
    {spin && !ready && active ? <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}><CourtSpinner ink={discInk ?? 'white'} /></div> : null}
    <div aria-live="polite" style={{ position: 'absolute', left: 0, right: 0, top: insets.top + drop + 24, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <span aria-hidden="true" style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 999, background: 'rgba(0,0,0,0.55)', color: 'white', font: `700 14px ${fontFamily.bold}`, ...pop(fast) }}><Ionicons name="play-forward" size={13} color="white" />2×</span>
      {/* What a screen reader hears, only while it holds at double speed. */}
      <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' }}>{fast ? '2×' : ''}</span>
    </div>
  </div>;
}

/** The play badge's and the 2× pill's look, shown or not: a quick zoom and fade (160 ms in, 120 ms out); with Reduce Motion on, the fade alone. */
function pop(on: boolean): React.CSSProperties {
  // The app's own answer (lib/useReducedMotion: since Oct 5 every phone gets the same motion), not the browser's.
  const still = reduceMotionNow();
  if (still) return { opacity: on ? 1 : 0, transition: on ? 'opacity 160ms ease-out' : 'opacity 120ms ease-in' };
  return {
    opacity: on ? 1 : 0,
    transform: on ? 'scale(1)' : 'scale(0.8)',
    transition: on ? 'opacity 160ms ease-out, transform 160ms ease-out' : 'opacity 120ms ease-in, transform 120ms ease-in',
  };
}

/** Re-renders only when a shown value changes; the handlers passed in read fresh values through their own props, so a new function alone is no reason to rebuild. */
export const ClipPlayback = memo(ClipPlaybackInner, (a, b) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const x = (a as Record<string, unknown>)[k]; const y = (b as Record<string, unknown>)[k];
    if (typeof x === 'function' && typeof y === 'function') continue;
    if (x !== y) return false;
  }
  return true;
});
