/*
 * Two quick taps on a notification are one tap (features/notifications/goTo).
 * What the first one opened can be under the finger by the time the second
 * lands, and that one would then close a sheet by the dimmed page behind it,
 * or touch a heart, an emoji or somebody's face on it. So for a moment the
 * app's outermost view keeps a new touch to itself (components/AppShell).
 * The browser's twin is oneTap.web.ts.
 */

/** The second of two quick taps lands within this of the first one's page being asked for. */
const SECOND_TAP_MS = 400;

let opened = 0;
let held = SECOND_TAP_MS;

/** A notification's page is being opened, now. */
export function noteOpened(ms = SECOND_TAP_MS) { opened = Date.now(); held = ms; }

/** Something that guards itself against a second tap has come up over the page (a question: ConfirmHost): its answers are heard. */
export function endHold() { opened = 0; }

/** Either way round, so a phone whose clock is put back never goes deaf. */
const isSecondTap = () => Math.abs(Date.now() - opened) < held;

/** For the app's outermost view: asked as a touch lands, before anything under the finger. */
export const SECOND_TAP_TOUCHES = { onStartShouldSetResponderCapture: isSecondTap };
