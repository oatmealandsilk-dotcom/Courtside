import type { Reach } from '@/features/motion/moveIn';
import { useApp } from '@/store/AppContext';

/**
 * Posting as steps, like Instagram and Strava (owner, Dec 14: "Still don't feel like the typing is the best. I'm more
 * saying the whole experience. Like stravas and instagrams feel good").
 *
 *  - 'page': as it was: a session's New post page holds the picture, the words and every choice on one page.
 *  - 'steps': one thing per screen. Step 1 is only your photos, full screen (pick, crop, tap one to make it the
 *    cover, Next). Step 2 is one calm screen to finish: the photos small along the top (tap them to go back to step 1,
 *    everything kept), the title and caption written straight in, a short list of choices under them, and one big
 *    green Post along the foot (Done in the top corner while typing). A session with no photo yet opens on step 2,
 *    with an "Add photos" tile where the photos go. The steps slide like iPhone pages.
 *
 * POST_FLOW_FOR says who gets 'steps': 'admins' to try it, then 'everyone'. Undo: set POST_FLOW to 'page' (or
 * POST_FLOW_FOR to 'off') and ship an update.
 */
export const POST_FLOW: 'page' | 'steps' = 'steps';
export const POST_FLOW_FOR: Reach = 'admins';

/** Whether this account posts in steps. */
export function usePostSteps(): boolean {
  const { currentUser } = useApp();
  if ((POST_FLOW as string) !== 'steps') return false;
  const reach = POST_FLOW_FOR as Reach;
  return reach === 'everyone' || (reach === 'admins' && !!currentUser?.isAdmin);
}
