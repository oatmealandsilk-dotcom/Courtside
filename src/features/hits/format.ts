import type { HitRequest } from '@/data/types';
import { dayMoment, isAnytime } from '@/features/hits/anytime';
import { SHORT_DATE, SHORT_WEEKDAY, clockShort, inWords } from '@/lib/format';

const DAY = 86_400_000;

/**
 * Calendar days from `now`'s day to `d`'s: 0 today, 1 tomorrow, -1 yesterday. Counted midnight to midnight, so a day of
 * 23 or 25 hours (the clocks going forward or back) never moves a hit to the wrong day ("Tomorrow" for tonight's 11:30pm).
 */
export function daysAhead(d: Date, now: Date): number {
  const from = new Date(now); from.setHours(0, 0, 0, 0);
  const to = new Date(d); to.setHours(0, 0, 0, 0);
  return Math.round((to.getTime() - from.getTime()) / DAY);
}

/** "6:30pm", or "Anytime": a hit's time alone, on a card under its day's heading. */
export const hitTime = (startsAt: string): string => (isAnytime(startsAt) ? 'Anytime' : clockShort(dayMoment(startsAt)));

/** A hit's time in two parts, the second small beside the first on its card: "6:30" and "pm"; "Anytime" is one word, whole, with no second part. */
export function hitTimeParts(startsAt: string): [time: string, half?: string] {
  if (isAnytime(startsAt)) return ['Anytime'];
  const time = hitTime(startsAt);
  return [time.slice(0, -2), time.slice(-2)];
}

/** "Today", "Tomorrow", "Sat" or "Jan 9": a hit's day alone, over its time on a card with no day heading above it. */
export function hitDay(startsAt: string, now = new Date()): string {
  const d = dayMoment(startsAt);
  const days = daysAhead(d, now);
  return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : inWords(d, days > 1 && days < 7 ? SHORT_WEEKDAY : SHORT_DATE);
}

/** What a card calls a hit: its name; with none, "Your hit" or the game and whose it is ("Singles with Rosa", "Hit with Priya"). */
export function hitCalled(hit: Pick<HitRequest, 'title' | 'format'>, mine: boolean, posterFirst?: string): string {
  if (hit.title) return hit.title;
  if (mine) return 'Your hit';
  const game = hit.format === 'hit' ? 'Hit' : FORMAT_LABEL[hit.format];
  return posterFirst ? `${game} with ${posterFirst}` : FORMAT_LABEL[hit.format];
}

/** "Today 6:30pm", "Tomorrow 9:00am", "Sat 9:00am", or a date further out. With no time set: "Sat anytime". */
export function hitWhen(startsAt: string, now = new Date()): string {
  const d = dayMoment(startsAt);
  const time = isAnytime(startsAt) ? () => 'anytime' : clockShort;
  const days = daysAhead(d, now);
  if (days === 0) return `Today ${time(d)}`;
  if (days === 1) return `Tomorrow ${time(d)}`;
  if (days > 1 && days < 7) return `${inWords(d, SHORT_WEEKDAY)} ${time(d)}`;
  return `${inWords(d, SHORT_DATE)} ${time(d)}`;
}

/** The clock at the end of hitWhen, to say "at" before it in a sentence: replace(CLOCK, ' at $1'). */
export const CLOCK = / (\d{1,2}:\d{2}\S*)$/;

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

/** "Today 6:00pm", "Tomorrow 9:00am", "Sat 9:00am", or "Oct 9 9:00am" further out: for a map flag, a badge, a one-line row. */
export function hitShort(startsAt: string, now = new Date()): string {
  const d = dayMoment(startsAt);
  const shortTime = isAnytime(startsAt) ? () => 'anytime' : clockShort;
  const days = daysAhead(d, now);
  if (days === 0) return `Today ${shortTime(d)}`;
  if (days === 1) return `Tomorrow ${shortTime(d)}`;
  if (days > 1 && days < 7) return `${inWords(d, SHORT_WEEKDAY)} ${shortTime(d)}`;
  return `${inWords(d, SHORT_DATE)} ${shortTime(d)}`;
}
