import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import * as haptics from '@/lib/haptics';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font } from '@/theme';

/*
 * The browser's twin of the When wheel (WhenWheel.tsx): the same rows, the same band, the same live answer. A browser
 * scrolls it (a mouse wheel, a trackpad, a finger on a phone's browser) and snaps a row at a time with its own scroll
 * snapping; a mouse can also drag it, and once it has the focus the arrow keys move it a row (Page Up / Page Down four,
 * Home / End to the ends). Rows tip back and fade with their distance from the middle, drawn straight onto the rows as it
 * scrolls, so nothing on the page is drawn again for a frame of it.
 */

export interface WheelItem {
  key: string;
  label: string;
  a11y?: string;
}

export const WHEEL_ROW = 46;
export const WHEEL_ROWS = 3;
const PAD = WHEEL_ROW * Math.floor(WHEEL_ROWS / 2);
/** As the phone's twin: the rows round the middle first, the rest a moment after it has opened. */
const NEAR = 4;
const REST_MS = 420;

/** The scrollbar a browser would draw down the wheel's side: never (one sheet of style, added once). */
let styled = false;
function hideBars() {
  if (styled || typeof document === 'undefined') return;
  styled = true;
  const tag = document.createElement('style');
  tag.textContent = '.cs-wheel{scrollbar-width:none}.cs-wheel::-webkit-scrollbar{display:none}';
  document.head.appendChild(tag);
}

