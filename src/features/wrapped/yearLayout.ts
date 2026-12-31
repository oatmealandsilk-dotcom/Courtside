/*
 * Where the photos stand in Your year in tennis (YearPage). Plain sums, no drawing, so the page and the picture you share
 * lay the same photos the same way. The measures are those of the clip Robert picked (Dec 31, 2026: "The old twelve photos
 * was" good), drawn 390 by 844.
 */

export interface Box { x: number; y: number; w: number; h: number }

/** A photo's place is 3:2 on its side, as most tennis photos are; when most of someone's stand upright, a post's 4:5. */
export const isWide = (shapes: number[]) => shapes.filter((s) => s >= 1).length * 2 >= shapes.length;
const tall = (wide: boolean) => (wide ? 2 / 3 : 5 / 4);

/** A photo of this shape (width over height), whole, as big as `room` lets it be: in its middle, or standing on its foot. */
export function whole(shape: number, room: Box, foot = false): Box {
  const w = Math.min(room.w, room.h * shape);
  const h = w / shape;
  return { x: room.x + (room.w - w) / 2, y: room.y + (foot ? room.h - h : (room.h - h) / 2), w, h };
}

/** `n` places in `cols` columns, each with `under` below it for its words; smaller only where `room` is too short for them. */
export function grid(n: number, room: Box, wide: boolean, cols: number, gap: { x: number; y: number }, under: number): Box[] {
  const rows = Math.ceil(n / cols);
  const full = (room.w - gap.x * (cols - 1)) / cols;
  const h = Math.min(full * tall(wide), (room.h - gap.y * (rows - 1)) / rows - under);
  // On a short screen a place loses a little of its height before it loses its width.
  const w = Math.min(full, (h / tall(wide)) * 1.3);
  const step = w + (cols > 1 ? (room.w - w * cols) / (cols - 1) : 0);
  return Array.from({ length: n }, (_, i) => ({ x: room.x + (i % cols) * step, y: room.y + Math.floor(i / cols) * (h + under + gap.y), w, h }));
}

/** How many across while they come in: twelve stand three by four on their side, four by three upright. */
export const across = (wide: boolean) => (wide ? 3 : 4);
/** And when a few of them stand on their own: larger. */
export const acrossFew = (n: number, wide: boolean) => (n <= 1 ? 1 : n <= 4 ? 2 : n <= 6 ? (wide ? 2 : 3) : across(wide));

/** The card the photos end on, 360 across: `h` high on the page, and 9:16 as the picture you share. */
export const CARD = { w: 360, h: 576, shared: 640, side: 16.5 } as const;
export function cardLay(n: number, wide: boolean, h: number) {
  const top = h > CARD.h ? 112 : 88;
  const foot = h > CARD.h ? 112 : 74;
  const few = n === 2 || n === 3;
  const cols = few ? n : acrossFew(n, wide);
  const spots = grid(n, { x: CARD.side, y: top, w: CARD.w - CARD.side * 2, h: h - top - foot - 14 }, wide, cols, { x: 3.5, y: cols > 2 && wide ? 20 : 8 }, 0);
  // With two or three photos, or none, the days are written large.
  return { title: top - 60, spots, days: !n ? h * 0.3 : few ? top + spots[0].h + 48 : null, foot: foot - 36 };
}

/* How long each photo stays before the next, in ms: slow, then quicker, slow again for the most liked and for the last. */
const PACE = [1500, 1150, 850, 600, 500, 450, 500, 500, 420, 420, 500];
export const photoMs = (i: number, n: number, liked: boolean) => (liked ? 1500 : i === n - 1 ? 1550 : n <= 4 ? 1400 : PACE[Math.min(i, PACE.length - 1)]);
