import { useSyncExternalStore } from 'react';

/**
 * In a browser, a page that took the phone's bar away and leaves with its own move (Ask a coach dropping away, or
 * shrinking back into the box it grew from) brings the bar back as that move starts, so the two move together instead
 * of the bar sliding up only once the page has gone (Dec 15 sweep). Said with the page's own address; the app's frame
 * forgets it once the page is no longer the one on show.
 */
let closing: string | null = null;
const listeners = new Set<() => void>();
const read = () => closing;
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** The page at this address has started to leave (null: none is). */
export function barBackWith(path: string | null) {
  if (closing === path) return;
  closing = path;
  listeners.forEach((fn) => fn());
}

/** The address of the page leaving with the bar coming back, if one is. */
export function useBarBackWith(): string | null {
  return useSyncExternalStore(subscribe, read, read);
}
