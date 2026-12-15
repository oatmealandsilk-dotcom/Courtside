import { Platform } from 'react-native';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * "Score before the photo" (Dec 15 top 8, Round 1 #1; the feed board's improvement 1, feed-improved-1.png), waiting on
 * the owner's yes. A session post with a photo or clip (Community's friends' activity, Discover's Posts, a person's
 * posts page) leads with who played and how it went, Strava's way, then the picture:
 *  - the face and name, "2 hours ago · Alder Park", and the ••• beside them (no longer at the end of the buttons);
 *  - the title ("Evening match");
 *  - up to three numbers in the card's stacked style (Unfinished 6–4 4–4, On court 1h 24m, Avg heart rate 141 bpm);
 *  - who they played, face and name ("vs Mira Okafor");
 *  - then the picture, the buttons right under it, and the caption.
 * A plain photo post, a session without a picture, and Community's lead card with its picture first (headingTweaks 2D,
 * the owner's pick) stay as they are.
 *
 * SCORE_LOOK 'on' turns it on for SCORE_FOR ('admins' to try it, then 'everyone'); the demo (no Supabase) shows it to
 * everyone once it is on. For pictures, the demo also takes `?r1=score` in the address. Undo: SCORE_LOOK = 'off'.
 */
export const SCORE_LOOK: 'off' | 'on' = 'off';
export const SCORE_FOR: 'admins' | 'everyone' = 'admins';

/** The demo's own address switch (?r1=score), read once as the website opens: never with a real backend. */
const ASKED = !isSupabaseConfigured && Platform.OS === 'web' && typeof window !== 'undefined'
  && new URLSearchParams(window.location?.search ?? '').get('r1') === 'score';

/** Whether this account gets "Score before the photo". */
export function useScoreLook(): boolean {
  const { currentUser } = useApp();
  if (ASKED) return true;
  if ((SCORE_LOOK as string) !== 'on') return false;
  if (!isSupabaseConfigured) return true;
  return (SCORE_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}
