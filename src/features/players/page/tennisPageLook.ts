import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * The Tennis profile page, redrawn (Dec 19, owner, of someone else's page: "This screen needs to be significantly
 * better and look better"). Two directions, the same real data in both, for yours and someone else's:
 *
 *  - 'today' the page as it is (components/tennis/month/TheirPage for someone else's, makeover/PlayPage or
 *    month/MonthPage for yours), nothing changed.
 *  - 'A' The card, opened: the Profile tab's Tennis profile band (the Sage on Clean, Night's own band, a city
 *    court's tint) carried to the top of the page, taller, with the rating, how they play and the three numbers on it;
 *    Follow, Message and Ask to hit (Log a session and Edit on yours) under it; then their sessions as a row of
 *    pictures, how they play as a spec sheet, the bag, and the rest.
 *  - 'B' On court: the page's own ground, no band; who they are and their numbers in one quiet block, the same
 *    actions, then their latest session as one big picture with the next ones in a grid under it, then the same
 *    spec sheet, bag and rest.
 *
 * Until he picks, 'today' for everyone; the demo website (no Supabase) shows one with ?tpage=a|b for the pictures.
 * To ship a pick: set TENNIS_PAGE_LOOK. Undo: back to 'today' and an update.
 */
export type TennisPageLook = 'today' | 'A' | 'B';
export const TENNIS_PAGE_LOOK: TennisPageLook = 'today';

const ASK_KEY = 'courtside-tpage';
const WORDS: Record<string, TennisPageLook> = { today: 'today', a: 'A', b: 'B' };

/** The demo website's own pick (?tpage=…, kept for the visit), or null. Never read with Supabase set. */
function demoAsk(): TennisPageLook | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const asked = new URLSearchParams(window.location.search).get('tpage')?.toLowerCase();
    if (asked && WORDS[asked]) window.sessionStorage.setItem(ASK_KEY, asked);
    const kept = window.sessionStorage.getItem(ASK_KEY);
    return kept && WORDS[kept] ? WORDS[kept] : null;
  } catch {
    return null;
  }
}

const DEMO_ASK = demoAsk();

/** Which Tennis profile page draws, yours and everyone else's. */
export function useTennisPageLook(): TennisPageLook {
  return DEMO_ASK ?? TENNIS_PAGE_LOOK;
}
