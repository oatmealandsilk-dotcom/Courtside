import type { Lesson, LessonHours, LessonOffer, LessonPeople, LessonSetup } from '@/data/types';
import { SHORT_DATE, money, tightClock } from '@/lib/format';

/*
 * Private lessons (migration 290) in days, times and words. A lesson is where its coach is, so every day and time is by
 * the clock there (`tz`), wherever the phone is.
 */

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const WEEKDAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** A zone this phone has never heard of would throw: then its own. */
function inZone(at: Date, tz: string, options: Intl.DateTimeFormatOptions, locale = 'en-US'): string {
  try { return at.toLocaleString(locale, { ...options, timeZone: tz }); } catch { return at.toLocaleString(locale, options); }
}

/** The date there: "2027-01-07". */
export const dayKey = (at: Date | string, tz: string) => inZone(new Date(at), tz, { year: 'numeric', month: '2-digit', day: '2-digit' }, 'en-CA').slice(0, 10);
/** "4:00pm". */
export const timeIn = (at: Date | string, tz: string) => tightClock(inZone(new Date(at), tz, { hour: 'numeric', minute: '2-digit' }));
/** A date on its own ("2027-01-07") as a day to print: noon, so no zone moves it. */
export const dayDate = (key: string) => new Date(`${key}T12:00:00Z`);
const print = (key: string, o: Intl.DateTimeFormatOptions) => dayDate(key).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
export const addDays = (key: string, n: number) => new Date(dayDate(key).getTime() + n * 86_400_000).toISOString().slice(0, 10);
export const weekdayOf = (key: string) => ((dayDate(key).getUTCDay() + 6) % 7) + 1;

