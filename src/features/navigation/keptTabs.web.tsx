import React, { useLayoutEffect, useRef } from 'react';

import type { KeptPage } from './keptTabs';

export type { KeptPage } from './keptTabs';

/**
 * The tabs a browser has built already, for a swipe between them (Dec 30, owner: "Imagine your making it as smooth as
 * instagrams"). A tab stays built once it has been on show, only out of sight (the router skips it: content-visibility),
 * but a swipe used to draw a second copy of it to slide in beside the page: the whole Feed or your whole profile, built
 * as the finger set off, so on an ordinary phone the page stood still under it for a third of a second. The tab itself
 * slides in now, where its reader left it, and nothing is built for it.
 *
 * Nothing here goes through React: the tab's own box is moved beside the page and shown while the swipe lasts, and
 * given back just as the router had it. A tab not built yet has no mark, and slides in as a copy as before.
 */
const marks = new Map<string, HTMLElement>();

/** In every tab, drawing nothing: where that tab is in the page. */
export function KeptTabMark({ pane }: { pane: string }) {
  const el = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const at = el.current;
    if (!at) return undefined;
    marks.set(pane, at);
    return () => { if (marks.get(pane) === at) marks.delete(pane); };
  }, [pane]);
  return <span ref={el} hidden />;
}

/** The tab's own box in the router's row of tabs: the outermost one that holds it and not another tab. Null when it, or every other, is not built. */
function sceneOf(pane: string, other?: string): HTMLElement | null {
  const there = marks.get(pane);
  const here = other !== undefined ? marks.get(other) : [...marks.values()].find((el) => el !== there && el.isConnected);
  if (!here?.isConnected || !there?.isConnected || here === there) return null;
  let scene: HTMLElement = there;
  while (scene.parentElement && !scene.parentElement.contains(here)) scene = scene.parentElement;
  return scene.parentElement && scene !== there ? scene : null;
}

/**
 * A tab built out of sight has only been built: the browser skips it, and so measured and placed everything in it in one
 * go the first time it was shown, holding up the tap or the finger that asked for it. Done here instead, in a quiet
 * moment, without showing it; the browser keeps what it worked out.
 */
export function layAhead(pane: string) {
  const scene = sceneOf(pane);
  if (!scene || scene.style.getPropertyValue('content-visibility') !== 'hidden' || scene.style.getPropertyPriority('content-visibility')) return;
  // (Still cut to nothing by the router's clip-path, and put back before the browser draws.)
  scene.style.setProperty('content-visibility', 'visible');
  void scene.offsetHeight;
  void (scene.firstElementChild as HTMLElement | null)?.offsetHeight;
  scene.style.setProperty('content-visibility', 'hidden');
}

/** The tab `to`, as it lies built beside the tab `from` that is on show; null when either is not built. */
export function keptTab(from: string, to: string): KeptPage | null {
  const scene = sceneOf(to, from);
  const row = scene?.parentElement;
  if (!scene || !row) return null;
  // What clips the row of tabs to the page's width, up to the swipe's own surface (which does the clipping meanwhile).
  const clips: HTMLElement[] = [];
  for (let el: HTMLElement | null = row; el && el.dataset.swipeSurface !== 'true'; el = el.parentElement) {
    if (getComputedStyle(el).overflowX !== 'visible') clips.push(el);
  }
  const undo: (() => void)[] = [];
  /** Over whatever the router's own redraw says meanwhile (`important`), and taken off again on its own. */
  const set = (el: HTMLElement, name: string, value: string) => {
    const had = el.style.getPropertyValue(name);
    const how = el.style.getPropertyPriority(name);
    el.style.setProperty(name, value, 'important');
    undo.push(() => {
      // Changed by a redraw meanwhile (the router took our word off as it set its own): that one stands.
      if (el.style.getPropertyPriority(name) !== 'important') return;
      if (had) el.style.setProperty(name, had, how); else el.style.removeProperty(name);
    });
  };
  let watch: MutationObserver | null = null;
  return {
    beside(direction, gap) {
      if (undo.length) return;
      clips.forEach((el) => set(el, 'overflow', 'visible'));
      set(scene, 'transform', `translate3d(calc(${direction * 100}% + ${direction * gap}px),0,0)`);
      set(scene, 'pointer-events', 'none');
      set(scene, 'z-index', '0');
      set(scene, 'clip-path', 'none');
      set(scene, 'content-visibility', 'visible');
    },
    whenShown(then) {
      watch?.disconnect();
      // The router's redraw takes "out of sight" off the tab: heard in that same go, before the browser draws.
      const seen = () => scene.style.getPropertyPriority('content-visibility') !== 'important' && scene.style.getPropertyValue('content-visibility') !== 'hidden';
      const w = new MutationObserver(() => { if (watch === w && seen()) { w.disconnect(); watch = null; then(); } });
      watch = w;
      w.observe(scene, { attributes: true, attributeFilter: ['style'] });
      return () => { w.disconnect(); if (watch === w) watch = null; };
    },
    letGo() { watch?.disconnect(); watch = null; undo.splice(0).reverse().forEach((fn) => fn()); },
  };
}
