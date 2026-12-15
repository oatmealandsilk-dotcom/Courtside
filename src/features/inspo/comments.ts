import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * Comments like Instagram (Dec 15 "top 8" pictures, Round 1 #2; the owner has not picked it yet).
 *
 *  - 'off': the comments sheet as it is today.
 *  - 'on': the comments sheet becomes plain rows. A centred "Comments" over a hairline; the post's caption as a
 *    plain row (face, name, "5h · Alder Park", the words) over a thin line; each comment as face, name and time,
 *    the words, a grey Reply and a small heart on the right, with no streak flames, level pills, Follow pill or
 *    grey light round a new comment; the photo button (and send) inside the round comment box. The emoji row stays.
 *
 * COMMENTS_FOR says who gets 'on': 'admins' to try it, then 'everyone'. With no database (the demo) everyone gets
 * it when it is 'on'; and the demo website alone also shows it at ?r1=comments, whatever this says, for pictures.
 * Undo: COMMENTS_LOOK back to 'off' and ship an update. Only the comments sheet reads it: the post page's own
 * comments are unchanged.
 */
export const COMMENTS_LOOK: 'off' | 'on' = 'off';
export const COMMENTS_FOR: 'admins' | 'everyone' = 'admins';

/** The demo website's ?r1=comments, read once as it opens (the address changes as you move around). */
const ASKED_IN_ADDRESS = (() => {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('r1') === 'comments';
  } catch {
    return false;
  }
})();

/** Whether this person gets the Instagram-style comments sheet. The sheet reads it once as it opens. */
export function useCommentsLook(): boolean {
  const { currentUser } = useApp();
  if (ASKED_IN_ADDRESS) return true;
  if ((COMMENTS_LOOK as string) !== 'on') return false;
  if (!isSupabaseConfigured) return true;
  return (COMMENTS_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}
