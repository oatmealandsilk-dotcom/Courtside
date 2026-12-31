import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Easing, withTiming, type SharedValue } from 'react-native-reanimated';
import { useResponsive } from '@/lib/useResponsive';
import { SwipeArea, dropPressLooks } from '@/features/navigation/swipePress';
import { isPageSwipeLocked } from '@/features/navigation/swipeLock';
import { reduceMotionNow } from '@/lib/useReducedMotion';
import { noteSwipeLanding } from '@/features/navigation/swipeLanding';
import type { KeptPage } from '@/features/navigation/keptTabs';

export interface SwipeSurfaceProps {
  children: React.ReactNode;
  onSwipe: (direction: 1 | -1) => void;
  /** Fires the instant the gesture is known to be going through, before the animation. */
  onCommit?: (direction: 1 | -1) => void;
  /** Fires while the finger is still down, or with null when the drag is abandoned. */
  onDragTo?: (direction: 1 | -1 | null) => void;
  /**
   * How far across the page the finger has dragged, -1..1, positive toward
   * the next page. Fires on every move and on the settle, so a tab underline
   * can travel with the content instead of jumping when navigation lands.
   */
  onProgress?: (fraction: number) => void;
  enabled?: boolean;
  fill?: boolean;
  delegateRight?: boolean;
  delegateLeft?: boolean;
  renderPreview?: (direction: 1 | -1) => React.ReactNode;
  /** Changes once the destination has rendered; the old page is held until then. */
  settledKey?: string;
  /** Written as the finger moves: -1..1 toward the next page. */
  progress?: SharedValue<number>;
  /**
   * Filled in with a way to turn the page from code (the tutorial, through
   * pageSlide): the same preview and the same settle as a released swipe.
   * It answers false when it can't right now (mid-swipe, no page that way,
   * the layout has no swipe).
   */
  slideRef?: React.MutableRefObject<((direction: 1 | -1) => boolean) | null>;
  /**
   * Fires once the surface is still again: a swipe or a turn from code has
   * landed or sprung back, or the layout lost its swipe part way. A turn
   * asked for while it was moving (slideRef answered false) can be asked again now.
   */
  onRest?: () => void;
  /**
   * The destination is drawn in the very render that changes `settledKey`
   * (a section of a page, not a route that arrives a beat later), so the page
   * is put back in place before that render is painted. Waiting a frame left
   * one empty frame on every landing.
   */
  landInPlace?: boolean;
  /** Points of page background between the page and the one sliding in beside it. */
  gap?: number;
  /** How far across (0..1) a slow drag must go before letting go turns the page. */
  commitAt?: number;
  /** The phone's only (SwipeSurface.tsx): the preview that way built ahead. A browser builds it as the drag starts. */
  warm?: 1 | -1;
  /**
   * The page that way when it is built already, only out of sight (a tab visited before: keptTabs): it slides in itself,
   * and no copy of it is drawn as the finger sets off. Null: none, so `renderPreview` draws one. Asked once a drag each
   * way, and told by `letGo` when the drag has let go of it again.
   */
  keptBeside?: (direction: 1 | -1) => KeptPage | null;
}

const SETTLE_MS = 300;

/**
 * react-native-web's own way to end the press under the finger (its responder
 * system: the same module instance Pressable registers with). A swipe that has
 * taken the finger ends it, so a card never keeps its pressed look (the shrink,
 * the grey) for the length of the drag. Missing in some future version: nothing is ended.
 */
const endPresses: () => void = (() => {
  try {
    const mod = require('react-native-web/dist/modules/useResponderEvents/ResponderSystem') as { terminateResponder?: () => void };
    return typeof mod.terminateResponder === 'function' ? mod.terminateResponder : () => undefined;
  } catch {
    return () => undefined;
  }
})();
const EASE = 'cubic-bezier(.22,.61,.36,1)';

/**
 * Drag-to-swipe between pages on the web.
 *
 * The moving parts are positioned straight on the DOM while the finger is
 * down — React only hears about the gesture when it starts (to mount the
 * preview) and when it ends. Routing every pointer move through state meant
 * re-rendering the whole page per frame, which is what made swipes stutter.
 */