export function Wheel({ items, index, onIndex, min = 0, label, flex = 1 }: {
  items: WheelItem[];
  index: number;
  onIndex: (i: number) => void;
  min?: number;
  label: string;
  flex?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const rows = useRef<(HTMLDivElement | null)[]>([]);
  const n = items.length;
  const first = useRef(index).current;
  const [all, setAll] = useState(false);
  useEffect(() => { const t = setTimeout(() => setAll(true), REST_MS); return () => clearTimeout(t); }, []);
  useLayoutEffect(() => { if (all) draw(); }, [all]); // eslint-disable-line react-hooks/exhaustive-deps
  const told = useRef(index);
  const latest = useRef({ onIndex, min, n });
  latest.current = { onIndex, min, n };
  const [ring, setRing] = useState(false);
  useLayoutEffect(hideBars, []);

  /** Each row tipped and faded for where it is now. */
  const draw = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const y = el.scrollTop;
    rows.current.forEach((row, i) => {
      if (!row) return;
      const d = (i * WHEEL_ROW - y) / WHEEL_ROW;
      const a = Math.min(3, Math.abs(d));
      const gone = i < latest.current.min;
      row.style.opacity = String(Math.max(0.16, 1 - a * 0.42) * (gone ? 0.45 : 1));
      row.style.transform = `perspective(480px) rotateX(${Math.max(-2.6, Math.min(2.6, d)) * -17}deg) scale(${1 - Math.min(1, a) * 0.3})`;
    });
  }, []);

  const rowAt = () => {
    const el = box.current;
    if (!el) return told.current;
    const raw = Math.min(latest.current.n - 1, Math.max(0, Math.round(el.scrollTop / WHEEL_ROW)));
    return Math.max(latest.current.min, raw);
  };
  const frame = useRef(0);
  const onScroll = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(draw);
    const i = rowAt();
    if (i !== told.current) {
      told.current = i;
      haptics.tick();
      latest.current.onIndex(i);
    }
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // A move of the page's or a key's: glided here by hand, with the browser's snapping off on the way (its own smooth
  // scroll, snapping as it went, could stop a row short), and on again once there.
  const still = useReducedMotion();
  const glide = useRef(0);
  const aim = useRef(0); // the row a glide is on its way to (a held key adds to it, not to the row passing by)
  const stopGlide = () => {
    if (!glide.current) return;
    cancelAnimationFrame(glide.current);
    glide.current = 0;
    if (box.current) box.current.style.scrollSnapType = 'y mandatory';
  };
  useEffect(() => stopGlide, []); // eslint-disable-line react-hooks/exhaustive-deps
  const scrollToRow = (i: number, smooth: boolean) => {
    const el = box.current;
    if (!el) return;
    stopGlide();
    const from = el.scrollTop;
    const to = i * WHEEL_ROW;
    const far = to - from;
    if (!smooth || still || Math.abs(far) < 1) { el.scrollTop = to; return; }
    aim.current = i;
    const ms = Math.min(420, 180 + (Math.abs(far) / WHEEL_ROW) * 24);
    const t0 = performance.now();
    el.style.scrollSnapType = 'none';
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      el.scrollTop = from + far * (1 - (1 - k) ** 3);
      if (k < 1) glide.current = requestAnimationFrame(step);
      else { glide.current = 0; el.style.scrollSnapType = 'y mandatory'; }
    };
    glide.current = requestAnimationFrame(step);
  };
  // Opened, or moved by the page (a time gone by once the day is today): there at once. A row the wheel itself told the
  // page about is left alone (it may already be gliding on past it).
  const placed = useRef(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (!placed.current || index !== told.current) {
      placed.current = true;
      told.current = index;
      scrollToRow(index, false);
    }
    draw();
  }, [index, n, min]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (i: number) => {
    const to = Math.min(n - 1, Math.max(min, i));
    scrollToRow(to, true);
  };

  // A mouse drags it like a finger: the browser's own snapping is off while the button is down, then the nearest row
  // (with a little of the drag's speed carried on) eases into the middle.
  const drag = useRef<{ y: number; top: number; t: number; v: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    stopGlide();
    if (e.pointerType !== 'mouse' || e.button !== 0 || !box.current) return;
    drag.current = { y: e.clientY, top: box.current.scrollTop, t: performance.now(), v: 0, moved: false };
    box.current.style.scrollSnapType = 'none';
    box.current.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = box.current;
    if (!d || !el) return;
    const now = performance.now();
    const next = d.top - (e.clientY - d.y);
    if (Math.abs(e.clientY - d.y) > 3) d.moved = true;
    d.v = (next - el.scrollTop) / Math.max(1, now - d.t);
    d.t = now;
    el.scrollTop = next;
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = box.current;
    drag.current = null;
    if (!d || !el) return;
    el.releasePointerCapture(e.pointerId);
    el.style.scrollSnapType = 'y mandatory';
    if (!d.moved) {
      // A click on a row: with the pointer held by the wheel (setPointerCapture) the row itself never hears it.
      const row = Math.floor((e.clientY - el.getBoundingClientRect().top + el.scrollTop - PAD) / WHEEL_ROW);
      if (row >= min && row < n) go(row);
      return;
    }
    // The click that ends a drag is not a tap on the row under it.
    dragged.current = true;
    setTimeout(() => { dragged.current = false; }, 0);
    const carried = el.scrollTop + d.v * 160;
    scrollToRow(Math.min(n - 1, Math.max(min, Math.round(carried / WHEEL_ROW))), true);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : e.key === 'PageDown' ? 4 : e.key === 'PageUp' ? -4 : e.key === 'End' ? n : e.key === 'Home' ? -n : 0;
    if (!by) return;
    e.preventDefault();
    go((glide.current ? aim.current : told.current) + by);
  };

  const now = items[index];
  return (
    <div
      ref={box}
      className="cs-wheel"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={n - 1}
      aria-valuenow={index}
      aria-valuetext={now?.a11y ?? now?.label}
      onScroll={onScroll}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={stopGlide}
      onFocus={(e) => setRing(e.currentTarget.matches(':focus-visible'))}
      onBlur={() => setRing(false)}
      style={{
        flex, minWidth: 0, height: WHEEL_ROW * WHEEL_ROWS, overflowY: 'auto', overflowX: 'hidden', scrollSnapType: 'y mandatory',
        overscrollBehavior: 'contain', position: 'relative', outline: 'none', borderRadius: 12, cursor: 'grab', userSelect: 'none',
        WebkitUserSelect: 'none', touchAction: 'pan-y', boxShadow: ring ? `inset 0 0 0 2px ${colors.brand}` : undefined,
      }}
    >
      <div style={{ height: PAD }} />
      {items.map((it, i) => (!all && Math.abs(i - first) > NEAR ? <div key={it.key} style={{ height: WHEEL_ROW, scrollSnapAlign: i < min ? 'none' : 'center' }} /> : (
        <div
          key={it.key}
          ref={(el) => { rows.current[i] = el; }}
          onClick={() => { if (i >= min && !dragged.current) go(i); }}
          style={{
            height: WHEEL_ROW, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px',
            scrollSnapAlign: i < min ? 'none' : 'center', whiteSpace: 'nowrap', overflow: 'hidden',
            fontSize: 26, lineHeight: '32px', letterSpacing: -0.5, fontVariantNumeric: 'tabular-nums',
            ...font('500'), color: i < min ? colors.textFaint : colors.text,
            cursor: i < min ? 'default' : 'pointer', willChange: 'transform, opacity',
          }}
        >
          {it.label}
        </div>
      )))}
      <div style={{ height: PAD }} />
    </div>
  );
}
