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
 *
 * Three looks in between (Dec 15, owner: "In between quieter and today"), each a step quieter than the one before:
 *  - 'mid1' Light tint: today's card, its green wash cut to a whisper and no shadow; sentence-case labels; today's
 *    pills a size smaller; Saved in a box with no lift
 *  - 'mid2' Soft card: the card on the page's own colour with a hairline edge (no wash, no shadow), the rating the one
 *    accent; sentence-case labels; the level in a grey pill and the streak as words after a flame; Saved boxed the same
 *  - 'mid3' Plain with colour: quieter's no-card section and rows, but the rating keeps the accent and the streak its
 *    flame; the level in a small grey pill
 * The demo picks one with ?profilequiet=mid1|mid2|mid3.
 */
export type ProfileLook = 'off' | 'mid1' | 'mid2' | 'mid3' | 'on';
export const PROFILE_QUIET: ProfileLook = 'mid2';
export const PROFILE_QUIET_FOR: 'admins' | 'everyone' = 'admins';

const ASK_KEY = 'courtside-profilequiet';

const DEMO_WORDS: Record<string, ProfileLook> = { '0': 'off', '1': 'on', mid1: 'mid1', mid2: 'mid2', mid3: 'mid3' };

/** The demo website's own pick (?profilequiet=0|1|mid1|mid2|mid3, kept for the visit), or null. Never read with Supabase set. */
function demoAsk(): ProfileLook | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const asked = new URLSearchParams(window.location.search).get('profilequiet');
    if (asked && DEMO_WORDS[asked]) window.sessionStorage.setItem(ASK_KEY, asked);
    const kept = window.sessionStorage.getItem(ASK_KEY);
    return kept && DEMO_WORDS[kept] ? DEMO_WORDS[kept] : null;
  } catch {
    return null;
  }
}

const DEMO_ASK = demoAsk();

/** Which Profile look this account gets: 'off' (today), one of the three in between, or 'on' (quieter). */
export function useProfileLook(): ProfileLook {
  const { currentUser } = useApp();
  if (DEMO_ASK !== null) return DEMO_ASK;
  if (PROFILE_QUIET === 'off') return 'off';
  if (!isSupabaseConfigured) return PROFILE_QUIET;
  return (PROFILE_QUIET_FOR as string) === 'everyone' || currentUser?.isAdmin ? PROFILE_QUIET : 'off';
}

/** Whether this account gets the quieter Profile itself ('on'). */
export function useProfileQuiet(): boolean {
  return useProfileLook() === 'on';
}
