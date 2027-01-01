import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { isPageSwipeLocked, setPageDragging } from '@/features/navigation/swipeLock';

/** How far a finger travels before the page decides whether a drag is its own. */
const SLOP = 10;
/** Let go past this share of the width (or flicked), and the page goes back. */
const COMMIT_AT = 0.35;
/** A flick this fast (px per ms) toward the right goes back however short. */
const FLICK = 0.45;
const EASE = 'cubic-bezier(.2,.8,.25,1)';

/**
 * A page that goes back when dragged to the right from anywhere on it, in a
 * phone's browser (the phone app's version is PageSwipeBack.tsx). The page
 * follows the finger; let go past a third of the way, or with a flick, and
 * it slides off and goes back; let go sooner and it springs into place.
 *
 * Only a drag that is clearly sideways and to the right is taken, so the list
 * still scrolls up and down; one that lands on a strip that scrolls sideways
 * (who is up to hit today) is the strip's, and one a row has already taken
 * (sliding an open row shut) is the row's. Only the page moves (a transform,
 * never its opacity), so the glass over it stays glass. The page it came from
 * shows underneath as it goes (showUnder), as it does in the phone app.
 */
export function PageSwipeBack({ children, onBack, standDown }: { children: React.ReactNode; onBack: () => void; standDown?: SharedValue<boolean>; onStandDown?: () => void; own?: boolean; edge?: number; within?: number; sideways?: unknown }) {
  const wrap = useRef<View>(null);
  const taking = useRef(false);
  const latest = useRef(onBack);
  latest.current = onBack;
  const stand = useRef(standDown);
  stand.current = standDown;

  useEffect(() => {
    const el = wrap.current as unknown as HTMLElement | null;
    if (!el) return undefined;
    let drag: { id: number; x: number; y: number; taken: boolean; dx: number; t: number; v: number } | null = null;
    let leaving = false;
    let coverUp: (() => void) | null = null;
    /** The page is back in place: the one under it goes back to being skipped. */
    const settled = () => { if (!drag?.taken && !leaving) { coverUp?.(); coverUp = null; } };
    const place = (x: number, ms = 0, done?: () => void) => {
      el.style.transition = ms ? `transform ${ms}ms ${EASE}` : 'none';
      el.style.transform = x ? `translate3d(${x}px,0,0)` : '';
      if (!done) return;
      let called = false;
      // Only the page's own slide counts, not one that ends inside it (a message easing back).
      const finish = (e?: Event) => { if (called || (e && e.target !== el)) return; called = true; el.removeEventListener('transitionend', finish); done(); };
      el.addEventListener('transitionend', finish);
      setTimeout(() => finish(), ms + 80);
    };
    const touchOf = (e: TouchEvent, id: number) => Array.from(e.changedTouches).find((t) => t.identifier === id);
    const start = (e: TouchEvent) => {
      if (drag) {
        const held = drag.id;
        // A second finger mid-drag changes nothing: the first one still has the page.
        if (Array.from(e.touches).some((t) => t.identifier === held)) return;
        // The first finger's lift never reached the page: let go of its drag first.
        if (drag.taken) { taking.current = false; setPageDragging(false); place(0, 240, settled); }
        drag = null;
      }
      if (leaving || e.touches.length !== 1 || isPageSwipeLocked()) { drag = null; return; }
      const t = e.touches[0];
      if (scrollsSideways(e.target as HTMLElement | null, el)) { drag = null; return; }
      drag = { id: t.identifier, x: t.clientX, y: t.clientY, taken: false, dx: 0, t: e.timeStamp, v: 0 };
    };
    const move = (e: TouchEvent) => {
      if (!drag) return;
      const t = touchOf(e, drag.id);
      if (!t) return;
      const dx = t.clientX - drag.x;
      const dy = t.clientY - drag.y;
      if (!drag.taken) {
        // A row sliding (an open one closing) has this drag already.
        if (e.defaultPrevented) { drag = null; return; }
        // Locked since the finger went down: something under it wants the drag (a message to answer, the chat's box).
        // Or a menu opened over the page while the finger stayed down (a held message): the finger picks from it.
        if (isPageSwipeLocked() || stand.current?.value) { drag = null; return; }
        if (dx > SLOP && dx > Math.abs(dy) * 1.4) {
          // The keyboard goes down as the page moves, as in the phone app.
          if (el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
          coverUp ??= showUnder(el);
          drag.taken = true;
          taking.current = true;
          setPageDragging(true);
        } else {
          if (Math.abs(dy) > SLOP || dx < -SLOP) drag = null;
          return;
        }
      }
      if (e.cancelable) e.preventDefault();
      const x = Math.max(0, dx);
      const dt = e.timeStamp - drag.t;
      if (dt > 0) drag.v = 0.8 * ((x - drag.dx) / dt) + 0.2 * drag.v;
      drag.dx = x; drag.t = e.timeStamp;
      place(x);
    };
    const end = (e: TouchEvent) => {
      if (!drag || !touchOf(e, drag.id)) return;
      const { taken, dx } = drag;
      // A speed counts only if the finger was still moving at the end (held still, then lifted, is not a flick).
      const v = e.timeStamp - drag.t < 100 ? drag.v : 0;
      drag = null;
      if (!taken) return;
      taking.current = false;
      setPageDragging(false);
      const width = el.getBoundingClientRect().width || window.innerWidth;
      if (e.type === 'touchend' && (dx > width * COMMIT_AT || (v > FLICK && dx > 30))) {
        leaving = true;
        place(width, Math.max(140, Math.min(260, ((width - dx) / Math.max(v, 1.4)))), () => {
          latest.current();
          // Still here (nowhere to go back to): put the page back.
          setTimeout(() => { leaving = false; place(0); settled(); }, 400);
        });
      } else {
        place(0, 240, settled);
      }
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
      if (taking.current) setPageDragging(false);
      coverUp?.();
    };
  }, []);

  // Once the page has the finger, whatever it went down on (a row) lets go of its press.
  return <View ref={wrap} style={styles.fill} onMoveShouldSetResponderCapture={() => taking.current}>{children}</View>;
}

/** Older iPhones mark a sideways strip with this (PageSwipeBack.tsx); here the page finds strips itself (scrollsSideways). */
export const pageSwipeStrip = {};

/**
 * Shows the page underneath while this one is dragged off it. The browser
 * skips a covered page (patches/expo-router: content-visibility), and this
 * page's own ground, which stays put, would hide it. Returns what puts both
 * back; undefined parts are left to React, which rewrites them on Back.
 */
function showUnder(el: HTMLElement): (() => void) | null {
  let page: HTMLElement | null = el;
  const grounds: HTMLElement[] = [];
  let under: HTMLElement | null = null;
  for (; page && page !== document.body; page = page.parentElement) {
    if (page !== el) grounds.push(page);
    const before = page.previousElementSibling as HTMLElement | null;
    if (before?.style?.getPropertyValue('content-visibility') === 'hidden') { under = before; break; }
  }
  if (!under) return null;
  const shown = under;
  const clip = shown.style.clipPath;
  const was = grounds.map((n) => n.style.backgroundColor);
  shown.style.setProperty('content-visibility', 'visible');
  shown.style.clipPath = 'none';
  grounds.forEach((n) => { n.style.backgroundColor = 'transparent'; });
  return () => {
    grounds.forEach((n, i) => { n.style.backgroundColor = was[i]; });
    // Gone already (Back went through): React has uncovered it for good.
    if (!el.isConnected) return;
    shown.style.setProperty('content-visibility', 'hidden');
    shown.style.clipPath = clip;
  };
}

/** Whether the finger landed on something that scrolls sideways (a strip), inside the page. */
function scrollsSideways(target: HTMLElement | null, page: HTMLElement): boolean {
  for (let n = target; n && n !== page; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 1) {
      const o = getComputedStyle(n).overflowX;
      if (o === 'auto' || o === 'scroll') return true;
    }
  }
  return false;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
