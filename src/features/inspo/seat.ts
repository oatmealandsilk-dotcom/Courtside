import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * Round 1 #6 (Dec 15, the "top 8 improvements" board, findplay part, "Open hit: see the empty seat"): an open hit's
 * own page (app/hit-request/[id]) without the boxed card. Who posted it, the time big, the court with a small map,
 * a Game | Level | Surface strip, the note, then Players as seats: the poster's face beside an empty dashed "You?"
 * seat, and one full-width green I'm in with "A chat with Sam opens to sort the details." under it. Drawn by
 * features/inspo/HitSeats. Every rule stays as it was: who can join, teens counted but never named, blocked people
 * left out, Call off / Chat / Can't make it for the poster and for someone in it, Report, Send to a chat.
 *
 * 'off' is exactly today (HitCard + Who's in). SEAT_FOR says who gets it once 'on': 'admins' to try it, then
 * 'everyone'. The demo website (no Supabase) shows it to everyone when on, and there ?r1=seat shows it even when
 * off, for comparison pictures (any other ?r1= value shows today). Undo: SEAT_LOOK = 'off', then an update.
 */
export const SEAT_LOOK: 'off' | 'on' = 'on';
// Dec 30, owner: "Everyone get jt" (it was 'admins' until then).
export const SEAT_FOR: 'admins' | 'everyone' = 'everyone';

const ASK_KEY = 'courtside-r1';

/** The demo website's own pick (?r1=seat, kept for the visit): true for this look, false for another ?r1, null when not asked. Never read with Supabase set. */
function demoAsk(): boolean | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const asked = new URLSearchParams(window.location.search).get('r1');
    if (asked) window.sessionStorage.setItem(ASK_KEY, asked);
    const kept = window.sessionStorage.getItem(ASK_KEY);
    return kept ? kept === 'seat' : null;
  } catch {
    return null;
  }
}

const DEMO_ASK = demoAsk();

/** Whether this account gets the open hit page with its seats. */
export function useSeatLook(): boolean {
  const { currentUser } = useApp();
  if (DEMO_ASK !== null) return DEMO_ASK;
  if ((SEAT_LOOK as string) !== 'on') return false;
  if (!isSupabaseConfigured) return true;
  return (SEAT_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}
