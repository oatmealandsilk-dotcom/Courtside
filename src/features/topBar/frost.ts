/*
 * The see-through top (TOP_FADE '9', "Same places, see-through", Dec 15, owner: "basically full screen with the fade
 * taking up very Mina space and feeling integrated into the app", Mina meaning minimal). Every word and button of a
 * tab's top stays exactly where it is today; what changes is what is behind them. Today the page stops at a hard edge
 * under the top; here it runs on up under the title, the buttons, Feed's section words and the clock, frosted
 * (blurred) and veiled in the page's own colour so the words on top still read over a photo, and the frost thins out
 * to nothing just past the top's end: no band, no grey line, no hairline. Over the page's own colour (most of what
 * passes under) the veil can't be seen at all, only the blur; over a photo or a clip the page seems to melt away
 * toward the top of the phone, most behind the clock.
 *
 * At a page's top nothing is drawn at all (the frost comes in over the first few points of scroll, `cover`), so a
 * page at rest is today's exactly. These are the numbers both the iPhone (TopFrost.tsx) and the browser
 * (TopFrost.web.tsx) draw from. Every y is points from the very top of the phone; `top` is where the top ends (the
 * bottom of the title line, or of Feed's section words), as measured.
 */

/**
 * The numbers (points, and 0 to 1 for strengths):
 *  - rampUp / rampDown: the frost is whole down to `rampUp` above the top's end and gone `rampDown` below it (only
 *    ever over a page that has left its top: at its top nothing is drawn, so its first row is untouched).
 *  - coverOver: points of scroll over which the frost comes in from nothing (a page at its top has none).
 *  - clock / main: the veil of the page's own colour over the frosted page: `clock` behind the clock (down to
 *    `clockHold` of the status bar's height), easing into `main` by `clockTo` points below the status bar, `main` from
 *    there down through the title, the buttons and the section words. A dark page (Night, New York) has its own pair
 *    (`darkClock`, `darkMain`). Android has no blur, so there the veil alone hides what is under the words
 *    (`flatClock`, `flatMain`, nearly solid).
 *  - blur: a browser's blur where it is whole, in px (points), with `sat` (more colour) on its strongest layer, as
 *    Apple's material has on a phone, so a photo under it frosts in its own colours rather than grey; ios: an
 *    iPhone's (expo-blur's 0 to 100, Apple's thinnest material), whose thinning is cut into `bands` thin strips, each a
 *    little weaker than the one above.
 */
export const FROST = {
  rampUp: 16,
  rampDown: 12,
  coverOver: 10,
  clock: 0.82,
  main: 0.66,
  clockHold: 0.7,
  clockTo: 12,
  darkClock: 0.86,
  darkMain: 0.72,
  flatClock: 0.96,
  flatMain: 0.9,
  blur: 12,
  sat: 1.8,
  ios: 36,
  bands: 8,
};
export const FROST_COVER_OVER = FROST.coverOver;
export type FrostKind = 'light' | 'dark' | 'flat';

/**
 * The browser's blur, as layers stacked over each other (each blurs what the ones before it left): [px, whole down to,
 * gone by], the two ends in points relative to the top's end. The strongest thins out first and the faintest last,
 * over the frost's thinning, so the blur goes from whole to nothing smoothly; where all three are whole they add up to
 * about FROST.blur.
 */
export function frostWebLayers(): [px: number, whole: number, gone: number, more: string][] {
  const from = -FROST.rampUp;
  const span = FROST.rampUp + FROST.rampDown;
  const b = FROST.blur;
  const more = FROST.sat !== 1 ? ` saturate(${FROST.sat})` : '';
  return [
    [b * 0.8, from, from + span * 0.5, more],
    [b * 0.45, from + span * 0.25, from + span * 0.8, ''],
    [b * 0.18, from + span * 0.55, FROST.rampDown, ''],
  ];
}

/** Smooth step, 0 to 1. */
function ease(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** Where the frost ends (points from the top of the phone): a few points past the top's end. */
export function frostEnd(top: number): number {
  return top + FROST.rampDown;
}

/**
 * The veil's stops: [y, how strong]. `status` is the status bar's height, `top` the top's end. The thinning under the
 * words is eased (no visible start or end to it), in steps of 2 points.
 */
export function frostTintStops(status: number, top: number, kind: FrostKind): [number, number][] {
  const clock = kind === 'flat' ? FROST.flatClock : kind === 'dark' ? FROST.darkClock : FROST.clock;
  const main = kind === 'flat' ? FROST.flatMain : kind === 'dark' ? FROST.darkMain : FROST.main;
  const from = Math.max(status, top - FROST.rampUp);
  const to = frostEnd(top);
  const stops: [number, number][] = [[0, clock]];
  // Behind the clock, then eased into the strength behind the words (no visible step between the two).
  const hold = status * FROST.clockHold;
  const into = Math.min(from, status + FROST.clockTo);
  if (into > hold + 1 && Math.abs(clock - main) > 0.005) {
    stops.push([hold, clock]);
    const k = Math.max(2, Math.round((into - hold) / 3));
    for (let i = 1; i <= k; i++) stops.push([hold + ((into - hold) * i) / k, clock + (main - clock) * ease(i / k)]);
  } else stops.push([Math.max(1, into), main]);
  if (from > stops[stops.length - 1][0]) stops.push([from, main]);
  const n = Math.max(2, Math.round((to - from) / 2));
  for (let i = 1; i <= n; i++) {
    const y = from + ((to - from) * i) / n;
    stops.push([y, main * (1 - ease(i / n))]);
  }
  return stops;
}

/**
 * The iPhone's blur, as strips with no overlap: [y, height, strength 0 to 1]. One whole strip from the top of the
 * phone down to where the thinning starts, then FROST.bands thin ones, each weaker by an eased step, to nothing at the
 * frost's end.
 */
export function frostBands(top: number): { y: number; h: number; k: number }[] {
  const from = Math.max(0, top - FROST.rampUp);
  const to = frostEnd(top);
  const bands = [{ y: 0, h: from, k: 1 }];
  const n = FROST.bands;
  for (let i = 0; i < n; i++) {
    const y0 = from + ((to - from) * i) / n;
    const y1 = from + ((to - from) * (i + 1)) / n;
    bands.push({ y: y0, h: y1 - y0, k: 1 - ease((i + 0.5) / n) });
  }
  return bands.filter((b) => b.h > 0.25);
}
