/**
 * The activity pop-up's look (owner, Dec 14: "I liked the old way this popped
 * up more, not a big fan of the huge share your session").
 *
 *  'first'   as it was until Oct 8: big numbers with their names under them,
 *            heart rate on one line, Strain and calories on the next.
 *  'grid'    as it was from Oct 8 to Oct 15: the labelled grid, three across.
 *  'button'  as it has been since Oct 15: the grid, and the full-width green
 *            "Share your session" over it.
 *
 * In 'first' and 'grid' sharing is a small round button beside the ×, on your
 * own session only: at the top, where it is seen ("right now it's kind of
 * tucked away", Oct 15), and never in the way of the numbers.
 */
export type PopupLook = 'first' | 'grid' | 'button';

export const POPUP_LOOK = 'button' as PopupLook;

/** Share as a small button in the pop-up's header, in place of the wide one. */
export const shareInHeader = (look: PopupLook) => look !== 'button';
