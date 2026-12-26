import type { Reach } from '@/features/motion/moveIn';
import { useApp } from '@/store/AppContext';

/**
 * The New post page of a session (app/compose's "Log it" page), improved (owner, Dec 14, of the picture
 * new-post-improved.png: "Everything yes"; and of writing on it: "on Instagram like typing your caption is like feels
 * pretty good and Strava is pretty good too").
 *
 *  - 'today': the page as it was: the post's preview, then Title and a description under their own labels, the kind as
 *    chips, "Share health data", and Save privately and Post session pinned along the foot.
 *  - 'improved': the title and "How did it go?" are written straight into the preview, where they will show on the
 *    post (big type, no boxes or labels, Done in the top corner while typing, @ names dropping down under the words); the
 *    photos under the picture, Cover first, a + for more; the kind as Apple's switch; "Heart rate and calories";
 *    Post in the top corner, and Save privately as "Who can see it: Everyone | Only me". A session logged for you keeps
 *    its own foot (Keep private or Done).
 *
 * NEW_POST_PAGE_FOR says who gets 'improved': 'admins' to try it, then 'everyone'. Undo: set NEW_POST_PAGE to 'today'
 * (or NEW_POST_PAGE_FOR to 'off') and ship an update. (NEW_POST_LOOK, in features/posts/newPostLook, is another switch:
 * how a post opens.)
 */
export const NEW_POST_PAGE: 'today' | 'improved' = 'improved';
// Everyone since Dec 19, with posting in steps (postFlow.ts).
export const NEW_POST_PAGE_FOR: Reach = 'everyone';

/** Whether this account gets the improved New post page. */
export function useNewPostPage(): boolean {
  const { currentUser } = useApp();
  if ((NEW_POST_PAGE as string) !== 'improved') return false;
  const reach = NEW_POST_PAGE_FOR as Reach;
  return reach === 'everyone' || (reach === 'admins' && !!currentUser?.isAdmin);
}
