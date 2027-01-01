import { useEffect, useImperativeHandle, useRef, useState } from 'react';

import type { Post } from '@/data/types';
import { CLIPS_TAKE_TURNS, comesBack, goesFirst, takesWhatIsLeft } from '@/features/feed/clipRoom';
import { notePlayRefused } from '@/features/feed/clipsPlay';
import { forgetHeld, holdUntilBack, pageAway } from '@/features/feed/pauseWhenHidden';
import { setSoundMuted, useCardSoundMuted } from '@/features/feed/sound';
import type { WebClipHandle } from './WebCardClip';
import { cardCropCss } from '@/lib/crop';
import { noteClipLoad } from '@/lib/netSpeed';
import { useIsFocusedNow } from '@/lib/useIsFocused';

/** A frame this close to the first kept one is that frame (players land a hair before or after where they are sent). */
const NEAR_S = 0.05;

/**
 * A clip playing in its card, in a browser: one plain video over the card's still, with its sound as Instagram's feed
 * plays it (silent until the switch every clip shares is turned on, features/feed/sound, the card's speaker button; the author's own level;
 * silent if it was posted without sound, and while it is not the one playing). A browser that will not start it with
 * sound (no tap on the page yet, as every browser asks) starts it silent and turns the switch off, as Instagram's
 * website does, so the speaker shows it is off until it is tapped. It fills the card exactly as the
 * still does (cover, from the middle, with its author's crop), and see-through until its first kept frame is drawn, so the
 * still simply starts to move. The list makes it only for the card that plays (`live`) and the one after it (`ahead`:
 * waiting, unseen, with what the one playing can spare: features/feed/clipRoom), and takes it away once it is neither
 * (ActivitiesList's chooser); it is emptied then, or it would go on downloading. It starts from the first kept frame, so it
 * never jumps from the still; held still by its list (a page over it, another section: neither of the two), it stays on the
 * frame it stands on and carries on from there. One the browser cannot load (its file gone, a format it has no player for)
 * says so (`onFailed`): the list passes it over.
 */
