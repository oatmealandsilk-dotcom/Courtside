import { useEffect } from 'react';

import { isAppleMobileBrowser } from '@/lib/browserDevice';

/**
 * The website runs to the phone's edges (Dec 28, owner: "Website should be edge to edge").
 *
 * iPhone Safari never draws a page's own layers behind its clock and its address bar: each of those two strips is one
 * flat colour. It takes that colour from a fixed box lying along that edge of the page (full width, over 10px deep, at
 * least a tenth solid), each edge on its own, and from the page's background when there is none, which left a plain
 * strip above and below every photo, dimmed page and sheet. So two thin boxes lie along the edges, too faint to see,
 * in the colour the page really is there: whatever is on top at that edge, the see-through things over it counted in.
 * On a photo (barEdges) the picture's own edge also melts into that colour, so it reads as carrying on under the bars.
 * Tried in Safari 26.5 on a simulated iPhone, Dec 28.
 */
const DEEP = 12;
/** Safari passes over a box fainter than 0.1. */
const FAINT = '0.12';
/** The page is looked at again this long after something on it changed, and once more when a fade has had time to end. */
const LOOK_MS = 90;
const SETTLED_MS = 420;

type Rgba = [number, number, number, number];
type Edge = 'top' | 'bottom';

export const barEdges = (top: string, foot: string): object => ({ dataSet: { bars: `${top},${foot}` } });
export const barDim = (alpha: number): object => ({ dataSet: { barsDim: String(alpha) } });

function parse(color: string): Rgba | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex) { const n = parseInt(hex[1], 16); return [n >> 16, (n >> 8) & 255, n & 255, 1]; }
  const m = /^rgba?\(([^)]+)\)$/.exec(color);
  if (!m) return null;
  const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  return p.length >= 3 && p.every((x) => Number.isFinite(x)) ? [p[0], p[1], p[2], p[3] ?? 1] : null;
}

/** How solid an element is drawn, everything it sits in counted. */
function solid(el: Element): number {
  let o = 1;
  for (let at: Element | null = el; at && o > 0.01; at = at.parentElement) o *= Number(getComputedStyle(at).opacity);
  return o;
}

/** The colour at one edge of the page, and whether it is a photo's. */
function look(edge: Edge): { color: string; photo: boolean } | null {
  const y = edge === 'top' ? 1 : window.innerHeight - 2;
  const out = [0, 0, 0];
  let left = 1;
  let photo = false;
  const add = ([r, g, b, a]: Rgba) => {
    out[0] += r * a * left; out[1] += g * a * left; out[2] += b * a * left;
    left *= 1 - a;
  };
  // Near the side, clear of whatever stands in the middle of the edge (the tab bar, a note). On an iPad, or a phone on its
  // side, the right one: the menu down the left stays white over a dimmed page, and the strip lay on it as a pale band.
  for (const el of document.elementsFromPoint(window.innerWidth < 700 ? 8 : window.innerWidth - 8, y)) {
    const { bars, barsDim } = (el as HTMLElement).dataset ?? {};
    if (barsDim) add([0, 0, 0, Number(barsDim) * solid(el)]);
    if (bars) {
      const c = parse(bars.split(',')[edge === 'top' ? 0 : 1]);
      if (c) { photo = left > 0.5; add([c[0], c[1], c[2], solid(el)]); }
    } else {
      const c = parse(getComputedStyle(el).backgroundColor);
      if (c && c[3] > 0) add([c[0], c[1], c[2], c[3] * solid(el)]);
    }
    if (left < 0.02) break;
  }
  if (left > 0.5) return null;
  const [r, g, b] = out.map((v) => Math.round(Math.min(255, v / (1 - left))));
  return { color: `rgb(${r}, ${g}, ${b})`, photo };
}

function strip(edge: Edge) {
  const make = (position: 'fixed' | 'absolute', css: string) => {
    const el = document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = `position:${position};left:0;right:0;${edge}:0;pointer-events:none;z-index:2147483001;${css}`;
    document.body.appendChild(el);
    return el;
  };
  const tint = make('fixed', `height:${DEEP}px;opacity:${FAINT}`);
  // Deeper at the top, where there is only picture; at the foot it stays under the last button.
  // Not fixed (the page itself never scrolls, so it stays put all the same): Safari would take it for the box to match.
  const melt = make('absolute', `height:${edge === 'top' ? 52 : 22}px;opacity:0;transition:opacity 260ms ease-out`);
  let was = '';
  return {
    look() {
      // Safari has no bar along the foot of an iPad or a phone on its side, and there the strip lay over the last 12px of a
      // sheet standing in the middle as a faint band.
      const none = edge === 'bottom' && window.innerWidth >= 700;
      tint.style.display = none ? 'none' : '';
      if (none) { melt.style.opacity = '0'; was = ''; return; }
      const now = look(edge);
      if (!now) return;
      const key = `${now.color}${now.photo}`;
      if (key === was) return;
      was = key;
      tint.style.backgroundColor = now.color;
      // Left in its last colour as it goes, so it fades out rather than turning.
      if (now.photo) {
        const at = (a: number) => now.color.replace('rgb(', 'rgba(').replace(')', `, ${a})`);
        melt.style.backgroundImage = `linear-gradient(to ${edge === 'top' ? 'bottom' : 'top'}, ${now.color}, ${at(0.55)} 32%, ${at(0.16)} 68%, ${at(0)})`;
      }
      melt.style.opacity = now.photo ? '1' : '0';
    },
    remove() { tint.remove(); melt.remove(); },
  };
}

/** Keeps the strips behind iPhone Safari's bars the colour of the page, whatever is on show. Once, for the whole app. */
export function useBarTint() {
  useEffect(() => {
    if (typeof document === 'undefined' || !isAppleMobileBrowser()) return undefined;
    const strips = [strip('top'), strip('bottom')];
    let soon: ReturnType<typeof setTimeout> | undefined;
    let settled: ReturnType<typeof setTimeout> | undefined;
    const lookNow = () => {
      soon = undefined;
      // The loader (public/index.html) is still over everything: its going brings this back.
      if (document.getElementById('cs-launch')) return;
      strips.forEach((s) => s.look());
    };
    const changed = () => {
      soon ??= setTimeout(lookNow, LOOK_MS);
      clearTimeout(settled);
      settled = setTimeout(lookNow, SETTLED_MS);
    };
    // While something scrolls the strips stay as they are, and catch up once it rests: they never flicker with what goes by.
    const scrolled = () => {
      clearTimeout(settled);
      settled = setTimeout(lookNow, 160);
    };
    const watch = new MutationObserver(changed);
    watch.observe(document.getElementById('root') ?? document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class', 'data-bars', 'data-bars-dim'] });
    // The loader going, and anything put beside the app's root (a full-screen picker).
    watch.observe(document.body, { childList: true });
    // A fade the browser runs by itself changes nothing the watch sees: looked at again as it ends.
    document.addEventListener('animationend', changed);
    document.addEventListener('transitionend', changed);
    window.addEventListener('resize', changed);
    window.addEventListener('scroll', scrolled, { capture: true, passive: true });
    changed();
    return () => {
      watch.disconnect();
      document.removeEventListener('animationend', changed);
      document.removeEventListener('transitionend', changed);
      window.removeEventListener('resize', changed);
      window.removeEventListener('scroll', scrolled, { capture: true });
      clearTimeout(soon);
      clearTimeout(settled);
      strips.forEach((s) => s.remove());
    };
  }, []);
}
