/** The words in the Coaching tab's box, shared with the question page that grows out of it (app/ask-coach). */
export const ASK_HINT = 'Ask a real coach, free';
export const FIRST_HINT = 'What keeps going wrong?';
/** What the box said, from the address it opened the page with. */
export const hintOf = (box: string | undefined) => (box === 'first' ? FIRST_HINT : box === 'ask' ? ASK_HINT : undefined);

/**
 * Where the box was on the screen when it was tapped (the page's `from`: "x,y,w,h"), for the page to grow out of it;
 * null when it was opened any other way, and then it rises from the bottom instead. Read by the page itself and by the
 * app's frame, which takes the phone's bar away at once from under a page that rises over its place.
 */
export function grownFrom(from: string | string[] | undefined): number[] | null {
  const origin = typeof from === 'string' ? from.split(',').map(Number) : null;
  return origin && origin.length === 4 && origin.every((n) => Number.isFinite(n) && n >= 0) && origin[2] > 0 && origin[3] > 0 ? origin : null;
}
