import type { FreeTimes } from '@/data/types';

/*
 * "When are you free?" (Dec 30, owner, passing on a player: "an easy way that people can set when they're free to hit either
 * day to day week to week or certain times per week"): mornings, afternoons and evenings by day, for every week or for the
 * next 7 days. Kept by the server (migration 307), read by nobody but the person themselves: when one comes, their own Up to
 * hit ring turns on, and they hear when a hit fits. The hours are the server's too (private.free_part): change both together.
 */

/** Whether this app offers "When are you free?". Not the phone apps yet: only the website does for now. */
export const FREE_TIMES_HERE: boolean = false;

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export const PARTS = [
  { label: 'Morning', hours: '6am to 12pm', from: 6, to: 12 },
  { label: 'Afternoon', hours: '12pm to 5pm', from: 12, to: 17 },
  { label: 'Evening', hours: '5pm to 10pm', from: 17, to: 22 },
] as const;
export const slotOf = (day: number, part: number): number => day * 3 + part;

export const WEEKDAY_EVENINGS = [0, 1, 2, 3, 4].map((d) => slotOf(d, 2));
export const WEEKENDS = [5, 6].flatMap((d) => [0, 1, 2].map((p) => slotOf(d, p)));

const over = (days: number[], part: number) => days.map((d) => slotOf(d, part));
const WEEK = [0, 1, 2, 3, 4];
const ENDS = [5, 6];
/** The big taps on "When do you like to play?": between them they are the whole week, so what one can't say is an exact time. */
export const USUAL = [
  { label: 'Weekday mornings', slots: over(WEEK, 0) },
  { label: 'Weekday afternoons', slots: over(WEEK, 1) },
  { label: 'Weekday evenings', slots: WEEKDAY_EVENINGS },
  { label: 'Weekend mornings', slots: over(ENDS, 0) },
  { label: 'Weekend afternoons', slots: over(ENDS, 1) },
  { label: 'Weekend evenings', slots: over(ENDS, 2) },
] as const;
/** Whether the big taps can say all of it: every week, and each of them all in or all out. */
export const isUsual = (slots: readonly number[]): boolean => USUAL.every((u) => { const n = u.slots.filter((s) => slots.includes(s)).length; return n === 0 || n === u.slots.length; });

/** Monday 0 to Sunday 6, where the phone is. */
export const dayOfWeek = (d: Date): number => (d.getDay() + 6) % 7;

/** What the server sent, made sure of. Null: none saved. */
export function asFreeTimes(raw: unknown): FreeTimes | null {
  const v = raw as { slots?: unknown; everyWeek?: unknown; untilDay?: unknown } | null;
  if (!v || !Array.isArray(v.slots)) return null;
  const slots = [...new Set(v.slots.filter((s): s is number => Number.isInteger(s) && s >= 0 && s <= 20))].sort((a, b) => a - b);
  if (!slots.length) return null;
  return { slots, everyWeek: v.everyWeek !== false, ...(typeof v.untilDay === 'string' ? { untilDay: v.untilDay } : {}) };
}

/** A day as the server writes it, so many from today. */
function dayFrom(now: Date, ahead: number): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The last of the 7 days that start today. */
export const lastDayFromToday = (now = new Date()): string => dayFrom(now, 6);

/**
 * The times still to come: all of them for every week; for "just this week", not the ones that have been. Saving again
 * starts a new 7 days, so Monday's, left ticked on Thursday, would have come back for next Monday.
 */
export function timesAhead(times: FreeTimes, now = new Date()): number[] {
  if (times.everyWeek) return times.slots;
  const today = dayOfWeek(now);
  return times.slots.filter((s) => {
    const ahead = (Math.floor(s / 3) - today + 7) % 7;
    if (ahead === 0 && now.getHours() >= PARTS[s % 3].to) return false;
    return !times.untilDay || dayFrom(now, ahead) <= times.untilDay;
  });
}

/** Till when the free time going on right now lasts (parts side by side are one), or null: the demo's stand-in for the server. */
export function freeTill(times: Pick<FreeTimes, 'slots'>, now = new Date()): string | null {
  const day = dayOfWeek(now);
  let part = PARTS.findIndex((p) => now.getHours() >= p.from && now.getHours() < p.to);
  if (part < 0 || !times.slots.includes(slotOf(day, part))) return null;
  while (part < 2 && times.slots.includes(slotOf(day, part + 1))) part += 1;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), PARTS[part].to).toISOString();
}

/** "Mon, Wed evenings", "Weekends", "6 times a week": what is saved, in a few words. */
export function freeWords(times: FreeTimes): string {
  const slots = timesAhead(times);
  const same = (list: number[]) => list.length === slots.length && list.every((s) => slots.includes(s));
  const tail = times.everyWeek ? '' : ' this week';
  if (same(WEEKDAY_EVENINGS)) return `Weekday evenings${tail}`;
  if (same(WEEKENDS)) return times.everyWeek ? 'Weekends' : 'This weekend';
  const usual = times.everyWeek && isUsual(slots) ? USUAL.filter((u) => slots.includes(u.slots[0])).map((u) => u.label) : [];
  if (usual.length === USUAL.length) return 'Any time';
  if (usual.length === 1) return usual[0];
  if (usual.length === 2) return `${usual[0]} and ${usual[1].toLowerCase()}`;
  if (slots.length <= 3) return slots.map((s) => `${DAYS[Math.floor(s / 3)].slice(0, 3)} ${PARTS[s % 3].label.toLowerCase()}`).join(', ');
  return `${slots.length} times ${times.everyWeek ? 'a week' : 'this week'}`;
}
