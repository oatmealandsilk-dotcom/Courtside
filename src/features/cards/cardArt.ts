import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * Which picture the profile cards wear (Dec 15, owner: "Cards should have a slight remake in design give me some
 * options, mainly the picture is the issue the format isn't bad").
 *
 * The format stays exactly as it is (CollectibleCard: "Tennis profile", the rating and NTRP, how they play, the
 * record / hours / days row, every size and place). Only the art under the words changes, and each direction lives
 * in a file of its own, so they can be drawn side by side without two people touching the same file:
 *   'today'  the art as drawn on Oct 6 (art/today.tsx)
 *   'A'..'D' the four directions (art/A.tsx .. art/D.tsx), each starting as a copy of today's
 *
 * The cards are still held until after launch (nothing shows them to players yet); this only says which art they
 * wear wherever they are drawn. For pictures, the demo website (no Supabase) also takes ?cardart=A (B, C, D, today),
 * kept for the rest of that visit. Phones and the live website always get CARD_ART.
 */
export type CardArt = 'today' | 'A' | 'B' | 'C' | 'D';

export const CARD_ART_LIST: readonly CardArt[] = ['today', 'A', 'B', 'C', 'D'];

export const CARD_ART: CardArt = 'today';

const KEY = 'courtside-cardart';

/**
 * A demo website's address word (?name=value): the address now, or the one the website was first opened at (the
 * app may have moved to its sign-in page, dropping the address's words, before this is asked). Never with Supabase.
 */
export function demoAsked(name: string): string | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const now = new URLSearchParams(window.location.search).get(name);
    if (now !== null) return now;
    const first = (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.name;
    return first ? new URL(first).searchParams.get(name) : null;
  } catch {
    return null;
  }
}

const asArt = (v: string | null): CardArt | null => (v === null ? null : CARD_ART_LIST.find((a) => a.toLowerCase() === v.trim().toLowerCase()) ?? null);

let decided: CardArt | null = null;

/** The art the cards wear: CARD_ART, or on the demo website the one its address asked for this visit. */
export function cardArt(): CardArt {
  if (decided) return decided;
  decided = CARD_ART;
  const asked = asArt(demoAsked('cardart'));
  if (Platform.OS === 'web' && typeof window !== 'undefined' && !isSupabaseConfigured) {
    try {
      if (asked) {
        window.sessionStorage.setItem(KEY, asked);
        decided = asked;
      } else {
        decided = asArt(window.sessionStorage.getItem(KEY)) ?? CARD_ART;
      }
    } catch {
      if (asked) decided = asked;
    }
  }
  return decided;
}
