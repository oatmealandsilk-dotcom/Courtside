/*
 * The browser's twin of oneTap.ts (its notes say why). A click is what presses
 * anything here: the second of two quick ones on a message card landed on the
 * chat's own header and opened that player's profile, and on a row in
 * Notifications it closed the comments the first one had opened. So for a
 * moment no click reaches anything. Scrolling is not held.
 */

/** The second of two quick taps lands within this of the first one's page being asked for. */
const SECOND_TAP_MS = 400;

const keep = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
let letGo: ReturnType<typeof setTimeout> | undefined;

/** A notification's page is being opened, now. */
export function noteOpened() {
  clearTimeout(letGo);
  // Heard on the way down, before anything on the page. (The click being answered right now is past here already.)
  window.addEventListener('click', keep, true);
  letGo = setTimeout(() => window.removeEventListener('click', keep, true), SECOND_TAP_MS);
}

/** Nothing for the app's outermost view to do here. */
export const SECOND_TAP_TOUCHES = {};
