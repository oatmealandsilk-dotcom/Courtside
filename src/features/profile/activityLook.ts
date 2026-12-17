import { Platform } from 'react-native';
import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * How your Profile's Activity section lays out your sessions (Dec 17, owner, of his own Activity scrolled down, photo
 * tiles mixed with plain grey "PRACTICE 2h 57m" tiles: "I don't like this layout for activity"). Pictures first: nothing
 * changes until he picks one.
 *
 *  - 'today'  today's grid, exactly: three across, a photo where there is one, the grey session tile where there is not.
 *  - 'list'   one row per session on a hairline: the photo small at its start (a quiet tile with the sport's mark when
 *             there is none), its title, then the day and its numbers.
 *  - 'split'  the photos and clips as today's grid, then every session without one as a short line under them.
 *  - 'weeks'  a training log: each week's time on court and how many sessions, then that week's sessions, a line each,
 *             a small photo at the end of a line that has one.
 *  - 'pairs'  two across, bigger: each session's photo (or, with none, how long it was, big, on a dim green), its title
 *             and day under it. (The Feed's Activities cards one under another were tried first, Dec 17: one session
 *             filled the screen, too long a scroll for a profile's log; dropped.)
 *  - 'courts' today's grid, with a session that has no photo drawn as a court seen from above in the court's own colour,
 *             what it was and how long on it, instead of the grey tile.
 */
export type ProfileActivityLook = 'today' | 'list' | 'split' | 'weeks' | 'pairs' | 'courts';
export const PROFILE_ACTIVITY_LOOK: ProfileActivityLook = 'today';

const LOOKS: readonly ProfileActivityLook[] = ['today', 'list', 'split', 'weeks', 'pairs', 'courts'];

/** The demo website only (no Supabase): ?activitylook=list … shows another look from one build, for the pictures. */
const asked = (key: string): string | null => {
  if (Platform.OS !== 'web' || isSupabaseConfigured || typeof window === 'undefined') return null;
  return new URLSearchParams(window.location?.search ?? '').get(key);
};

export const PROFILE_ACTIVITY_LOOK_NOW: ProfileActivityLook = (() => {
  const a = asked('activitylook') as ProfileActivityLook | null;
  return a && LOOKS.includes(a) ? a : PROFILE_ACTIVITY_LOOK;
})();

/** The demo website only: ?activitysample=1 gives the demo's own profile a run of sessions to picture each look with. */
export const ACTIVITY_SAMPLE_ON = asked('activitysample') === '1';
