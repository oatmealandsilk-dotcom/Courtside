import { useApp } from '@/store/AppContext';

/**
 * The new comments feel (Oct 25, owner: "It should feel way better
 * commenting"): on an iPhone the keyboard, the box and the sheet move as one;
 * a tap on the comments puts the keyboard away; posting puts it away; an
 * always-there emoji row; a heart that pops; a calm send/photo swap; a
 * smoother open.
 *
 * Admins (@oatmealandsilk, @mrdinosaur62) had it first. Everyone has it since
 * Dec 14, 2026 (the owner, asked "In comments, do the keyboard and the box move
 * together smoothly?", with "Your version also has the heart that pops." under it:
 * "Yes, give it to everyone"). False: admins only again, everyone else on the
 * comments as they were, with an over-the-air update and no database change;
 * in the web demo, ?admin=1 makes the demo's player an admin. The same pattern
 * as PAID_BOOKING_RELEASED.
 */
export const COMMENTS_V2_RELEASED = true;

/** Whether this person gets the new comments feel. A comments page reads it once as it opens (see comments). */
export function useCommentsV2(): boolean {
  const { currentUser } = useApp();
  return COMMENTS_V2_RELEASED || !!currentUser?.isAdmin;
}
