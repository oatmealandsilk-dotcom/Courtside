import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';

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
 */
export type TennisProfileLook = 'today' | 'A' | 'B' | 'C';
export const TENNIS_PROFILE_LOOK: TennisProfileLook = 'today';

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

/** Which Tennis profile look your own page gets. */
export function useTennisProfileLook(): TennisProfileLook {
  return DEMO_ASK ?? TENNIS_PROFILE_LOOK;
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
