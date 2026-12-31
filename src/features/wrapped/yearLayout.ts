/*
 * Where the photos stand in Your year in tennis (YearPage). Plain sums, no drawing, so the page and the picture you share
 * lay the same photos in the same places.
 */

export interface Box { x: number; y: number; w: number; h: number }

/** A photo's place in a row or a grid is an upright 4:5, as a post's is. */
const UP = 5 / 4;

/** How many across: twelve stand three by four. */
export const across = (n: number) => (n <= 1 ? 1 : n <= 4 ? 2 : 3);

/** The least upright a place gets before the grid narrows instead. */
const SQUAT = 0.96;

/** `n` places as wide as `room`, upright as far as its height lets them be, each with `under` left below it for its words. */
export function grid(n: number, room: Box, gap: number, under: number, cols = across(n)): Box[] {
  const rows = Math.ceil(n / cols);
  const tall = (room.h - gap * (rows - 1)) / rows - under;
  const w = Math.min((room.w - gap * (cols - 1)) / cols, tall / SQUAT);
  const h = Math.min(w * UP, tall);
  const left = room.x + (room.w - w * cols - gap * (cols - 1)) / 2;
  return Array.from({ length: n }, (_, i) => ({ x: left + (i % cols) * (w + gap), y: room.y + Math.floor(i / cols) * (h + under + gap), w, h }));
}

/** A photo of this shape (width over height), whole, as big as `room` lets it be, in its middle. */
export function whole(shape: number, room: Box): Box {
  const w = Math.min(room.w, room.h * shape);
  const h = w / shape;
  return { x: room.x + (room.w - w) / 2, y: room.y + (room.h - h) / 2, w, h };
}

/** The picture you share, 360 across: where its photos go. */
export const CARD = { w: 360, h: 640, side: 24, top: 92, foot: 98 } as const;
/** Two or three stand in one row, and the days are written large under it (daysTop). */
export const cardGrid = (n: number) => grid(n, { x: CARD.side, y: CARD.top, w: CARD.w - CARD.side * 2, h: CARD.h - CARD.top - CARD.foot }, 7, 0, n === 3 ? 3 : undefined);
export const daysTop = (n: number) => (!n ? 190 : n === 2 || n === 3 ? CARD.top + cardGrid(n)[0].h + 48 : null);

/* How long each photo stays before the next, in ms: slow, then quicker, slow for the most liked and for the last. */
const PACE = [1500, 1150, 900, 700, 600, 560];
export const photoMs = (i: number, n: number, liked: boolean) => (liked || i === n - 1 ? 1500 : n <= 4 ? 1400 : PACE[Math.min(i, PACE.length - 1)]);
