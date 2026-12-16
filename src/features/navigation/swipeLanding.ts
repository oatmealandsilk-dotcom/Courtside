/**
 * In a browser, a page turned by a swipe (SwipeSurface.web) has already slid into place when its address changes, so
 * RouteTransition adds no fade of its own on top: only the pages slide (Dec 15 sweep: after every tab swipe the page
 * landed, then the whole screen dipped to 65% and came back). A tap on the bar still fades. Said just before the swipe
 * hands over, and read once by the change of page that follows.
 */
let at = -Infinity;
/** How long after the swipe hands over its page can still arrive (a tab not yet built takes a moment to draw). */
const WITHIN_MS = 1500;

/** The swipe has landed and is handing over to the page it brought in. */
export function noteSwipeLanding() {
  at = performance.now();
}

/** Whether the change of page being drawn now is a swipe's landing. Asked once per change: the answer is used up. */
export function takeSwipeLanding(): boolean {
  const swiped = performance.now() - at < WITHIN_MS;
  at = -Infinity;
  return swiped;
}
