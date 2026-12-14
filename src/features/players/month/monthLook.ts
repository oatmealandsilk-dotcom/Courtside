import type { Reach } from '@/features/motion/moveIn';
import { useApp } from '@/store/AppContext';

/**
 * The Tennis profile as your month (owner, Dec 14, of the pictures: A, "Your month"): the last four weeks as a
 * calendar, the day you tap under it, then plain rows. The pages behind it: All your days, Goals, Tournaments, and
 * Health's "Injuries and limits".
 *
 *  - MONTH_PAGE: your own page, and the pages behind it;
 *  - MONTH_VISITOR: someone else's Tennis profile in the same calm look. Nobody drew that one and he has not been asked
 *    about it, so it is 'off' until he has seen its picture and said yes: other players' pages stay as they were.
 *
 * Each 'off' | 'admins' | 'everyone'. 'off' is the page as it was before (app/profile-details and
 * components/tennis/PlayerCard, both still there), nothing else changed. Undo: set it to 'off' and ship an update.
 * The page is in components/tennis/month, what it decides in this folder.
 */
export const MONTH_PAGE: Reach = 'everyone';
export const MONTH_VISITOR: Reach = 'everyone';

const reaches = (reach: Reach, isAdmin: boolean) => reach === 'everyone' || (reach === 'admins' && isAdmin);

/** Whether this account gets the new look: its own page, and other players'. */
export function useMonthLook(): { mine: boolean; visitor: boolean } {
  const { currentUser } = useApp();
  const admin = !!currentUser?.isAdmin;
  return { mine: reaches(MONTH_PAGE, admin), visitor: reaches(MONTH_VISITOR, admin) };
}
