import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';
import { useCourtUnderneath, useTheme } from '@/theme/ThemeProvider';

/**
 * The Tennis profile makeover (Dec 16, owner: "The tennis profile page needs a huge makover", then "Should be
 * significantly more intuitive"). Three ways to draw your own Tennis profile, each built so a first-time player gets
 * every part of it in a few seconds: plain labels, the most useful thing first, every tappable thing looking tappable,
 * and an empty part saying what to do.
 *
 *  - 'today' is the page as it is (components/tennis/month/MonthPage), nothing changed.
 *  - 'A' Your game: who you are as a player first (your level said in words, how you play, your record and last
 *    matches), then the rest open on the page instead of behind rows.
 *  - 'B' Your play: what you did lately first (this week in a sentence and a bar a day, your recent sessions in plain
 *    words), then how you are doing over the months, then the rest.
 *  - 'C' Scoreboard: one bold top with your level, record and hours as big scoreboard numbers over faint court lines,
 *    then your next tournament and last match, then the rest.
 *
 * Only your own page changes; someone else's Tennis profile stays as it is. The demo website (no Supabase) picks one
 * with ?tplook=today|A|B|C for comparison pictures. To ship a pick: set TENNIS_PROFILE_LOOK. Undo: back to 'today'.
 *
 * Dec 16, owner, of the pictures: "Your play is best. Add a little bit of the gradient though for the card. Also on here
 * [the Profile tab's Tennis profile] this needs a tiny bit of gradient too. But it does not need to be a card it can
 * just be like edge to edge of the screen". So 'B', its This week card on a soft wash, and the Profile tab's Tennis
 * profile section on a band of the same wash from edge to edge (components/tennis/makeover/SoftWash).
 * TENNIS_PROFILE_FOR says who gets it: 'admins' to try it, then 'everyone'. The demo website (no Supabase) shows it to
 * everyone. Undo: TENNIS_PROFILE_LOOK back to 'today' (the wash on the Profile tab goes with it), then an update.
 *
 * Dec 16, owner, of B: "Make the gradient again from edge to edge and make it like before". This week is no card now:
 * it sits on the same edge-to-edge band as the Profile tab's section (one band, SoftWash's WashBand, for both).
 */
export type TennisProfileLook = 'today' | 'A' | 'B' | 'C';
export const TENNIS_PROFILE_LOOK: TennisProfileLook = 'B';
export const TENNIS_PROFILE_FOR: 'admins' | 'everyone' = 'admins';

const ASK_KEY = 'courtside-tplook';
const WORDS: Record<string, TennisProfileLook> = { today: 'today', a: 'A', b: 'B', c: 'C' };

/** The demo website's own pick (?tplook=…, kept for the visit), or null. Never read with Supabase set. */
function demoAsk(): TennisProfileLook | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const asked = new URLSearchParams(window.location.search).get('tplook')?.toLowerCase();
    if (asked && WORDS[asked]) window.sessionStorage.setItem(ASK_KEY, asked);
    const kept = window.sessionStorage.getItem(ASK_KEY);
    return kept && WORDS[kept] ? WORDS[kept] : null;
  } catch {
    return null;
  }
}

const DEMO_ASK = demoAsk();

/** The look for an account: everyone's once TENNIS_PROFILE_FOR is 'everyone', admins' until then; the demo's for all. */
export function tennisLookFor(isAdmin: boolean): TennisProfileLook {
  if (DEMO_ASK) return DEMO_ASK;
  if (!isSupabaseConfigured || (TENNIS_PROFILE_FOR as string) === 'everyone' || isAdmin) return TENNIS_PROFILE_LOOK;
  return 'today';
}

/** Which Tennis profile look your own page gets. */
export function useTennisProfileLook(): TennisProfileLook {
  const { currentUser } = useApp();
  return tennisLookFor(!!currentUser?.isAdmin);
}

/** Whether the Profile tab's Tennis profile section sits on its edge-to-edge wash (with look 'B'). */
export function useTennisProfileWash(): boolean {
  return useTennisProfileLook() === 'B';
}

/**
 * Clean's Tennis profile in the old card's green (Dec 18, owner, of the soft green glow on Clean: "also change these
 * graidents cards back to how they were long time ago", "Ok like the other cards are fine it's just the clean themes on
 * that looks bad", then "Like color I mean" and "I like the edge to wdge").
 *  - 'old': on Clean, light and dark (Night over Clean with Match phone, or for anyone signed out), the Profile tab's
 *    Tennis profile takes the colours the card had before Oct 24: Clean's club green with its fade (a lighter green
 *    low on the left, a white light high on the right) and white words. Where it is the edge-to-edge section (look 'B',
 *    admins today) the soft glow becomes that green from edge to edge, the layout as it is; where it is a card
 *    (everyone else) the card is the old green card. Every other court, other players' pages and the Tennis profile
 *    page are unchanged.
 *  - 'today': the soft glow and the light card, as before.
 * Undo: 'today', then an update.
 */
export const CLEAN_TENNIS_CARD: 'old' | 'today' = 'old';

/** Whether the Profile tab's Tennis profile wears Clean's old green now (CLEAN_TENNIS_CARD, on Clean light or dark). */
export function useCleanTennisGreen(): boolean {
  const { theme } = useTheme();
  const under = useCourtUnderneath();
  return CLEAN_TENNIS_CARD === 'old' && (theme === 'clean' || (theme === 'night' && under === 'clean'));
}

/** The demo website only: ?tpempty=1 draws the page for a player who has just joined, to see every empty part. */
export const DEMO_EMPTY = (() => {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try { return new URLSearchParams(window.location.search).get('tpempty') === '1'; } catch { return false; }
})();

/** A player with nothing in yet, for DEMO_EMPTY: no level, no record, no goals, nothing logged. */
export function emptied<T extends { id: string; stats: object; profile: object; achievementIds: string[] }>(user: T): T {
  return {
    ...user,
    id: `${user.id}-new`,
    achievementIds: [],
    stats: { sessionsLogged: 0, matchesPlayed: 0, matchesWon: 0, hoursOnCourt: 0, currentStreakDays: 0, longestStreakDays: 0 },
    profile: { ...user.profile, rating: 0, playStyle: undefined, handedness: undefined, backhand: undefined, preferredSurface: undefined, fitnessLevel: undefined, startedYear: undefined, yearsPlaying: undefined, goals: [], tournaments: [], gear: undefined },
  };
}
