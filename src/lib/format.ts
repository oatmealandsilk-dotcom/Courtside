import { firstCharacter } from '@/lib/cutWords';

/**
 * Dates and times in words, from formatters made once and kept: a Date's
 * toLocaleDateString and toLocaleTimeString, given options, make a new
 * formatter on every call, and on a phone that costs enough to show on a page
 * that puts a date on every row: Notifications and the inbox were slow to
 * open (Oct 10, owner: "the buttons like the settings. msg notifications, etc
 * respond too slow"). The words are the same as theirs, with the same
 * options. Kept per time zone, as chatTime's formatter is (below).
 */
export const SHORT_DATE: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
export const SHORT_DATE_YEAR: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };
export const SHORT_WEEKDAY: Intl.DateTimeFormatOptions = { weekday: 'short' };
/** "9:00am", "6:30pm", "12:00pm": a hit's time and everything beside it, always with its minutes (Dec 28, owner: "Whole number should be 9:00 not 9"). */
export function clockShort(d: Date): string {
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;
}

/** "6:04 PM" as the app writes a clock time, "6:04pm"; a 24-hour clock ("18:04") is left as the phone says it. */
export const tightClock = (words: string): string => words.replace(/[\s\u202f\u00a0]*([AP])\.?M\.?/gi, (_, m: string) => `${m.toLowerCase()}m`);

/** The clock times inside a sentence the server wrote ("today at 7:00 AM · Alder Park"), the app's way: "today at 7:00am · Alder Park". Nothing else in it changes. */
export const tightTimes = (words: string): string => words.replace(/(\d{1,2}:\d{2})[\s\u202f\u00a0]?([AP])M\b/g, (_, t: string, m: string) => `${t}${m.toLowerCase()}m`);

/**
 * "today" or "tomorrow" in a hit's words as they were kept (hit_when, "tomorrow at 9:00 AM · Alder Park"), named by its
 * day once read on another day than it was written: "Tuesday at 9:00 AM · Alder Park". Nothing else in it changes.
 */
export function dayThen(words: string, writtenAt: string, now: Date = new Date()): string {
  const d = new Date(writtenAt);
  if (d.toDateString() === now.toDateString()) return words;
  return words.replace(/\b(today|tomorrow)(?= at \d| anytime)/, (day) => {
    const on = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (day === 'tomorrow' ? 1 : 0));
    return on.toLocaleDateString('en-US', { weekday: 'long' });
  });
}

export const CLOCK_TIME: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
const keptFormats = new Map<Intl.DateTimeFormatOptions, Intl.DateTimeFormat>();
let keptZone: number | null = null;
/** `when` in words by one of the options above (a date, or a time when it has an hour), the way toLocaleDateString / toLocaleTimeString say it. */
export function inWords(when: Date, options: Intl.DateTimeFormatOptions): string {
  try {
    const zone = new Date().getTimezoneOffset();
    if (keptZone !== zone) { keptFormats.clear(); keptZone = zone; }
    let format = keptFormats.get(options);
    if (!format) { format = new Intl.DateTimeFormat(undefined, options); keptFormats.set(options, format); }
    return options.hour !== undefined ? tightClock(format.format(when)) : format.format(when);
  } catch {
    return options.hour !== undefined ? tightClock(when.toLocaleTimeString(undefined, options)) : when.toLocaleDateString(undefined, options);
  }
}

export function relativeTime(iso: string, now: Date = new Date()): string {
  const then = new Date(iso).getTime();
  const diff = Math.max(0, now.getTime() - then);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diff < minute) return 'just now';
  if (diff < hour) return `${Math.floor(diff / minute)}m`;
  if (diff < day) return `${Math.floor(diff / hour)}h`;
  // Past a day, the date says more than "3d" does; the year only when it differs.
  const when = new Date(iso);
  const sameYear = when.getFullYear() === now.getFullYear();
  return inWords(when, sameYear ? SHORT_DATE : SHORT_DATE_YEAR);
}

/** relativeTime after a word that needs the "ago": "Joined 3h ago", "Joined just now", "Joined Dec 25". */
export function relativeAgo(iso: string, now: Date = new Date()): string {
  const said = relativeTime(iso, now);
  return /^\d+[mh]$/.test(said) ? `${said} ago` : said;
}

/**
 * When something was posted, in words, the way Reels and TikTok say it under
 * an opened caption: "Just now", "24 minutes ago", "2 hours ago", "3 days
 * ago", and past a week the date ("Sep 21"; the year only when it differs).
 */
export function agoInWords(iso: string, now: Date = new Date()): string {
  const diff = Math.max(0, now.getTime() - new Date(iso).getTime());
  const minutes = Math.floor(diff / 60_000);
  const hours = Math.floor(diff / 3_600_000);
  const days = Math.floor(diff / 86_400_000);
  if (minutes < 1) return 'Just now';
  if (hours < 1) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
  if (days < 1) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  const when = new Date(iso);
  const sameYear = when.getFullYear() === now.getFullYear();
  return inWords(when, sameYear ? SHORT_DATE : SHORT_DATE_YEAR);
}

