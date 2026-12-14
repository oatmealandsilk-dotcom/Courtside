/**
 * The activity pop-up's look (owner, Dec 14: "I liked the old way this popped
 * up more, not a big fan of the huge share your session").
 *
 *  'first'   as it was until Oct 8: big numbers with their names under them,
 *            heart rate on one line, Strain and calories on the next.
 *  'grid'    as it was from Oct 8 to Oct 15: the labelled grid, three across.
 *  'button'  as it has been since Oct 15: the grid, and the full-width green
 *            "Share your session" over it.
 *  'better'  today's, a bit better (owner, having seen the two old ones:
 *            "Maybe don't replace it with what's before for the activity card
 *            jus make it a bit better"): the same order, time and numbers,
 *            with no wide button, every zone in view at its opening height,
 *            names in normal words rather than tiny capitals, 1,199 with its
 *            comma, and the court's whole name.
 *
 * In all but 'button' sharing is a small round button beside the ×, on your
 * own session only: at the top, where it is seen ("right now it's kind of
 * tucked away", Oct 15), and never in the way of the numbers.
 */
export type PopupLook = 'first' | 'grid' | 'button' | 'better';

export const POPUP_LOOK = 'button' as PopupLook;

/** Share as a small button in the pop-up's header, in place of the wide one. */
export const shareInHeader = (look: PopupLook) => look !== 'button';

/** Today's pop-up, a bit better. */
export const BETTER = POPUP_LOOK === 'better';

/** A label in the look's own words: tiny capitals as today, or normal words. */
export const labelWords = (caps: string, plain: string) => (BETTER ? plain : caps);

/**
 * How much of the screen it opens over, with heart rate zones on it: 64%, as
 * today; on a phone shorter than the 6.3-inch ones, as much as all five zones
 * need (the court's name takes a line of its own on those), never over 72%.
 */
export const betterPeek = (height: number) => (height >= 870 ? 0.64 : Math.max(0.64, Math.min(0.72, 576 / Math.max(1, height))));