export function SwipeSurface({ children, onSwipe, onCommit, onDragTo, onProgress, enabled: requestedEnabled = true, fill = true, renderPreview, delegateRight = false, delegateLeft = false, settledKey, progress, slideRef, onRest, landInPlace = false, gap = 0, commitAt = 0.28, keptBeside }: SwipeSurfaceProps) {
  const { isPhone } = useResponsive();
  const enabled = requestedEnabled && isPhone;
  const start = useRef<{ x: number; y: number; lastX: number; time: number; velocity: number; horizontal: boolean; delegateOnly?: boolean; delegateDirection?: string | null } | null>(null);
  const surface = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const previewEl = useRef<HTMLDivElement>(null);
  const suppressClick = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const settling = useRef(false);
  /** A page turn asked for by code, waiting one render for its preview. */
  const queued = useRef<1 | -1 | null>(null);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [dragging, setDragging] = useState(false);
  const latest = useRef({ onSwipe, onCommit, onDragTo, onProgress, renderPreview, onRest, keptBeside });
  latest.current = { onSwipe, onCommit, onDragTo, onProgress, renderPreview, onRest, keptBeside };
  // The page that way as it lies built (keptBeside), asked for once as a drag sets off that way. It sits in the page's own
  // box, just past its edge, so moving the page moves it too: `place` has nothing more to do for it.
  const beside = useRef<{ way: 1 | -1; page: KeptPage | null } | null>(null);
  const [kept, setKept] = useState(false);
  const letGo = (landed = false) => { const page = beside.current?.page; beside.current = null; page?.letGo(landed); };
  const bringBeside = (way: 1 | -1): boolean => {
    if (beside.current?.way !== way) {
      letGo();
      const page = latest.current.keptBeside?.(way) ?? null;
      page?.beside(way, gap);
      beside.current = { way, page };
    }
    return !!beside.current.page;
  };

  const place = (offset: number, animate: boolean) => {
    const transition = animate ? `transform ${SETTLE_MS}ms ${EASE}` : 'none';
    if (content.current) {
      content.current.style.transition = transition;
      content.current.style.transform = `translate3d(${offset}px,0,0)`;
    }
    if (previewEl.current) {
      previewEl.current.style.transition = transition;
      previewEl.current.style.transform = `translate3d(calc(${direction * 100}% + ${direction * gap + offset}px),0,0)`;
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => { clearTimeout(timer.current); letGo(); }, []);
  useEffect(() => {
    if (!enabled) {
      clearTimeout(timer.current);
      start.current = null;
      settling.current = false;
      queued.current = null;
      letGo();
      setKept(false);
      setDragging(false);
      place(0, false);
      latest.current.onRest?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
  // The preview mounts one render after the drag starts; put it in position then.
  useEffect(() => {
    if (dragging && previewEl.current && start.current) {
      previewEl.current.style.transition = 'none';
      previewEl.current.style.transform = `translate3d(calc(${direction * 100}% + ${direction * gap + start.current.lastX - start.current.x}px),0,0)`;
    }
  }, [dragging, direction]);
  // While a page slides in beside this one, the surface is as tall as the taller of the two, as the phone's pager is:
  // the one coming in was cut off at the height of the one leaving, and the rest of it popped in once it had landed
  // (Dec 15 sweep: AI coach's This week). Its own height again once still. A surface that fills the height it is
  // given (the tabs) already gives the preview all of it.
  useLayoutEffect(() => {
    const el = surface.current;
    if (!el || fill) return;
    const incoming = dragging ? previewEl.current?.firstElementChild as HTMLElement | null | undefined : null;
    el.style.minHeight = incoming ? `${Math.max(content.current?.offsetHeight ?? 0, incoming.offsetHeight)}px` : '';
  }, [dragging, direction, fill]);

  const settle = (commit: boolean, next: 1 | -1) => {
    const width = surface.current?.clientWidth ?? 1;
    // The app's own answer (lib/useReducedMotion: since Oct 5 every phone gets the same motion), not the browser's.
    const reduced = reduceMotionNow();
    settling.current = true;
    if (commit) latest.current.onCommit?.(next);
    else latest.current.onDragTo?.(null);
    latest.current.onProgress?.(commit ? next : 0);
    // On the pages' own curve (EASE), so the underline glides with them rather than trailing (sweep Dec 15).
    if (progress) progress.value = withTiming(commit ? next : 0, { duration: reduced ? 0 : SETTLE_MS, easing: Easing.bezier(0.22, 0.61, 0.36, 1) });
    place(commit ? -next * (width + gap) : 0, !reduced);
    timer.current = setTimeout(() => {
      if (!commit) return release();
      // Exactly in place before the page it brought in takes over: the slide can still be a pixel short when the time
      // is up, and the page then landed a pixel off what the preview showed (Dec 15 sweep: x 17, then 16).
      place(-next * (width + gap), false);
      // The slide was the move: the change of page adds no fade on top (swipeLanding).
      noteSwipeLanding();
      // The page itself slid in: it takes its place in the very go the router makes it the page on show, before that is
      // drawn, so nothing is drawn twice or a frame late.
      const stop = beside.current?.page?.whenShown(() => {
        if (!awaiting.current) return;
        clearTimeout(awaiting.current);
        awaiting.current = null;
        release(true);
      });
      // Hold until the destination has rendered (settledKey changes), with a
      // ceiling so a page that never changes the key still lets go.
      awaiting.current = setTimeout(() => { awaiting.current = null; stop?.(); release(true); }, 700);
      latest.current.onSwipe(next);
    }, reduced ? 0 : SETTLE_MS);
  };
  const release = (landed = false) => {
    settling.current = false;
    if (beside.current?.page) { place(0, false); letGo(landed); setKept(false); }
    else requestAnimationFrame(() => place(0, false));
    beside.current = null;
    setDragging(false);
    latest.current.onRest?.();
  };
  const awaiting = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    // (A page that slid in itself says so on its own: whenShown.)
    if (landInPlace || !awaiting.current || beside.current?.page) return;
    clearTimeout(awaiting.current);
    awaiting.current = null;
    release();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settledKey]);
  // The same, before paint and with no frame's wait (see landInPlace).
  useLayoutEffect(() => {
    if (!landInPlace || !awaiting.current) return;
    clearTimeout(awaiting.current);
    awaiting.current = null;
    settling.current = false;
    setDragging(false);
    place(0, false);
    latest.current.onRest?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settledKey]);

  // A page turn asked for by code: the preview is put beside the page the
  // way a drag puts it, then the one settle a released swipe gets.
  useEffect(() => {
    if (!slideRef) return undefined;
    slideRef.current = (next) => {
      if (!enabled || settling.current || start.current) return false;
      if (latest.current.renderPreview && !latest.current.renderPreview(next)) return false;
      settling.current = true;
      queued.current = next;
      setDirection(next);
      setDragging(true);
      return true;
    };
    return () => { slideRef.current = null; };
  });
  useEffect(() => {
    const next = queued.current;
    if (!dragging || next === null || next !== direction) return undefined;
    // One frame for the preview to be drawn beside the page, then away.
    const frame = requestAnimationFrame(() => {
      queued.current = null;
      // Read once so the browser has the preview's starting place before the slide begins.
      void previewEl.current?.offsetWidth;
      settle(true, next);
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragging, direction]);

  const preview = dragging && !kept ? renderPreview?.(direction) : null;
  return <div ref={surface} data-swipe-delegate-right={delegateRight ? "true" : undefined} data-swipe-delegate-left={delegateLeft ? "true" : undefined} data-swipe-surface={enabled ? 'true' : undefined}
    style={{ display: 'flex', flexDirection: 'column', flex: fill ? 1 : undefined, minWidth: 0, minHeight: 0,
      position: 'relative', overflow: 'hidden', touchAction: enabled ? 'pan-y' : 'auto', userSelect: enabled ? 'none' : 'auto' }}
    onPointerDownCapture={event => {
      suppressClick.current = false;
      if (!enabled || settling.current || !event.isPrimary || event.button !== 0) return;
      const target = event.target as HTMLElement;
      const nearest = target.closest('[data-swipe-surface="true"]');
      const delegateOnly = nearest !== event.currentTarget;
      if ((delegateOnly && nearest?.getAttribute('data-swipe-delegate-right') !== 'true' && nearest?.getAttribute('data-swipe-delegate-left') !== 'true') ||
        // Sideways strips are their own thing: a drag on them never turns the page,
        // not even at their ends — that is how people ended up in Community by accident.
        target.closest('input,textarea,select,video,#topic-filter-strip,#who-to-follow,#stories-rail,#courts-near-strip,[data-swipe-ignore="true"]')) return;
      start.current = { x: event.clientX, y: event.clientY, lastX: event.clientX, time: performance.now(), velocity: 0, horizontal: false, delegateOnly, delegateDirection: nearest?.getAttribute("data-swipe-delegate-right") === "true" ? "right" : "left" };
    }}
    onPointerMoveCapture={event => {
      const point = start.current;
      if (!point) return;
      const dx = event.clientX - point.x;
      const dy = event.clientY - point.y;
      if ((delegateRight && dx > 0) || (delegateLeft && dx < 0) || (point.delegateOnly && (point.delegateDirection === "right" ? dx < 0 : dx > 0))) {
        start.current = null;
        // A drag that had already taken the page and then turned back past
        // where it began is let go: the page springs back and the surface is
        // still again. Simply dropped, it stayed where the finger left it, and
        // a page that waits for its swipe to finish (Archive's tabs) never moved again.
        if (point.horizontal) { suppressClick.current = true; settle(false, direction); }
        return;
      }
      if (!point.horizontal) {
        // Something else has the finger (the Feed's windows, opened by a hold on it): never the page swipe.
        if (isPageSwipeLocked()) { start.current = null; return; }
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { start.current = null; return; }
        if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
        point.horizontal = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        // The swipe has the finger now: whatever was pressed under it lets go
        // (its pressed look ends here, and its tap is never fired). A look that
        // had already shown (a finger that rested first) is dropped with it.
        dropPressLooks();
        endPresses();
      }
      event.preventDefault();
      const now = performance.now();
      point.velocity = (event.clientX - point.lastX) / Math.max(1, now - point.time);
      point.lastX = event.clientX;
      point.time = now;
      const next = dx < 0 ? 1 : -1;
      // One page along: the page's width and the gap beside it.
      const span = event.currentTarget.clientWidth + gap;
      // At a boundary, provide resistance instead of revealing an empty page.
      const available = !latest.current.renderPreview || !!latest.current.renderPreview(next);
      const offset = available ? Math.max(-span, Math.min(span, dx)) : dx * 0.16;
      // (Before anything is said of the drag: a page brought in may first turn to the section the drag lands on.)
      const itself = available && bringBeside(next);
      if (!available) letGo();
      if (available) latest.current.onDragTo?.(next);
      latest.current.onProgress?.(-offset / span);
      if (progress) progress.value = -offset / span;
      setDirection(next);
      setKept(itself);
      setDragging(true);
      place(offset, false);
    }}
    onPointerUpCapture={event => {
      const point = start.current;
      start.current = null;
      if (!point?.horizontal) return;
      suppressClick.current = true;
      event.preventDefault();
      event.stopPropagation();
      const dx = event.clientX - point.x;
      const next = dx < 0 ? 1 : -1;
      const width = event.currentTarget.clientWidth;
      const available = !latest.current.renderPreview || !!latest.current.renderPreview(next);
      const velocity = performance.now() - point.time < 100 ? point.velocity : 0;
      const commit = available && (Math.abs(dx) > width * commitAt || (Math.abs(dx) > 35 && Math.abs(velocity) > 0.5 && Math.sign(velocity) === Math.sign(dx)));
      settle(commit, next);
    }}
    onPointerCancel={() => { if (start.current?.horizontal) settle(false, direction); start.current = null; }}
    onClickCapture={event => { if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false; } }}>
    <div ref={content} style={{ display: 'flex', flexDirection: 'column', flex: fill ? 1 : undefined, minHeight: 0, width: '100%', willChange: dragging ? 'transform' : undefined }}>
      {/* A press on the page waits a beat before it shows, so a finger that is swiping never dips a card (swipePress). */}
      <SwipeArea on={enabled}>{children}</SwipeArea>
    </div>
    {preview && <div ref={previewEl} aria-hidden="true" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', pointerEvents: 'none', willChange: 'transform',
      transform: `translate3d(calc(${direction * 100}% + ${direction * gap}px),0,0)` }}>{preview}</div>}
  </div>;
}
