import { makeMutable } from 'react-native-reanimated';
import type { GestureType } from 'react-native-gesture-handler';

/**
 * Which swipe layer owns the finger right now, read on the animation thread.
 *
 * Swipe surfaces nest: the tab pager holds the section swipes, which on the
 * profile hold the grid's own swipe. Only one may move for a given drag. The
 * deepest layer gets first refusal by needing the least movement to start;
 * once it has claimed the drag, the layers above it stand down.
 *
 * 0 means nobody; otherwise it is the claimant's depth plus one.
 */
export const claimedDepth = makeMutable(0);

/**
 * The tab row's own swipe (TabsPager), filled in as the row is built, for the section rows inside
 * the tabs to name (SectionPager). On an iPhone two of these swipes would otherwise shut each other
 * out: the first one iPhone counts as dragging, about 10 points in, takes the finger from the
 * other for good, whichever of them ends up wanting it. Named, the two follow one finger together
 * and claimedDepth alone says which one moves.
 */
export const tabRowPan: { current: GestureType | undefined } = { current: undefined };

/** How far a finger must travel sideways before a layer at this depth takes the drag. */
export function activationDistance(depth: number) {
  'worklet';
  return 8 + Math.max(0, 2 - depth) * 3;
}

/**
 * Whether a layer at this depth should let one more touch event pass before
 * taking the drag. The innermost layer claims at once; the layers above it
 * wait a beat so a fast flick cannot slip past the layer that should own it.
 */
export function waitsForDeeper(depth: number) {
  'worklet';
  return depth < 2;
}

/**
 * The strip of page background between two section panes while they slide
 * (SectionPager, on the phone and in the browser alike).
 */
export const PAGE_GUTTER = 12;

/**
 * Where, and when, a finger last came down on photos that swipe sideways inside a page (HoldsSwipe), written on the
 * animation thread. Every swipe layer hears a finger come down before any of them hears it move, so by the first move
 * each of them can tell the finger is the photos' and stand down.
 *
 * Why not lockPageSwipe alone: that goes through the app's other thread, so a quick flick was the page's before the
 * lock arrived, and it lets go when iPhone hands the finger to the photos' own scrolling (tried in the Simulator, Dec 28).
 * Nothing here needs letting go of: it is only ever about the one touch it names.
 */
export const stripTouch = makeMutable({ x: -1, y: -1, at: 0 });

/** Whether the touch that came down at this spot on the screen, at this time (Date.now()), came down on such photos. */
export function onStrip(x: number, y: number, at: number) {
  'worklet';
  const t = stripTouch.value;
  return Math.abs(t.x - x) < 0.5 && Math.abs(t.y - y) < 0.5 && Math.abs(t.at - at) < 100;
}
