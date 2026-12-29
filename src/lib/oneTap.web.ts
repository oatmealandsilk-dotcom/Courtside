/*
 * The browser's twin of oneTap.ts (its notes say why). A click is what presses
 * anything here: the second of two quick ones on a message card landed on the
 * chat's own header and opened that player's profile, and on a row in
 * Notifications it closed the comments the first one had opened. So for a
 * moment no click reaches anything. Scrolling is not held.
 */

/** The second of two quick taps lands within this of the first one's page being asked for. */
const SECOND_TAP_MS = 400;
/** How much later than it was tapped a click may still be heard. */
const LATE_MS = 2000;

// Told by when it was tapped, not by when it is heard: a browser busy building the page hears the tap late. A click the page
// makes itself (opening the photo chooser) is never held.
let until = 0;
const keep = (e: Event) => { if (e.isTrusted && e.timeStamp < until) { e.preventDefault(); e.stopPropagation(); } };
let letGo: ReturnType<typeof setTimeout> | undefined;

/** A notification's page is being opened, now (or another page, with its own button right where this one's was: catchSecondTap). */
export function noteOpened(ms = SECOND_TAP_MS) {
  clearTimeout(letGo);
  until = performance.now() + ms;
  // Heard on the way down, before anything on the page. (The click being answered right now is past here already.)
  window.addEventListener('click', keep, true);
  letGo = setTimeout(() => window.removeEventListener('click', keep, true), ms + LATE_MS);
}

/** Something that guards itself against a second tap has come up over the page (a question: ConfirmHost): its answers are heard. */
export function endHold() { until = 0; }

/** Nothing for the app's outermost view to do here. */
export const SECOND_TAP_TOUCHES = {};
