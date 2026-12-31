import { OPEN_COURTS, type OpenCourt } from '@/features/dayOne/court/openCourts';
import type { SurfacePreference } from '@/data/types';

/*
 * Where everything stands in Your year in tennis (YearPage): your own court from above, and a ball on it for every day you
 * played. Plain sums, no drawing, so the page and the picture you share lay the same balls in the same places.
 */

export interface Spot { x: number; y: number }
export interface YearStage {
  photo: { left: number; top: number; width: number; height: number };
  /** The court's own lines. */
  court: { left: number; right: number; top: number; foot: number; net: number };
}
export const yearPhoto = (surface: SurfacePreference | undefined): OpenCourt => OPEN_COURTS[surface ?? 'hard'];

/** How much darker the photo is drawn, so white words read on it: the grass one has bright leaves where the words go. */
export const yearShade = (surface: SurfacePreference | undefined) => `rgba(4, 16, 20, ${surface === 'grass' ? 0.36 : 0.15})`;

/** The photo laid so the court's lines run from `top` to `foot`, and it covers the whole of `width` by `height`. */
export function layYear({ shape, court }: OpenCourt, width: number, height: number, top: number, foot: number): YearStage {
  const middle = (court.left + court.right) / 2;
  const tall = Math.max((foot - top) / (court.foot - court.top), width / 2 / Math.min(middle, 1 - middle) / shape, (height - top) / (1 - court.top), top / court.top);
  const wide = tall * shape;
  const left = width / 2 - middle * wide;
  const y = top - court.top * tall;
  return {
    photo: { left, top: y, width: wide, height: tall },
    court: { left: left + court.left * wide, right: left + court.right * wide, top, foot: y + court.foot * tall, net: y + court.net * tall },
  };
}

/** The same numbers every time for the same days, so a ball never moves between the page and the picture. */
function seeded(seed: number) {
  let s = (seed % 2147483646) + 1;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

/** How big a ball is: big for a few, small enough that a full year still shows the court between them. */
export const ballSize = (n: number, courtWidth: number) => Math.round((courtWidth / 300) * (n <= 12 ? 17 : n <= 60 ? 14.5 : n <= 180 ? 12.5 : 10.5) * 10) / 10;

/** A place on the court for each day, as shares of it (0 to 1 across and down): spread out, never on the net. */
export function scatter(days: string[], net: number): Spot[] {
  const rnd = seeded(days.reduce((sum, d) => sum + Number(d.slice(5, 7)) * 31 + Number(d.slice(8)), 7));
  const out: Spot[] = [];
  for (let i = 0; i < days.length; i += 1) {
    // The first is where the page opens: on your side, left of the middle.
    if (!i) { out.push({ x: 0.24, y: 0.86 }); continue; }
    let best: Spot = { x: 0.5, y: 0.7 };
    let far = -1;
    for (let k = 0; k < 14; k += 1) {
      const at = { x: 0.05 + rnd() * 0.9, y: 0.03 + rnd() * 0.94 };
      if (Math.abs(at.y - net) < 0.022) continue;
      // (The court is about twice as long as it is wide.)
      let near = Infinity;
      for (const o of out) near = Math.min(near, (o.x - at.x) ** 2 + ((o.y - at.y) * 2.1) ** 2);
      if (near > far) { far = near; best = at; }
    }
    out.push(best);
  }
  return out;
}

export const onCourt = ({ court }: YearStage, s: Spot): Spot => ({ x: court.left + s.x * (court.right - court.left), y: court.top + s.y * (court.foot - court.top) });

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The balls lined up by month, from the first month played to the last. */
export function monthRows(days: string[], { court }: YearStage, size: number) {
  const of = (d: string) => Number(d.slice(5, 7)) - 1;
  const first = of(days[0]);
  const count = of(days[days.length - 1]) - first + 1;
  const n = Array.from({ length: count }, (_, i) => days.filter((d) => of(d) === first + i).length);
  const pitch = Math.min(count > 8 ? 58 : 46, (court.foot - court.top - 20) / count);
  const y0 = count > 8 ? court.top + 10 + pitch / 2 : court.top + (court.foot - court.top) * 0.36 - ((count - 1) * pitch) / 2;
  const step = Math.min(size + 3, (court.right - court.left - 44) / Math.max(1, ...n));
  const x0 = court.left + 14;
  const seen = new Array<number>(count).fill(0);
  return {
    size: Math.min(size, step + 1.5),
    spots: days.map((d) => { const m = of(d) - first; const k = seen[m]; seen[m] += 1; return { x: x0 + k * step, y: y0 + m * pitch }; }),
    rows: n.map((c, i) => ({ name: MONTHS[first + i], n: c, y: y0 + i * pitch, end: x0 + (c - 1) * step + size / 2 + 6, most: c === Math.max(...n) && count > 1 })),
  };
}

/** A block of `n` balls in the middle of one half of the court: matches won on yours, lost on the other. */
export function block(n: number, { court }: YearStage, size: number, half: 'near' | 'far'): Spot[] {
  const w = court.right - court.left;
  const across = Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n * 1.7))));
  const step = Math.min(size + 5, (w * 0.8) / across);
  const down = Math.ceil(n / across);
  const mid = half === 'near' ? (court.net + court.foot) / 2 : (court.net + court.top) / 2;
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / across);
    const inRow = Math.min(across, n - row * across);
    return { x: (court.left + court.right) / 2 + ((i % across) - (inRow - 1) / 2) * step, y: mid + (row - (down - 1) / 2) * step };
  });
}

export interface Camera { x: number; y: number; z: number }

/** The stage moved so `at` stands on `to`, `z` times as close, never past the photo's own edges. Its middle is the page's. */
export function look({ photo }: YearStage, width: number, height: number, at: Spot, to: Spot, zoom: number): Camera {
  const z = Math.max(zoom, width / photo.width, height / photo.height);
  const cx = width / 2;
  const cy = height / 2;
  const keep = (v: number, start: number, long: number, room: number, c: number) => Math.min(-c - (start - c) * z, Math.max(room - c - (start + long - c) * z, v));
  return { z, x: keep(to.x - cx - (at.x - cx) * z, photo.left, photo.width, width, cx), y: keep(to.y - cy - (at.y - cy) * z, photo.top, photo.height, height, cy) };
}

/** Where a place on the stage is on the page, through that camera. */
export const seen = (p: Spot, cam: Camera, width: number, height: number): Spot => ({ x: width / 2 + cam.x + (p.x - width / 2) * cam.z, y: height / 2 + cam.y + (p.y - height / 2) * cam.z });

/* When each day's ball lands, in ms from the start: the first alone, then slowly, then the year pours in. */
export const FIRST_MS = 420;
const ALONE_MS = 1500;
export const pourMs = (n: number) => (n < 2 ? 0 : Math.min(5000, 500 + n * 170));
export const landings = (n: number) => Array.from({ length: n }, (_, i) => (i ? ALONE_MS + pourMs(n) * (n > 2 ? ((i - 1) / (n - 2)) ** 0.62 : 0.4) : FIRST_MS));
export const daysMs = (n: number) => ALONE_MS + pourMs(n) + (n < 2 ? 1500 : 1900);
export const pullBack = { wait: ALONE_MS - 150, ms: (n: number) => Math.max(1300, pourMs(n) + 150) };