export function WebCardClip({ handle, post, live: chosen, ahead, onShown, onFailed }: { handle?: React.MutableRefObject<WebClipHandle | null>; post: Post; live: boolean; ahead: boolean; onShown: () => void; onFailed: () => void }) {
  // Covered, it stops in the same go as the page opening over it, sound and all (as ClipVideo); its list hears it a
  // moment later, as background work (tabFocus's OffScreenLater).
  const live = useIsFocusedNow() && chosen;
  const video = useRef<HTMLVideoElement>(null);
  useImperativeHandle(handle, () => ({
    time: () => video.current?.currentTime ?? 0,
    seek: (seconds) => { if (video.current) video.current.currentTime = seconds; },
  }), []);
  const uri = post.videoUrl;
  const from = post.trimStart ?? 0;
  const to = post.trimEnd;
  const rate = post.speed ?? 1;
  // Its first kept frame is drawn, and it has been told to play (before that the still stands, whatever it is of).
  const [drawn, setDrawn] = useState(false);
  const [played, setPlayed] = useState(false);
  const playedNow = useRef(false);
  const liveNow = useRef(live);
  liveNow.current = live;
  const up = drawn && played;
  const [soundOff] = useCardSoundMuted();
  const quiet = soundOff || !!post.muted || !live;
  const quietNow = useRef(quiet);
  quietNow.current = quiet;
  const told = useRef(onShown);
  told.current = onShown;
  const toldFailed = useRef(onFailed);
  toldFailed.current = onFailed;
  useEffect(() => { if (up && live) told.current(); }, [up, live]);
  /** Sent back to its first kept frame, to be drawn again. */
  const again = useRef<(() => void) | null>(null);

  useEffect(() => {
    const el = video.current;
    if (!el) return undefined;
    // Set on the element too (React's `muted` is read once): silent until it is the one playing with the sound on.
    el.muted = quietNow.current;
    el.defaultMuted = true;
    // Waited for on screen: how quick the link is (lib/netSpeed), as the full-screen player measures it.
    const asked = liveNow.current ? Date.now() : 0;
    let placed = from <= NEAR_S;
    let over = false;
    let watching = 0;
    const tune = () => { el.defaultPlaybackRate = rate; el.playbackRate = rate; };
    const place = () => { tune(); if (!placed && el.readyState >= 1) { placed = true; el.currentTime = from; } };
    const atFrame = () => placed && !el.seeking && el.readyState >= 2 && el.currentTime >= from - NEAR_S;
    const frameIn = () => { if (!over) { over = true; setDrawn(true); } };
    // A browser that says when a frame is really up is asked; another is taken at its word two frames after it has one.
    const look = () => {
      if (over) return;
      if (typeof el.requestVideoFrameCallback === 'function') {
        if (watching) return;
        watching = el.requestVideoFrameCallback((_now, frame) => {
          watching = 0;
          // (Waiting: its first frame, never one it stood on before it was sent back.)
          if (placed && frame.mediaTime >= from - NEAR_S && (liveNow.current || frame.mediaTime <= from + 0.25)) frameIn(); else look();
        });
      } else if (atFrame()) requestAnimationFrame(() => requestAnimationFrame(() => { if (atFrame()) frameIn(); }));
    };
    // (And one whose "a frame is up" never comes, for a clip not drawn yet: once it is moving, it has one.)
    const moved = () => { if (!over && atFrame() && el.currentTime > from + 0.2) frameIn(); };
    const loaded = () => { if (asked) noteClipLoad(Date.now() - asked); };
    // The kept part over and over: watched every frame where it is cut short, so it turns right on its last one.
    let watch = 0;
    const turn = () => { if (to !== undefined && el.currentTime >= to) el.currentTime = from; watch = requestAnimationFrame(turn); };
    const onPlay = () => { cancelAnimationFrame(watch); if (to !== undefined) watch = requestAnimationFrame(turn); look(); };
    const onPause = () => cancelAnimationFrame(watch);
    const onEnded = () => { el.currentTime = from; if (liveNow.current) el.play().catch(() => undefined); };
    const onError = () => { if (el.error) toldFailed.current(); };
    el.addEventListener('error', onError);
    el.addEventListener('loadedmetadata', place);
    el.addEventListener('canplay', loaded, { once: true });
    (['loadeddata', 'seeked', 'playing'] as const).forEach((name) => el.addEventListener(name, look));
    el.addEventListener('timeupdate', moved);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('ended', onEnded);
    place();
    look();
    // (It may have failed before this was listening.)
    onError();
    again.current = () => { over = false; el.currentTime = from; look(); };
    return () => {
      again.current = null;
      over = true;
      cancelAnimationFrame(watch);
      if (watching) el.cancelVideoFrameCallback?.(watching);
      el.removeEventListener('error', onError);
      el.removeEventListener('loadedmetadata', place);
      el.removeEventListener('canplay', loaded);
      (['loadeddata', 'seeked', 'playing'] as const).forEach((name) => el.removeEventListener(name, look));
      el.removeEventListener('timeupdate', moved);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('ended', onEnded);
      forgetHeld(el);
      // Emptied rather than just let go: an element still holding its address can keep downloading.
      el.pause();
      el.removeAttribute('src');
      try { el.load(); } catch { /* nothing to stop */ }
    };
  }, [uri, from, to, rate]);

  // Playing, it has the connection first; waiting, only what that one can spare (features/feed/clipRoom).
  useEffect(() => {
    const el = video.current;
    if (!el || !uri) return undefined;
    if (live) { comesBack(el, uri); el.preload = 'auto'; return goesFirst(el); }
    return ahead ? takesWhatIsLeft(el, uri, from, true, () => { setDrawn(false); again.current?.(); }) : undefined;
  }, [live, ahead, uri, from]);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (!live) {
      forgetHeld(el);
      el.pause();
      // It has played and now waits its turn again: its still back, and its player under it on the same first frame.
      if (ahead && playedNow.current) { playedNow.current = false; setPlayed(false); setDrawn(false); again.current?.(); }
      return;
    }
    playedNow.current = true;
    setPlayed(true);
    // Not while the page is away (pauseWhenHidden): it waits, and starts as the page comes back.
    if (pageAway()) { holdUntilBack(el); return; }
    // Asked with its sound as it is to play (a browser pauses a clip unmuted after it started silent with no tap yet).
    el.muted = quietNow.current;
    const refused = (e: unknown) => (e as { name?: string } | null)?.name === 'NotAllowedError' && liveNow.current;
    el.play().catch((e: unknown) => {
      if (!refused(e)) return;
      // Not with sound, not yet: silent, the switch off (the speaker says so), and tried again.
      if (!el.muted) { el.muted = true; setSoundMuted(true); el.play().catch((again: unknown) => { if (refused(again)) notePlayRefused(); }); return; }
      notePlayRefused();
    });
  }, [live, ahead, uri]);

  // The sound switch, the author's level, and only the card that plays is heard.
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.volume = Math.max(0, Math.min(1, post.volume ?? 1));
    el.muted = quiet;
  }, [quiet, post.volume]);

  if (!uri) return null;
  return (
    <video
      ref={video}
      src={uri}
      muted={quiet}
      playsInline
      // (Waiting, what it fetches is for the one playing to say, above.)
      preload={chosen || !CLIPS_TAKE_TURNS ? 'auto' : 'none'}
      loop={from <= NEAR_S && to === undefined}
      disablePictureInPicture
      disableRemotePlayback
      aria-hidden
      tabIndex={-1}
      style={{ ...cardCropCss(post), objectFit: 'cover', pointerEvents: 'none', opacity: up ? 1 : 0 }}
    />
  );
}
