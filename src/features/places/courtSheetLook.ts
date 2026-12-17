import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * The map's court card, three ways to make finding a hit there the first thing (Dec 16, owner, circling the card's
 * lower half on Optimist Park: "This area could be improved a lot, finding a hit could be better displayed, want to
 * make it easy to find a hit"). Pictures: ~/Desktop/CourtSide-CourtSheet-Dec16/options.png.
 *
 * - 'today': the card as it is (MapChrome's CourtSheetToday).
 * - 'A' Hits list: the open hits here first, one row each with its own I'm in; none, one line and "Post a hit here",
 *   with the closest open hit nearby under it. The court's facts in one quiet line; Directions, I'm playing here and
 *   Post as one calm row of pills at the foot.
 * - 'B' Next hit: the soonest hit here, big, with a full-width I'm in; the other times here as chips that swap it in.
 *   None: "Post a hit here" full width. The court's facts and the other actions quieter under a dotted break.
 * - 'C' Play | Court: two tabs. Play (open first): hits here, then open hits at other courts near this one, and one
 *   "Post a hit here" at the foot. Court: how it is now, what players say, clips, I'm playing here and Post.
 *
 * Every option follows people on the map (mapPeople): over the map a hit says when, what and how many spots, never
 * whose it is (only "You" for your own); players free nearby are a count, never faces, names or spots.
 */
export type CourtSheetLook = 'today' | 'A' | 'B' | 'C';

/** Which look ships. 'today' until the owner picks one. */
export const COURT_SHEET_LOOK = 'today' as CourtSheetLook;

/** Who gets COURT_SHEET_LOOK: admin accounts first (the owner's phone), or everyone. */
export const COURT_SHEET_FOR = 'admins' as 'admins' | 'everyone';

/**
 * The demo website (no Supabase) can show any look for pictures: ?courtsheet=A|B|C|today in its address (kept for
 * that visit), or a demo build with EXPO_PUBLIC_COURT_SHEET. The live website and the apps always follow the two
 * switches above.
 */
const KEY = 'courtside-courtsheet';
const asLook = (v: unknown): CourtSheetLook | null => (v === 'today' || v === 'A' || v === 'B' || v === 'C' ? v : null);
let demoLook: CourtSheetLook | null | undefined;

function demoAsked(): CourtSheetLook | null {
  if (demoLook !== undefined) return demoLook;
  demoLook = null;
  if (isSupabaseConfigured) return demoLook;
  demoLook = asLook(process.env.EXPO_PUBLIC_COURT_SHEET);
  if (Platform.OS !== 'web' || typeof window === 'undefined') return demoLook;
  try {
    const asked = asLook(new URLSearchParams(window.location.search).get('courtsheet'));
    if (asked) { window.sessionStorage.setItem(KEY, asked); demoLook = asked; }
    else demoLook = asLook(window.sessionStorage.getItem(KEY)) ?? demoLook;
  } catch {
    // No storage (a private window): the address alone.
  }
  return demoLook;
}

// Read as the app starts, while the address still carries it.
demoAsked();

/** The court card's look for this person. */
export function useCourtSheetLook(): CourtSheetLook {
  const { currentUser } = useApp();
  const asked = demoAsked();
  if (asked) return asked;
  if (COURT_SHEET_LOOK === 'today') return 'today';
  return COURT_SHEET_FOR === 'everyone' || currentUser?.isAdmin ? COURT_SHEET_LOOK : 'today';
}
