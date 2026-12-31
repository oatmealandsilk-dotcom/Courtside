import type { FeedGroup, GroupHours, ID, PracticeGroup, PracticeGroupRow, PracticePlanRow, PracticeSession } from '@/data/types';
import { dayOfWeek, weekKey, weekStart } from '@/features/commit/week';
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

/* The number (migration 272): seven weeks in, ahead of the eight before. Yours are in it already; Mira's, Dev's and June's too. */
let hours = { on: true, alerts: true };
export function demoSetGroupHours(set: { on?: boolean; alerts?: boolean }) { hours = { on: set.on ?? hours.on, alerts: set.alerts ?? hours.alerts }; }

const THEIRS = [330, 465, 390, 520, 610, 480, 225];
const YOURS = [150, 180, 120, 240, 250, 165];
const BEFORE = [240, 310, 420, 380, 510, 450, 560, 470];

export function demoGroupHours(me: ID, groups: FeedGroup[], sessions: PracticeSession[]): GroupHours | null {
  const group = groups.find((g) => g.id === mine.groupId);
  if (!group) return null;
  const monday = (back: number) => { const d = weekStart(); d.setDate(d.getDate() - back * 7); return weekKey(d); };
  const base = { groupId: group.id, on: hours.on, alerts: hours.alerts, shown: true, countsFrom: monday(14) };
  // A group made in this visit has its first week only.
  const made = group.id === 'g-wakefield';
  const week = sessions.filter((s) => s.userId === me && s.kind !== 'fitness' && s.day >= weekKey()).reduce((n, s) => n + s.minutes, 0);
  if (!made) return { ...base, shown: hours.on, countsFrom: mine.counts ? weekKey() : monday(-1), people: hours.on ? 1 : 0, start: weekKey(), weeks: [hours.on && mine.counts ? week : 0], before: null, bestWeek: null, mostDays: null };
  const weeks = THEIRS.map((n, i) => n + (hours.on ? (i < YOURS.length ? YOURS[i] : week) : 0));
  const best = weeks.reduce((b, n, i) => (n > weeks[b] ? i : b), 0);
  return { ...base, people: hours.on ? 4 : 3, start: monday(weeks.length - 1), weeks, before: BEFORE, bestWeek: { week: monday(weeks.length - 1 - best), n: weeks[best] }, mostDays: { week: monday(2), n: 13 } };
}

/* Which days (migration 306): Mira's and Dev's are in, June hasn't said, and yours are what you pick in this visit. */
const THEIR_DAYS: Record<ID, number[]> = { 'u-mira': [2, 4, 6], 'u-dev': [3, 6, 7] };
let plan: { groupId: ID; days: number[]; when: 'now' | 'next' } | null = null;

export function demoSetPlan(groupId: ID, days: number[]): 'now' | 'next' {
  // In the middle of a week that counts, this week keeps its number.
  const midweek = dayOfWeek() !== 0 && groupId === mine.groupId && mine.counts;
  if (midweek) mine = { ...mine, next: days.length };
  const when = midweek ? 'next' : demoPickDays(groupId, days.length);
  plan = { groupId, days, when };
  return when;
}

export function demoPlans(me: ID, groupId: ID): PracticePlanRow[] {
  const theirs = groupId === 'g-wakefield' ? Object.entries(THEIR_DAYS).map(([id, days]) => ({ id, now: days, next: days })) : [];
  const ours = plan?.groupId === groupId ? plan : null;
  return ours ? [{ id: me, now: ours.when === 'now' ? ours.days : null, next: ours.days }, ...theirs] : theirs;
}