/** "Today", "Tomorrow", "Thursday", "Thu, Jan 14". */
export function dayWords(key: string, tz: string, now = new Date()): string {
  const today = dayKey(now, tz);
  const ahead = Math.round((dayDate(key).getTime() - dayDate(today).getTime()) / 86_400_000);
  if (ahead === 0) return 'Today';
  if (ahead === 1) return 'Tomorrow';
  if (ahead === -1) return 'Yesterday';
  return ahead > 1 && ahead < 7 ? print(key, { weekday: 'long' }) : print(key, { weekday: 'short', ...SHORT_DATE });
}
export const dayTop = (key: string, tz: string) => { const w = dayWords(key, tz); return w === 'Today' ? w : print(key, { weekday: 'short' }); };
export const dayLong = (key: string) => print(key, { weekday: 'long', month: 'long', day: 'numeric' });
/** "Thursday at 4:00pm". */
export const whenWords = (at: string, tz: string) => `${dayWords(dayKey(at, tz), tz)} at ${timeIn(at, tz)}`;
/** "4:00 to 5:00pm": am or pm once when both ends share it. */
export function spanWords(from: string, to: string, tz: string): string {
  return joined(timeIn(from, tz), timeIn(to, tz));
}
const joined = (a: string, b: string) => (a.slice(-2) === b.slice(-2) ? `${a.slice(0, -2)} to ${b}` : `${a} to ${b}`);
/** Minutes after midnight as a time: "4:00pm"; the end of the day is midnight. */
export function clockAt(mins: number): string {
  const h = Math.floor(mins / 60) % 24;
  return `${h % 12 || 12}:${`${mins % 60}`.padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;
}
export const hoursWords = (h: Pick<LessonHours, 'from' | 'to'>) => joined(clockAt(h.from), clockAt(h.to));
export const lengthWords = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : m === 60 ? '1 hour' : `${m / 60} hours`);
export const priceWords = (price: number | null) => (price === null ? 'Ask for the price' : price === 0 ? 'Free' : money(price));
export const offerWords = (o: LessonOffer) => (o.price === null ? lengthWords(o.minutes) : `${lengthWords(o.minutes)}, ${priceWords(o.price)}`);

/** What all of them pay together; null: ask the coach. */
export function totalFor(o: LessonOffer | undefined, people: LessonPeople): number | null {
  if (!o) return null;
  return people === 1 ? o.price : people === 2 ? (o.duo ?? null) === null ? null : o.duo! * 2 : (o.group ?? null) === null ? null : o.group! * 4;
}
export const PEOPLE_WORDS: Record<LessonPeople, string> = { 1: 'Private', 2: 'With a friend', 4: 'Group of 4' };
/** The sizes this length comes in. */
export const sizesOf = (o: LessonOffer): LessonPeople[] => [1, ...((o.duo ?? null) !== null ? [2 as const] : []), ...((o.group ?? null) !== null ? [4 as const] : [])];
/** "With a friend $35 each, group of 4 $20 each"; nothing when it is private only. */
export function sharedWords(o: LessonOffer): string | null {
  const parts = [(o.duo ?? null) !== null ? `with a friend ${priceEach(o.duo!)}` : null, (o.group ?? null) !== null ? `group of 4 ${priceEach(o.group!)}` : null].filter(Boolean).join(', ');
  return parts ? parts.charAt(0).toUpperCase() + parts.slice(1) : null;
}
export const priceEach = (cents: number) => (cents === 0 ? 'free' : `${money(cents)} each`);

/** Another clock than this phone's right now: say which one it is ("Los Angeles time"). */
export function zoneNote(tz: string, now = new Date()): string | null {
  const full: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', day: 'numeric' };
  return inZone(now, tz, full) === now.toLocaleString('en-US', full) ? null : `Times are ${tz.split('/').pop()?.replace(/_/g, ' ')} time.`;
}

/** Free times by day, in order. */
export function byDay(times: string[], tz: string): { day: string; times: string[] }[] {
  const out: { day: string; times: string[] }[] = [];
  for (const t of times) {
    const day = dayKey(t, tz);
    const last = out[out.length - 1];
    if (last?.day === day) last.times.push(t); else out.push({ day, times: [t] });
  }
  return out;
}

/** The moment it is `mins` after midnight on that date there (across a clock change: the zone's offset is asked at the moment itself). */
export function momentAt(key: string, mins: number, tz: string): string {
  const asUtc = Date.parse(`${key}T00:00:00Z`) + mins * 60_000;
  const offset = (at: number) => {
    try {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(at)).map((x) => [x.type, Number(x.value)]));
      return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(at / 60_000) * 60_000;
    } catch { return -new Date(at).getTimezoneOffset() * 60_000; }
  };
  const first = asUtc - offset(asUtc);
  return new Date(asUtc - offset(first)).toISOString();
}

export const isOn = (l: Lesson) => !l.cancelledBy;
export const isAhead = (l: Lesson, now = Date.now()) => Date.parse(l.endsAt) > now;
export const started = (l: Lesson, now = Date.now()) => Date.parse(l.startsAt) <= now;

/** The free starts the server would give (lesson_times), for the demo, where there is no server. */
export function freeTimes(s: LessonSetup, taken: Pick<Lesson, 'startsAt' | 'endsAt' | 'cancelledBy'>[], minutes: number, now = Date.now()): string[] {
  const out = new Set<string>();
  const today = dayKey(new Date(now), s.tz);
  for (let n = 0; n <= 21; n++) {
    const day = addDays(today, n);
    if (s.daysOff.includes(day)) continue;
    for (const h of s.hours.filter((x) => x.day === weekdayOf(day))) {
      for (let m = h.from; m + minutes <= h.to; m += minutes) {
        const at = momentAt(day, m, s.tz);
        const t = Date.parse(at);
        if (t <= now + s.noticeHours * 3_600_000) continue;
        if (taken.some((l) => !l.cancelledBy && Date.parse(l.startsAt) < t + minutes * 60_000 && Date.parse(l.endsAt) > t)) continue;
        out.add(at);
      }
    }
  }
  return [...out].sort();
}
