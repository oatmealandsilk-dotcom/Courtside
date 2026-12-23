/*
 * The week a promise is kept in (Dec 22, owner: "make people feel like they want to return to the app … make
 * commitments"): Monday 00:00 to Sunday 23:59, on this phone's own clock, as the app's partner streaks already count
 * weeks (migration 180, Monday to Sunday). Plain arithmetic, no React, so screens, the store and tests share it.
 */

const DAY_MS = 86_400_000;

/** Midnight at the start of this Monday (local time). */
export function weekStart(now: Date = new Date()): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const back = (d.getDay() + 6) % 7; // Monday 0 … Sunday 6
  d.setDate(d.getDate() - back);
  return d;
}

/** The last moment of this Sunday: 23:59:59.999 local. */
export function weekEnd(now: Date = new Date()): Date {
  const s = weekStart(now);
  return new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7, 0, 0, 0, -1);
}

/** 0 for Monday … 6 for Sunday. */
export const dayOfWeek = (now: Date = new Date()) => (now.getDay() + 6) % 7;

/** The week a moment falls in, as its Monday ("2026-12-21"): the key a week's count is kept under. */
export function weekKey(at: Date | number | string = new Date()): string {
  const s = weekStart(new Date(at));
  return `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, '0')}-${String(s.getDate()).padStart(2, '0')}`;
}

/** Whether a moment is in the same Monday-to-Sunday week as now. */
export const inThisWeek = (at: Date | number | string, now: Date = new Date()) => weekKey(at) === weekKey(now);

/** The Monday a week before this one. */
export function previousWeekKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return weekKey(new Date(y, m - 1, d - 7));
}

/** Days left to play in this week, today included: 7 on Monday, 1 on Sunday. */
export const daysLeft = (now: Date = new Date()) => 7 - dayOfWeek(now);

/** "4 days left", "Today's the last day". */
export function daysLeftWords(now: Date = new Date()): string {
  const n = daysLeft(now);
  return n === 1 ? 'Today’s the last day' : `${n} days left`;
}

/** Time left until Sunday 11:59pm, as "2d 14h", "14h 20m" or "38m". */
export function untilSunday(now: Date = new Date()): string {
  const ms = Math.max(0, weekEnd(now).getTime() - now.getTime());
  const d = Math.floor(ms / DAY_MS);
  const h = Math.floor((ms % DAY_MS) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

/** "once a week", "twice a week", "3 times a week". */
export function timesWords(n: number): string {
  if (n <= 1) return 'once a week';
  if (n === 2) return 'twice a week';
  return `${n} times a week`;
}

/** "Once", "Twice", "3 times": the start of a sentence. */
export function timesShort(n: number): string {
  if (n <= 1) return 'Once';
  if (n === 2) return 'Twice';
  return `${n} times`;
}

/** The seven days' letters, Monday first. */
export const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