/**
 * Just the clock time a message was sent, "9:41am", in the phone's own 12-
 * or 24-hour style. A chat asks this for every message each time it draws,
 * so the formatter is made once and kept, until the phone's clock moves to
 * another time zone (flying to a tournament, or the clocks going forward):
 * a formatter stays in the zone it was made in, so then it is made afresh,
 * and these times keep agreeing with the chat's day lines.
 */
let clockFormat: { format: Intl.DateTimeFormat; offset: number } | null = null;
export function chatTime(iso: string): string {
  try {
    const offset = new Date().getTimezoneOffset();
    if (!clockFormat || clockFormat.offset !== offset) {
      clockFormat = { format: new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }), offset };
    }
    return tightClock(clockFormat.format.format(new Date(iso)));
  } catch {
    return tightClock(new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }));
  }
}

/** A time line in a chat: "Today 2:14pm", "Yesterday 9:03am", "Mon 4:20pm" this week, else the date and time. */
export function chatStamp(iso: string, now: Date = new Date()): string {
  const { day, time } = chatStampParts(iso, now);
  return /\d/.test(day) ? `${day}, ${time}` : `${day} ${time}`;
}

/** A chat's time line in its two parts, the day ("Today", "Mon", "Sep 25") and the time ("2:14pm"), for the day to be set a little stronger. */
export function chatStampParts(iso: string, now: Date = new Date()): { day: string; time: string } {
  const when = new Date(iso);
  const time = inWords(when, CLOCK_TIME);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(when)) / 86_400_000);
  if (days === 0) return { day: 'Today', time };
  if (days === 1) return { day: 'Yesterday', time };
  if (days < 7) return { day: inWords(when, SHORT_WEEKDAY), time };
  const sameYear = when.getFullYear() === now.getFullYear();
  return { day: inWords(when, sameYear ? SHORT_DATE : SHORT_DATE_YEAR), time };
}

export function compactNumber(value: number): string {
  if (value < 1000) return String(value);
  // By what it rounds to: 9,950 is "10k", never "10.0k", and 999,500 is "1.0m", never "1000k".
  if (value < 999_500) return `${(value / 1000).toFixed(value < 9_950 ? 1 : 0)}k`;
  return `${(value / 1_000_000).toFixed(1)}m`;
}

/**
 * The letters in place of a photo, by the share card's rule (profile-card/card.ts): the first of the first two words, the
 * marks between and round them skipped, so "Ben (coach)" is BC and "#1 Player" 1P, never a bracket or half a flag (sweep
 * Dec 29). A name of nothing but emoji or marks shows its first emoji, whole, or else its first mark. Hawaii's mark and its
 * like count as letters to a computer, never here: ʻIolani Hitters is IH (it was "ʻH", sweep Dec 30).
 */
export function initials(name: string, most = 2): string {
  const words = name.normalize('NFC').replace(/[\u02b9-\u02bf]/g, '').match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu) ?? [];
  return words.length ? words.slice(0, most).map((word) => Array.from(word)[0]).join('').toUpperCase() : firstSign(name);
}

/** For a name with no letter in it: its first emoji, whole, or else its first mark. */
export function firstSign(name: string): string {
  const at = name.search(/[^\p{P}\p{Z}\p{C}\p{M}\p{Sm}\p{Sc}\p{Sk}\s]/u);
  return firstCharacter(at < 0 ? name.trim() : name.slice(at));
}

export function money(cents: number): string {
  const digits = cents % 100 === 0 ? 0 : 2;
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function duration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function isoDaysAgo(days: number, hours = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(d.getHours() - hours);
  return d.toISOString();
}

export function isoDaysAhead(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/** How long a hit has left on the rail: "23h left", "40m left", or "ending" in its last minute. */
export function timeLeft(expiresIso: string, now: Date = new Date()): string {
  const diff = new Date(expiresIso).getTime() - now.getTime();
  if (diff <= 60_000) return 'ending';
  const minutes = Math.ceil(diff / 60_000);
  if (minutes < 60) return `${minutes}m left`;
  return `${Math.ceil(diff / 3_600_000)}h left`;
}

/**
 * Years playing, as the setup quiz asked it: a range, not a number. The quiz
 * stores each range as one number (under 1 → 0, 1–3 → 2, 4–9 → 6, 10+ → 12),
 * so those read back as the range picked; any other number is shown as is.
 */
export function experienceLabel(years: number): string {
  if (years === 0) return 'Under a year';
  if (years === 2) return '1–3 years';
  if (years === 6) return '4–9 years';
  if (years === 12) return '10+ years';
  return years === 1 ? '1 year' : `${years} years`;
}

/** Hours as hours and minutes, never a decimal: 5.6 → "5h 36m", 0.75 → "45m", 8 → "8h". */
export function hoursAndMinutes(hours: number): string {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}
