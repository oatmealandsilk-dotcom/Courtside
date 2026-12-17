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
 * - 'E' Court and time first: the court as its own map (with no court yet, the nearest courts as small maps), then the
 *   week and a grid of hours for that day, where a face marks a hit already up at that court, so you can say "I'm in"
 *   instead of posting a twin; the game, level, players, who sees it and the note compact under it
 *   (src/components/hits/HitFormE.tsx).
 *
 * - '1' Ready to go (Dec 17): the sheet opens already filled in (your court or the nearest, the next evening, your game),
 *   one line each for When, Where, Game, Who can join and a note; a tap opens that line in place like a drop-down (the
 *   others shrink to one line and stay), picking folds it back. When opens a day and time wheel
 *   (src/components/hits/WhenWheel.tsx), the pieces are src/components/hits/HitForm1.tsx.
 *
 * Same fields, rules and post as today: only the layout changes.
 *
 * Dec 16, owner, of A and B: "b is a bit better, still need this to be alot better". Three more directions were drawn
 * (C, D, E); E won and shipped to admin phones first (HIT_FORM_FOR). Dec 17, owner, of ten more: "1 is best show all
 * screens in 1 like the drop downs", then of its time grid: "For the find a hit I like the apple dropdown more where
 * you scroll on their thing for time etc ... Or something more like that in our way. The other stuff are good".
 * '1' replaces E for admins. Dec 17, owner: "Every gets new schedule a hit" -> HIT_FORM_FOR 'everyone'.
 * Undo: HIT_FORM_FOR back to 'admins' (or HIT_FORM_LOOK to 'today'), then an update.
 */
export type HitFormLook = 'today' | 'A' | 'B' | 'E' | '1';

/** Which look ships: 1, ready to go ('today' is the page as it was). */
export const HIT_FORM_LOOK = '1' as HitFormLook;

/** Who gets HIT_FORM_LOOK: admin accounts first (the owner's phone), or everyone. */
export const HIT_FORM_FOR = 'everyone' as 'admins' | 'everyone';

/**
 * The demo website (no Supabase) can show any look for pictures: ?hitform=A|B|E|1|today in its address (kept for that
 * visit), or a demo build with EXPO_PUBLIC_HIT_FORM; asked for none, it shows HIT_FORM_LOOK to everyone (it has no
 * admin account), so the auto-tester walks the look that ships. The live website and the apps always follow the two
 * switches.
 */
const KEY = 'courtside-hitform';
const asLook = (v: unknown): HitFormLook | null => (v === 'today' || v === 'A' || v === 'B' || v === 'E' || v === '1' ? v : null);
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
  return !isSupabaseConfigured || HIT_FORM_FOR === 'everyone' || currentUser?.isAdmin ? HIT_FORM_LOOK : 'today';
}
