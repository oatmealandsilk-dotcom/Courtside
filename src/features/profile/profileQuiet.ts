import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * The quieter Profile (Dec 14, owner picked "/impeccable quieter profile"; his words over time: "looks a bit too ai",
 * "Everything under the profile line needs to be /impeccable", "I don't like how the current Tennis profile sits on
 * your profile like the card ... I'm mainly most unpleasant with the color"). Your own Profile and a player's page, the
 * same order, features and words, drawn the way Strava's and Instagram's profiles are: plain words on the page's own
 * colour, the type doing the work.
 *
 *  - the level under the name: plain words ("NTRP 4.5"), no tinted pill
 *  - the Tennis profile: a section of the page between hairlines, not a green-washed card with a shadow; the rating in
 *    the text colour, its numbers in sentence-case labels with no lines between them
 *  - Coach studio / Saved: rows on hairlines on the page, not a lifted box; the icons in the text colour
 *  - the one green left is the section row's short line (and a player's Follow button)
 *
 * 'off' is exactly today. PROFILE_QUIET_FOR says who gets it once 'on': 'admins' to try it, then 'everyone'.
 * The demo website (no Supabase) shows it to everyone; there ?profilequiet=0|1 picks for comparison pictures.
 * Undo: PROFILE_QUIET = 'off', then an update.
 */
export const PROFILE_QUIET: 'off' | 'on' = 'off';
export const PROFILE_QUIET_FOR: 'admins' | 'everyone' = 'admins';

const ASK_KEY = 'courtside-profilequiet';

/** The demo website's own pick (?profilequiet=0|1, kept for the visit), or null. Never read with Supabase set. */
function demoAsk(): boolean | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const asked = new URLSearchParams(window.location.search).get('profilequiet');
    if (asked === '0' || asked === '1') window.sessionStorage.setItem(ASK_KEY, asked);
    const kept = window.sessionStorage.getItem(ASK_KEY);
    return kept === '0' || kept === '1' ? kept === '1' : null;
  } catch {
    return null;
  }
}

const DEMO_ASK = demoAsk();

/** Whether this account gets the quieter Profile. */
export function useProfileQuiet(): boolean {
  const { currentUser } = useApp();
  if (DEMO_ASK !== null) return DEMO_ASK;
  if ((PROFILE_QUIET as string) !== 'on') return false;
  if (!isSupabaseConfigured) return true;
  return (PROFILE_QUIET_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}
