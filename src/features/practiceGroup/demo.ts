import type { FeedGroup, ID, PracticeGroup, PracticeGroupRow, PracticeSession } from '@/data/types';
import { dayOfWeek, weekKey } from '@/features/commit/week';
import { DAYS_MAX, NEED_GROUP_FORCED } from '@/features/practiceGroup/practiceGroup';

/*
 * The demo's practice group (no database): the group you started, three good weeks behind it, and what the server's
 * rules (migration 268) make of your own demo sessions. Mira is done, Dev has a day to go, June hasn't picked yet.
 */

const OTHERS: Record<ID, { goal: number; short: number }> = { 'u-mira': { goal: 3, short: 0 }, 'u-dev': { goal: 3, short: 1 } };

interface Mine { groupId: ID; days: number; next: number | null; counts: boolean; weeks: number; picked: boolean }
// (?needgroup=1: none yet, as for someone the lock has just let in.)
let mine: Mine = { groupId: NEED_GROUP_FORCED ? '' : 'g-wakefield', days: 5, next: null, counts: true, weeks: 3, picked: false };

/** ?kept=1 to 7 in the demo's address: a week you promised that many days and played them all. */
const KEPT = (() => {
  try { return typeof window === 'undefined' || !window.location ? 0 : Math.min(DAYS_MAX, Number(new URLSearchParams(window.location.search).get('kept')) || 0); } catch { return 0; }
})();
if (KEPT > 0) mine = { ...mine, days: KEPT, picked: true };

export function demoPracticeGroup(me: ID, groups: FeedGroup[], sessions: PracticeSession[]): PracticeGroup | null {
  const group = groups.find((g) => g.id === mine.groupId);
  if (!group) return null;
  const week = weekKey();
  const played = KEPT || new Set(sessions.filter((s) => s.userId === me && s.kind !== 'fitness' && s.day >= week).map((s) => s.day)).size;
  const rows: PracticeGroupRow[] = group.members.filter((m) => m.id !== me).map(({ id }) => {
    const o = OTHERS[id];
    // Never more days than the week has had.
    return { id, done: o ? Math.min(dayOfWeek() + 1, o.goal - o.short) : 0, goal: o?.goal ?? null, counts: !!o && mine.counts, picked: !!o, next: null };
  }).sort((a, b) => Number(a.goal === null) - Number(b.goal === null));
  rows.unshift({ id: me, done: played, goal: mine.days, counts: mine.counts, picked: mine.picked, next: mine.next });
  const counting = rows.filter((r) => r.counts);
  const thisWeekMade = counting.length > 1 && counting.every((r) => r.done >= (r.goal ?? 1));
  return { groupId: group.id, week, streak: mine.weeks + (thisWeekMade ? 1 : 0), thisWeekMade, lastWeekOpen: false, rows };
}

export function demoPickDays(groupId: ID, days: number): 'now' | 'next' {
  const monday = dayOfWeek() === 0;
  if (groupId !== mine.groupId) { mine = { groupId, days, next: null, counts: monday, weeks: 0, picked: true }; return monday ? 'now' : 'next'; }
  if (monday || days >= mine.days || !mine.counts) { mine = { ...mine, days, next: null, picked: true }; return mine.counts ? 'now' : 'next'; }
  mine = { ...mine, next: days };
  return 'next';
}
