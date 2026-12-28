import { Platform } from 'react-native';

import type { FeedGroup, PracticeGroup, PracticeGroupRow } from '@/data/types';
import { isSupabaseConfigured } from '@/lib/supabase';

/*
 * Practice groups (Dec 25, owner: "Maybe everyone has to be in a practice group to use the app. And if not then the app
 * locks … existing people right now should join a group of more than one person and then in the groups they have group
 * streaks"). A practice group is one of your ordinary groups. Everyone in it says how many days they will play this
 * week, Monday to Sunday; everyone does, and the streak goes up a week; anyone misses, and it starts again at 0. The
 * rules are the server's (migration 268). It takes the place of the crew experiment of Dec 23.
 *
 * - "how many days" is each person's own number, and a day counts once however many sessions are on it.
 * - The number can go up any time. After Monday a lower one starts the next Monday.
 */

export const DAYS_MIN = 1;
export const DAYS_MAX = 7;
export const clampDays = (n: number) => Math.max(DAYS_MIN, Math.min(DAYS_MAX, Math.round(n) || 3));

/* ------------------------------ The lock ------------------------------ */

/**
 * From when anyone in no group of two or more waits on app/need-group, people already here included. Null: never, and
 * no notice. The owner's choice (Dec 25): "Give them a week first". So set it, in the change that publishes this, to a
 * week after that day: the notice (needGroupSoon) shows for the NOTICE_DAYS before it.
 */
export const NEED_GROUP_FROM: string | null = null;

/** How long people are told before the lock. */
const NOTICE_DAYS = 7;
const DAY_MS = 86_400_000;

/** How many people a group needs, you included. */
export const GROUP_MIN = 2;

const OPENED = Date.now();

/** ?needgroup=1 in the demo: the lock on for that visit, with the demo's own groups not counted; ?needgroup=soon: the week's notice before it. */
function forced(): 'on' | 'soon' | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const said = new URLSearchParams(window.location.search).get('needgroup');
    if (said === '1' || said === 'soon') sessionStorage.setItem('courtside-needgroup', said);
    const kept = sessionStorage.getItem('courtside-needgroup');
    return kept === '1' ? 'on' : kept === 'soon' ? 'soon' : null;
  } catch { return null; }
}
/** Read once as the app's code loads, while the address still has it. */
export const NEED_GROUP_FORCED = forced();

/**
 * Whether the lock is on here, now. Only ever on the website: Apple's rule 5.1.1(v) says inviting friends is not core
 * app functionality, so a lock in the iPhone app risks it being refused (the same as features/three).
 */
export function needGroupOn(now: number = Date.now()): boolean {
  if (Platform.OS !== 'web') return false;
  return NEED_GROUP_FORCED === 'on' || (NEED_GROUP_FROM !== null && now >= Date.parse(NEED_GROUP_FROM));
}

/** The day the lock starts, during the week people are told about it; null before that week, and once it is on. */
export function needGroupSoon(now: number = Date.now()): Date | null {
  if (Platform.OS !== 'web') return null;
  const from = NEED_GROUP_FORCED === 'soon' ? OPENED + NOTICE_DAYS * DAY_MS : NEED_GROUP_FROM === null ? NaN : Date.parse(NEED_GROUP_FROM);
  return now < from && now >= from - NOTICE_DAYS * DAY_MS ? new Date(from) : null;
}

/** The groups that can count for the lock (in the demo's ?needgroup=1, only ones joined or made in this visit). */
export const countable = (groups: FeedGroup[]) => (NEED_GROUP_FORCED ? groups.filter((g) => Date.parse(g.createdAt) >= OPENED || !DEMO_OWN.has(g.id)) : groups);
const DEMO_OWN = new Set(['g-wakefield', 'g-jv']);

const OPEN_PAGES = new Set([
  '/need-group', '/groups', '/find-groups', '/group-form', '/group-invite', '/notifications', '/invite', '/people', '/search',
  '/sign-in', '/birthday', '/agree', '/onboarding', '/photo', '/look', '/auto-log', '/first-move', '/three',
  '/settings', '/account', '/accounts', '/privacy-center', '/blocked', '/help', '/about', '/guidelines', '/privacy', '/terms', '/theme',
  // Coaching someone has paid for is never held back.
  '/coach-bookings', '/coach-inbox', '/coach-studio', '/coach-questions', '/booking-done', '/payments',
]);

/** The pages open while someone has no group (not the Feed, whose address '/' is the splash's too): finding, joining or starting one, their chats, their account, paid coaching. */
export function openWithoutGroup(pathname: string): boolean {
  return OPEN_PAGES.has(pathname) || ['/g/', '/user/', '/messages', '/coach-request/', '/coach-question/'].some((p) => pathname.startsWith(p));
}

/* ------------------------------ The week, in words ------------------------------ */

/** Whether someone has played the days they said. */
export const didDays = (r: PracticeGroupRow) => r.goal !== null && r.done >= r.goal;

/** "3 days", "1 day". */
export const daysWords = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** The promise as it is made: "I’ll play 4 days this week", "I’ll play every day from Monday". */
export const promiseWords = (days: number, fromMonday: boolean) => (days === DAYS_MAX
  ? `I’ll play every day ${fromMonday ? 'from Monday' : 'this week'}`
  : `I’ll play ${daysWords(days)} ${fromMonday ? 'a week from Monday' : 'this week'}`);

/** The line under the streak: who the week is waiting on. */
export function weekLine(week: PracticeGroup, name: (id: string) => string, me: string | null): string {
  const counting = week.rows.filter((r) => r.counts);
  if (counting.length < GROUP_MIN) {
    const picked = week.rows.filter((r) => r.goal !== null).length;
    return picked >= GROUP_MIN ? 'Your first week starts Monday' : 'Starts once two of you pick your days';
  }
  const left = counting.filter((r) => !didDays(r));
  if (!left.length) return 'Everyone played their days this week';
  if (left.length === 1) {
    const [r] = left;
    const more = daysWords((r.goal ?? 0) - r.done);
    return r.id === me ? `Just you left: ${more} to go` : `Waiting on ${name(r.id)}: ${more} to go`;
  }
  return `${left.length} of ${counting.length} still have days to play`;
}
