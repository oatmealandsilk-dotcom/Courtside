import type { GroupHours } from '@/data/types';
import { weekKey } from '@/features/commit/week';
import { SHORT_DATE, inWords } from '@/lib/format';

/*
 * The group number (Dec 27, owner: "Group number is sick but also find a way to include pics and videos like
 * memories"; migration 272): the hours a practice group has played between them, over eight weeks. The server gives
 * whole weeks only, so nothing here can say what one day, or one person, came to.
 */

export const WEEKS = 8;
const DAY_MS = 86_400_000;

/** A "YYYY-MM-DD" as that day's own midnight here. */
export const dayAt = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
export const shortDay = (day: string | Date) => inWords(typeof day === 'string' ? dayAt(day) : day, SHORT_DATE);
/** The last day of the eight weeks. */
export const lastDay = (h: GroupHours) => { const d = dayAt(h.start); d.setDate(d.getDate() + WEEKS * 7 - 1); return d; };

export const sum = (weeks: number[]) => weeks.reduce((a, b) => a + b, 0);
export const split = (minutes: number) => ({ h: Math.floor(minutes / 60), m: Math.round(minutes % 60) });
/** "14h 20m", "45m", "14h". */
export function hoursWords(minutes: number): string {
  const { h, m } = split(minutes);
  return [h ? `${h}h` : '', m || !h ? `${m}m` : ''].filter(Boolean).join(' ');
}
/** The same for a screen reader. */
export function hoursSpoken(minutes: number): string {
  const { h, m } = split(minutes);
  const n = (v: number, w: string) => `${v} ${v === 1 ? w : `${w}s`}`;
  return [h ? n(h, 'hour') : '', m || !h ? n(m, 'minute') : ''].filter(Boolean).join(' ');
}

/** How far through the eight weeks a moment is, 0 to 1 (outside that, it is before or after them). */
export const along = (h: GroupHours, at: number) => (at - dayAt(h.start).getTime()) / (WEEKS * 7 * DAY_MS);

/** Week by week as points, both from 0: [how far along, minutes so far]. This week's is at `now`. */
export function climb(weeks: number[], now = 1): [number, number][] {
  let total = 0;
  const pts: [number, number][] = [[0, 0]];
  weeks.forEach((n, i) => { total += n; pts.push([Math.min((i + 1) / WEEKS, Math.max(now, i / WEEKS + 0.004)), total]); });
  return pts;
}

/** A smooth climb through the points that never dips between them (a monotone cubic). */
export function smooth(pts: [number, number][]): (x: number) => number {
  const n = pts.length;
  const d = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0]));
  const m = pts.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > pts[i + 1][0]) i += 1;
    const w = pts[i + 1][0] - pts[i][0];
    const t = Math.min(1, Math.max(0, (x - pts[i][0]) / w));
    return (1 + 2 * t) * (1 - t) ** 2 * pts[i][1] + t * (1 - t) ** 2 * w * m[i] + t * t * (3 - 2 * t) * pts[i + 1][1] + t * t * (t - 1) * w * m[i + 1];
  };
}

/** What the number stood at when the week a moment falls in was over (or stands at now, for this week). Null outside these eight weeks. */
export function byThen(h: GroupHours, iso: string): { minutes: number; week: number; now: boolean } | null {
  const week = Math.round((dayAt(weekKey(iso)).getTime() - dayAt(h.start).getTime()) / (7 * DAY_MS));
  if (week < 0 || week >= h.weeks.length) return null;
  return { minutes: sum(h.weeks.slice(0, week + 1)), week: week + 1, now: week === h.weeks.length - 1 };
}
