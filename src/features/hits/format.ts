import type { HitRequest } from '@/data/types';
import { dayMoment, isAnytime } from '@/features/hits/anytime';
import { CLOCK_TIME, SHORT_DATE, SHORT_WEEKDAY, inWords } from '@/lib/format';

const DAY = 86_400_000;
// From kept formatters (see inWords): every hit card says when, each time its list is drawn.
const clock = (d: Date) => inWords(d, CLOCK_TIME);

/**
 * Calendar days from `now`'s day to `d`'s: 0 today, 1 tomorrow, -1 yesterday. Counted midnight to midnight, so a day of
 * 23 or 25 hours (the clocks going forward or back) never moves a hit to the wrong day ("Tomorrow" for tonight's 11:30pm).
 */
export function daysAhead(d: Date, now: Date): number {
  const from = new Date(now); from.setHours(0, 0, 0, 0);
  const to = new Date(d); to.setHours(0, 0, 0, 0);
  return Math.round((to.getTime() - from.getTime()) / DAY);
}

/** "Today 6:30 PM", "Tomorrow 9:00 AM", "Sat 9:00 AM", or a date further out. With no time set: "Sat anytime". */
export function hitWhen(startsAt: string, now = new Date()): string {
  const d = dayMoment(startsAt);
  const time = isAnytime(startsAt) ? () => 'anytime' : clock;
  const days = daysAhead(d, now);
  if (days === 0) return `Today ${time(d)}`;
  if (days === 1) return `Tomorrow ${time(d)}`;
  if (days > 1 && days < 7) return `${inWords(d, SHORT_WEEKDAY)} ${time(d)}`;
  return `${inWords(d, SHORT_DATE)} ${time(d)}`;
}

export const FORMAT_LABEL: Record<HitRequest['format'], string> = { singles: 'Singles', doubles: 'Doubles', hit: 'Just hitting' };

/**
 * "3.5–4.5", "4.0+", "Up to 4.5" or "Any level". With `scale` (the poster's
 * own: NTRP, UTR or ITF) it says which one: "UTR 9.4–11.4", since a UTR 10 and
 * an NTRP 4.0 are nothing alike and the numbers alone don't say.
 */
export function levelText(h: Pick<HitRequest, 'levelMin' | 'levelMax'>, scale?: string): string {
  if (h.levelMin === undefined && h.levelMax === undefined) return 'Any level';
  const on = scale ? `${scale} ` : '';
  if (h.levelMin !== undefined && h.levelMax !== undefined) return `${on}${h.levelMin.toFixed(1)}–${h.levelMax.toFixed(1)}`;
  return h.levelMin !== undefined ? `${on}${h.levelMin.toFixed(1)}+` : `Up to ${on}${h.levelMax!.toFixed(1)}`;
}

/** "6pm" or "6:30pm": as short as a pin or a badge wants. */
const shortClock = (d: Date) => {
  const h = d.getHours() % 12 || 12;
  const m = d.getMinutes();
  return `${h}${m ? `:${String(m).padStart(2, '0')}` : ''}${d.getHours() < 12 ? 'am' : 'pm'}`;
};

/** "Today 6pm", "Tomorrow 9am", "Sat 9am", or "Oct 9 9am" further out: for a map flag, a badge, a one-line row. */
export function hitShort(startsAt: string, now = new Date()): string {
  const d = dayMoment(startsAt);
  const shortTime = isAnytime(startsAt) ? () => 'anytime' : shortClock;
  const days = daysAhead(d, now);
  if (days === 0) return `Today ${shortTime(d)}`;
  if (days === 1) return `Tomorrow ${shortTime(d)}`;
  if (days > 1 && days < 7) return `${inWords(d, SHORT_WEEKDAY)} ${shortTime(d)}`;
  return `${inWords(d, SHORT_DATE)} ${shortTime(d)}`;
}

/** "6:30 PM", or "Anytime": a hit's time alone. */
export const hitTime = (startsAt: string): string => (isAnytime(startsAt) ? 'Anytime' : clock(dayMoment(startsAt)));
