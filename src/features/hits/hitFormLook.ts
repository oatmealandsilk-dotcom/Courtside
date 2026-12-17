import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * The full "Schedule a hit" page (app/hit-request/new.tsx), two new ways (Dec 16, owner: "the scheudl to hit page
 * needs to loook alot better. i dont like how ti looks rn"). Pictures: ~/Desktop/CourtSide-CourtSheet-Dec16/hit-form-options.png.
 *
 * - 'today': the page as it is (When, Time, Where, Game, Level, Players needed, Who sees it, note, each under a heading).
 * - 'A' Three choices: where, when and what game first, on the court card's quick-step chips; level, players, who
 *   sees it and the note folded into one calm "More" row that opens in place. "Schedule · Tomorrow 6pm" at the foot.
 * - 'B' The hit as it will look: the hit drawn the way players will see it in Open hits, live, and under it one row
 *   per choice (Where, When, Game, Level, Players, Who sees it) with its answer on the right; a tap opens that row's
 *   choices in place, one at a time.
 * - 'C' The card is the form (Dec 16, owner after A/B: "b is a bit better, still need this to be alot better"): the hit
 *   drawn as Open hits draws it is the whole page; every part of it (the time, the court, the game, who sees it, a note)
 *   is tapped to change, and that part's choices open under the card. The small choices sit together, Schedule never
 *   goes dead (a tap shows what is missing) and says "Scheduled" before the sheet goes.
 *
 * Same fields, rules and post as today: only the layout changes.
 */
export type HitFormLook = 'today' | 'A' | 'B' | 'C';

/** Which look ships. 'today' until the owner picks one. */
export const HIT_FORM_LOOK = 'today' as HitFormLook;

/** Who gets HIT_FORM_LOOK: admin accounts first (the owner's phone), or everyone. */
export const HIT_FORM_FOR = 'admins' as 'admins' | 'everyone';

/**
 * The demo website (no Supabase) can show any look for pictures: ?hitform=A|B|C|today in its address (kept for that
 * visit), or a demo build with EXPO_PUBLIC_HIT_FORM. The live website and the apps always follow the two switches.
 */
const KEY = 'courtside-hitform';
const asLook = (v: unknown): HitFormLook | null => (v === 'today' || v === 'A' || v === 'B' || v === 'C' ? v : null);
let demoLook: HitFormLook | null | undefined;

function demoAsked(): HitFormLook | null {
  if (demoLook !== undefined) return demoLook;
  demoLook = null;
  if (isSupabaseConfigured) return demoLook;
  demoLook = asLook(process.env.EXPO_PUBLIC_HIT_FORM);
  if (Platform.OS !== 'web' || typeof window === 'undefined') return demoLook;
  try {
    const asked = asLook(new URLSearchParams(window.location.search).get('hitform'));
    if (asked) { window.sessionStorage.setItem(KEY, asked); demoLook = asked; }
    else demoLook = asLook(window.sessionStorage.getItem(KEY)) ?? demoLook;
  } catch {
    // No storage (a private window): the address alone.
  }
  return demoLook;
}

// Read as the app starts, while the address still carries it.
demoAsked();

/** The hit page's look for this person. */
export function useHitFormLook(): HitFormLook {
  const { currentUser } = useApp();
  const asked = demoAsked();
  if (asked) return asked;
  if (HIT_FORM_LOOK === 'today') return 'today';
  return HIT_FORM_FOR === 'everyone' || currentUser?.isAdmin ? HIT_FORM_LOOK : 'today';
}
