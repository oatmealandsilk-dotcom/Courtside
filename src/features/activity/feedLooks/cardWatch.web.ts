import { useEffect, useRef } from 'react';

import { useBarInset } from '@/features/navigation/barInset';
import type { CardWatch, CardWatchTold } from './cardWatch';
import { createListMotion } from './listMotion';

export type { CardWatch, CardWatchTold } from './cardWatch';

/** No scroll event for this long: the list is at rest (a browser says nothing as a scroll ends; Safari has no 'scrollend'). */
const REST_MS = 120;
/** A picture taller than the window can hold (a phone on its side) counts once it fills this much of it. */
const FILLS = 0.6;
/** How finely the browser says how much of a picture is on screen. */
const STEPS = Array.from({ length: 21 }, (_, i) => i / 20);

/**
 * A browser's eye on one list's clip cards: which are on screen, and enough to play, and how the list moves, told to
 * the same chooser the phone's lists tell (ActivitiesList's useGalleryFeed), so both choose alike.
 *
 * The browser says what is on screen (IntersectionObserver), off the page's own thread and only as it changes, so a
 * scroll does no measuring of ours. It looks at each clip's own picture rather than its whole row, clear of the tab bar
 * that floats over the foot of the page: a clip only peeking out from under the bar stands still.
 */
export function useCardWatch(on: boolean, rule: { shown: number; settleMs: number }, told: CardWatchTold): CardWatch | null {
  const bar = Math.round(useBarInset());
  const tell = useRef(told);
  tell.current = told;
  const pictures = useRef(new Map<string, Element>());
  const live = useRef<{ add: (el: Element) => void; drop: (el: Element) => void } | null>(null);
  const { shown: enough, settleMs } = rule;
  useEffect(() => {
    if (!on || typeof IntersectionObserver === 'undefined') return undefined;
    const cards = pictures.current;
    const idOf = (el: Element) => { for (const [id, x] of cards) if (x === el) return id; return null; };
    // On screen at all, and since when with enough of its picture on it.
    const visible = new Set<string>();
    const since = new Map<string, number>();
    let saidVisible = '';
    let saidPlayable = '';
    let settle: ReturnType<typeof setTimeout> | null = null;
    let scroller: Element | null = null;
    const atEnd = () => !!scroller && scroller.scrollTop > 4 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4;
    const say = () => {
      if (settle) { clearTimeout(settle); settle = null; }
      const now = performance.now();
      const seen = [...visible];
      if (seen.join() !== saidVisible) { saidVisible = seen.join(); tell.current.onVisible(seen); }
      let wait = Infinity;
      const ready: string[] = [];
      for (const [id, at] of since) { const left = at + settleMs - now; if (left <= 0) ready.push(id); else wait = Math.min(wait, left); }
      const end = ready.length > 1 && atEnd();
      const words = `${ready.join()}${end ? '.' : ''}`;
      if (words !== saidPlayable) { saidPlayable = words; tell.current.onPlayable(ready, end); }
      if (wait < Infinity) settle = setTimeout(say, wait + 4);
    };
    const forget = (id: string) => { visible.delete(id); since.delete(id); };
    const eye = new IntersectionObserver((seen) => {
      for (const e of seen) {
        const id = idOf(e.target);
        if (!id) continue;
        if (!e.isIntersecting) { forget(id); continue; }
        visible.add(id);
        const room = e.rootBounds?.height ?? window.innerHeight;
        if (e.intersectionRatio * 100 >= enough - 0.5 || e.intersectionRect.height >= room * FILLS) { if (!since.has(id)) since.set(id, performance.now()); }
        else since.delete(id);
      }
      say();
    }, { rootMargin: `0px 0px ${-bar}px 0px`, threshold: STEPS });
    cards.forEach((el) => eye.observe(el));
    live.current = {
      add: (el) => eye.observe(el),
      drop: (el) => { eye.unobserve(el); const id = idOf(el); if (id) { forget(id); say(); } },
    };
    // How the list moves, from its own scroll events, heard on their way down (they do not rise).
    const motion = createListMotion();
    let finger = false;
    let moving = false;
    let rest: ReturnType<typeof setTimeout> | null = null;
    const stopped = () => { rest = null; moving = false; tell.current.onMoving(false); say(); };
    const onScroll = (e: Event) => {
      const box = e.target instanceof Element ? e.target : document.scrollingElement;
      if (box !== scroller) {
        const card = cards.values().next().value;
        if (!box || !card || !box.contains(card) || box.scrollHeight <= box.clientHeight) return;
        scroller = box;
        moving = false;
      }
      const y = scroller?.scrollTop ?? 0;
      const how = moving ? motion.move(y, finger) : motion.start(y, finger);
      moving = true;
      if (how) tell.current.onMoving(true, how);
      if (rest) clearTimeout(rest);
      rest = setTimeout(stopped, REST_MS);
    };
    const touch = (e: TouchEvent) => { finger = e.touches.length > 0; };
    const quiet = { capture: true, passive: true } as const;
    document.addEventListener('scroll', onScroll, quiet);
    (['touchstart', 'touchend', 'touchcancel'] as const).forEach((name) => document.addEventListener(name, touch, quiet));
    return () => {
      eye.disconnect();
      live.current = null;
      if (settle) clearTimeout(settle);
      if (rest) clearTimeout(rest);
      // Left mid-scroll (a page opened over it): at rest, or it would count as flying when it is back.
      if (moving) tell.current.onMoving(false);
      document.removeEventListener('scroll', onScroll, quiet);
      (['touchstart', 'touchend', 'touchcancel'] as const).forEach((name) => document.removeEventListener(name, touch, quiet));
    };
  }, [on, bar, enough, settleMs]);
  // The same function for the list's whole life, so no card is drawn again for it.
  const watch = useRef<CardWatch>((id, picture) => {
    const el = picture as Element;
    const was = pictures.current.get(id);
    if (was && was !== el) live.current?.drop(was);
    pictures.current.set(id, el);
    live.current?.add(el);
    return () => {
      if (pictures.current.get(id) !== el) return;
      live.current?.drop(el);
      pictures.current.delete(id);
    };
  });
  return watch.current;
}
