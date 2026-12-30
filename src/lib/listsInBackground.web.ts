import { startTransition } from 'react';
import { VirtualizedList } from 'react-native';

/**
 * In a browser, a long list builds the rows ahead of the finger as background work. react-native-web builds up to four of
 * them in one unbroken go, and the page cannot draw a frame meanwhile: a mid-range phone stood still for a third to three
 * quarters of a second in the middle of a flick, each time cards came into range. As background work React lets go every
 * few milliseconds, so the page keeps scrolling, and the rows are still in long before they are reached (a list builds
 * three screens ahead). Done once here, for every list. If react-native-web moves its parts, this changes nothing.
 */
type Rows = { setState?: (this: unknown, next: unknown, done?: () => void) => void };
const rows = (VirtualizedList as unknown as { prototype?: Rows } | undefined)?.prototype;
if (typeof rows?.setState === 'function') {
  const atOnce = rows.setState;
  rows.setState = function inBackground(next, done) { startTransition(() => { atOnce.call(this, next, done); }); };
}
export {};
