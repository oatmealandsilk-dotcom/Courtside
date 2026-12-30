import type { Lesson, LessonOffer, LessonSetup } from '@/data/types';
import { SHORT_DATE } from '@/lib/format';
import { WEEKDAYS, addDays, dayDate, dayKey, freeTimes, isAhead, isOn, weekdayOf } from './times';

/** A coach's day: what is booked (a cancelled one too, for its row), and the times players can still take. */
export interface StudioDay { key: string; lessons: Lesson[]; booked: number; open: string[]; today: boolean; past: boolean }
/** A coach's week, Monday to Sunday. `money` in cents, null when no lesson that week has a price. */
export interface StudioWeek { key: string; name: string; days: StudioDay[]; booked: number; open: number; money: number | null }

/** Players can book three weeks out, so this week and the three after it; more when the coach has a lesson later than that (Add a lesson reaches 60 days). */
const WEEKS = 4;

/** The length counted as open times: an hour when it is taught, as the booking page opens on. */
export const usualOffer = <T extends LessonOffer>(offers: T[]): T | undefined => offers.find((o) => o.minutes === 60) ?? offers[0];

/** The length a player's page opens on: the usual one, or, when that one is full, one that still has a time. */
export const openOffer = <T extends LessonOffer & { times: string[] }>(offers: T[]): T | undefined => usualOffer(offers.filter((o) => o.times.length)) ?? usualOffer(offers);

const short = (key: string) => dayDate(key).toLocaleDateString('en-US', { ...SHORT_DATE, timeZone: 'UTC' });
/** "This week", "Next week", "Jan 11 to 17", "Jan 25 to Feb 1". */
function weekName(n: number, from: string, to: string): string {
  if (n < 2) return n ? 'Next week' : 'This week';
  return `${short(from)} to ${from.slice(0, 7) === to.slice(0, 7) ? dayDate(to).getUTCDate() : short(to)}`;
}

/** The coach's own weeks from this one on, by the clock at their court. `listed`: whether players can book at all. */
export function studioWeeks(setup: LessonSetup, lessons: Lesson[], listed: boolean, now = Date.now()): StudioWeek[] {
  const { tz } = setup;
  const today = dayKey(new Date(now), tz);
  const monday = addDays(today, 1 - weekdayOf(today));
  const offer = usualOffer(setup.offers);
  const free = listed && setup.open && offer ? freeTimes(setup, lessons, offer.minutes, now) : [];
  const last = lessons.filter((l) => isOn(l) && isAhead(l, now)).map((l) => dayKey(l.startsAt, l.tz)).sort().pop();
  const weeks = last ? Math.max(WEEKS, Math.floor((dayDate(last).getTime() - dayDate(monday).getTime()) / (7 * 86_400_000)) + 1) : WEEKS;
  return Array.from({ length: weeks }, (_, n) => {
    const days = Array.from({ length: 7 }, (_, i): StudioDay => {
      const key = addDays(monday, n * 7 + i);
      const on = lessons.filter((l) => dayKey(l.startsAt, l.tz) === key).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
      return { key, lessons: on, booked: on.filter(isOn).length, open: free.filter((t) => dayKey(t, tz) === key), today: key === today, past: key < today };
    });
    const priced = days.flatMap((d) => d.lessons).filter((l) => isOn(l) && l.price !== null);
    return {
      key: days[0].key, name: weekName(n, days[0].key, days[6].key), days,
      booked: days.reduce((sum, d) => sum + d.booked, 0), open: days.reduce((sum, d) => sum + d.open.length, 0),
      money: priced.length ? priced.reduce((sum, l) => sum + l.price!, 0) : null,
    };
  });
}

/** The week the studio opens on: this one, or, with nothing left in it, the next that has something. */
export function openingWeek(weeks: StudioWeek[]): number {
  const left = (w: StudioWeek) => w.open > 0 || w.days.some((d) => d.lessons.some((l) => isOn(l) && isAhead(l)));
  const at = weeks.findIndex(left);
  return at < 0 ? 0 : at;
}

/** The day a week opens on: today, or its first with a lesson or an open time. */
export function openingDay(week: StudioWeek): string {
  return (week.days.find((d) => d.today) ?? week.days.find((d) => !d.past && (d.booked || d.open.length)) ?? week.days[0]).key;
}

export const dayLetter = (key: string) => WEEKDAYS[weekdayOf(key) - 1][0];

/** How long until it starts, today only: "in 20 min", "in 3 hours"; null on another day. */
export function untilWords(at: string, tz: string, now = Date.now()): string | null {
  if (dayKey(at, tz) !== dayKey(new Date(now), tz)) return null;
  const mins = Math.max(1, Math.ceil((Date.parse(at) - now) / 60_000));
  const hours = Math.round(mins / 60);
  return mins < 60 ? `in ${mins} min` : `in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}
