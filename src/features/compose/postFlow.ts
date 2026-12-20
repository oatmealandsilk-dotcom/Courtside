import type { Reach } from '@/features/motion/moveIn';
import { useApp } from '@/store/AppContext';

/**
 * Posting as steps, like Instagram and Strava (owner, Dec 14: "Still don't feel like the typing is the best. I'm more
 * saying the whole experience. Like stravas and instagrams feel good").
 *
 *  - 'page': as it was: a session's New post page holds the picture, the words and every choice on one page.
 *  - 'steps': one thing per screen. Step 1 is only your photos, full screen: one photo in the photo editor (with a
 *    small "Add photos"), several side by side as Instagram's edit screen has them (PhotosStep: swipe through, tap one
 *    to crop it, × to take one out, Make cover, + for more), Next in the top corner. Step 2 is the post exactly as the
 *    feed will draw it (GalleryStepPreview, owner Dec 14 round 2: "make the post so that it looks like the real post
 *    how it would"), its title and caption typed in place, several photos a carousel with the feed's dots and a small
 *    Edit back to step 1 on the photo in view; the choices under it and one big green Post along the foot. A session
 *    with no photo yet opens on step 2, with an "Add photos" tile where the photos go. The steps slide like iPhone pages.
 *
 * POST_FLOW_FOR says who gets 'steps': 'admins' to try it, then 'everyone'. Undo: set POST_FLOW to 'page' (or
 * POST_FLOW_FOR to 'off') and ship an update.
 */
export const POST_FLOW: 'page' | 'steps' = 'steps';
// Everyone since Dec 19 (owner, of step 2 for a WHOOP session: "This is the best UI so far we have for posting so this
// should be shared and consistent").
export const POST_FLOW_FOR: Reach = 'everyone';

/** Whether this account posts in steps. */
export function usePostSteps(): boolean {
  const { currentUser } = useApp();
  if ((POST_FLOW as string) !== 'steps') return false;
  const reach = POST_FLOW_FOR as Reach;
  return reach === 'everyone' || (reach === 'admins' && !!currentUser?.isAdmin);
}
