import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * The Tennis profile page, redrawn (Dec 19, owner, of someone else's page: "This screen needs to be significantly
 * better and look better"; of the two directions: "A for tennis profile").
 *
 *  - 'A' (live for everyone) the card, opened: the Profile tab's Tennis profile band, drawn exactly as that card is
 *    (the Sage on Clean, Night's own band, a city court's tint), carried to the top of the page, taller, with the
 *    rating and its mark, how they play and the three numbers on it; Follow, Message and Ask to hit (Log a session
 *    and Edit on yours) under it; then their sessions as a row of pictures, how they play as a spec sheet, the bag,
 *    and the rest. Below the band, the page's own ground: no glow behind This week, the bars or anything else
 *    (owner, Dec 19: "Not that configuration where it looks like a light behind").
 *  - 'today' the undo: the page as it was before (components/tennis/month/TheirPage for someone else's,
 *    makeover/PlayPage or month/MonthPage for yours), untouched.
 *
 * Undo: set TENNIS_PAGE_LOOK to 'today' and an update. The demo website (no Supabase) shows either with
 * ?tpage=a|today, for pictures.
 */
export type TennisPageLook = 'today' | 'A';
export const TENNIS_PAGE_LOOK: TennisPageLook = 'A';

const ASK_KEY = 'courtside-tpage';
const WORDS: Record<string, TennisPageLook> = { today: 'today', a: 'A' };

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
