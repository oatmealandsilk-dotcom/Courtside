import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * Where you add a photo to a session's post (owner, Dec 15: "The posting screen where you click to enter a photo could
 * also be better"): the top of a session's New post page, opened by Finish or Log it, before a photo or clip is on it.
 * Three new looks, drawn by features/compose/SessionPhotoTop, each waiting on his pick:
 *
 *  - 'today': exactly as it is. Posting in steps (postFlow): the post as it will show, then a small grey "Add photos"
 *    box under its buttons. The one-page composer: the session's boxed card with Photo and Clip tiles beside it.
 *  - 'A' Photo first: the photo's own place, as big as the photo will be and where it will be in the post, with a quiet
 *    camera mark, "Add a photo" and a small "or a clip". The photo then lands in that same place.
 *  - 'B' The session is the cover: until there is a photo, that place shows the session drawn as the live clock is (the
 *    court's colours, court lines, the time big) with an "Add photo" pill on it; the numbers above sit on one line, as
 *    on a post with a photo.
 *  - 'C' Quiet rows: no tiles or boxes. The post as it will show (the one-page composer: its numbers in the post's own
 *    type), then "Add photos" and "Add a clip" as rows like Who was there and Add location; with a photo, "Add more photos".
 *
 * Once a photo or clip is on, every look shows the post as it will show, as today. The title, the description, the
 * score, the choices, the buttons and the foot of the page are the same in every look; Apple's own photo picker stays.
 *
 * SESSION_PHOTO_FOR says who gets the look once it is not 'today': 'admins' to try it, then 'everyone'. The demo website
 * (no Supabase) shows it to everyone once it is on, and there ?sessionphoto=A, B, C or today shows that look whatever
 * the switch says (kept for the visit), for comparison pictures. Undo: SESSION_PHOTO_LOOK = 'today', then an update.
 */
export type SessionPhotoLook = 'today' | 'A' | 'B' | 'C';
export const SESSION_PHOTO_LOOK: SessionPhotoLook = 'A';
// Everyone since Dec 18 (owner: adding a photo to a logged session must be "super easy"; the lead: make it the obvious
// first thing on the post step). Undo: 'admins'.
export const SESSION_PHOTO_FOR: 'admins' | 'everyone' = 'everyone';

const LOOKS: readonly SessionPhotoLook[] = ['today', 'A', 'B', 'C'];
const ASK_KEY = 'courtside-sessionphoto';

/** The demo website's own pick (?sessionphoto=…, kept for the visit), or null when not asked. Never read with Supabase set. */
function demoAsk(): SessionPhotoLook | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const asked = new URLSearchParams(window.location?.search ?? '').get('sessionphoto');
    const pick = asked ? LOOKS.find((l) => l.toLowerCase() === asked.toLowerCase()) : undefined;
    if (pick) window.sessionStorage.setItem(ASK_KEY, pick);
    const kept = window.sessionStorage.getItem(ASK_KEY);
    return kept && (LOOKS as readonly string[]).includes(kept) ? kept as SessionPhotoLook : null;
  } catch {
    return null;
  }
}

const DEMO_ASK = demoAsk();

/** The look this account gets at the top of a session's New post page. */
export function useSessionPhotoLook(): SessionPhotoLook {
  const { currentUser } = useApp();
  if (DEMO_ASK) return DEMO_ASK;
  const look = SESSION_PHOTO_LOOK as SessionPhotoLook;
  if (look === 'today') return 'today';
  if (!isSupabaseConfigured) return look;
  return (SESSION_PHOTO_FOR as string) === 'everyone' || !!currentUser?.isAdmin ? look : 'today';
}
