/*
 * Community as one page (communityMapLook's DISCOVER): another page asks Community to bring up its friends' activity
 * before going there ("Posted — tap to see it" on a session without a photo, from Discover's Posts: the page scrolled
 * so the activity starts at its top, as a tap on the "Friends' activity" heading does). Kept until Community takes it,
 * since it may be asked before Community knows where its activity starts.
 */
let asked = false;
const listeners = new Set<() => void>();

export function askActivity() {
  asked = true;
  listeners.forEach((fn) => fn());
}

/** Community listens while it can bring the activity up; an ask made before is heard at once. Taken: it never comes back. */
export function subscribeActivityAsk(fn: () => void): () => void {
  listeners.add(fn);
  if (asked) fn();
  return () => { listeners.delete(fn); };
}

export function takeActivityAsk() { asked = false; }
