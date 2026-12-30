import type { DetectedActivity, ID, Post, PracticeSession, SessionTag } from '@/data/types';
import { activityDay } from '@/features/activity/format';
import { localDay } from '@/features/practice/stats';
import { weekStart } from '@/features/records/records';
import { isoOrder } from '@/lib/isoOrder';

/*
 * What your calendar of days says: which day is what, which weeks are shown, which day the page opens on, and the
 * counts over them. Nothing here draws. Every number is counted from your own log; nothing is guessed. A day is always
 * a plain calendar day on this phone ("2026-12-13"), and a week starts on Monday, as everywhere else in the app
 * (records' weekStart, the weekly recap, Your sessions). Tried on made-up days by scripts/month-check.mjs.
 */

/** Everything of yours on one day. */
export interface DayThings {
  day: string;
  /** What you logged, the latest first. */
  sessions: PracticeSession[];
  /** Someone's tag of you still waiting for your yes. */
  tags: SessionTag[];
  /** What a tracker picked up and nobody has logged. */
  waiting: DetectedActivity[];
}

/** How a day looks: a match won or lost, any other time on court, or only the gym and the like. */
export type DayLook = 'won' | 'lost' | 'court' | 'gym';

/** Days as plain days: noon, so a clock change never skips or repeats one. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return localDay(d);
}
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/** Your days with something on them. `tags` and `waiting` are already only the ones to ask about (from players still here, a source switched on). */
export function dayThings({ me, sessions, tags, waiting }: { me: ID | null; sessions: PracticeSession[]; tags: SessionTag[]; waiting: DetectedActivity[] }): Map<string, DayThings> {
  const days = new Map<string, DayThings>();
  if (!me) return days;
  const on = (day: string): DayThings => {
    let d = days.get(day);
    if (!d) { d = { day, sessions: [], tags: [], waiting: [] }; days.set(day, d); }
    return d;
  };
  for (const s of sessions) if (s.userId === me) on(s.day).sessions.push(s);
  for (const t of tags) on(t.day).tags.push(t);
  for (const a of waiting) on(activityDay(a)).waiting.push(a);
  for (const d of days.values()) {
    d.sessions.sort((a, b) => isoOrder(b.createdAt, a.createdAt));
    d.tags.sort((a, b) => isoOrder(b.createdAt, a.createdAt));
    d.waiting.sort((a, b) => isoOrder(b.startedAt, a.startedAt));
  }
  return days;
}

/** Two matches on a day: the later one is the day's look (a tap shows both). Nothing logged, only something waiting: no look. */
export function lookOf(d: DayThings | undefined): DayLook | undefined {
  if (!d) return undefined;
  const told = d.sessions.find((s) => s.kind === 'match' && s.won !== undefined && s.ended?.how !== 'stopped');
  if (told) return told.won ? 'won' : 'lost';
  if (d.sessions.some((s) => s.kind !== 'fitness')) return 'court';
  return d.sessions.length ? 'gym' : undefined;
}

/** Something waits for you on that day: a tag to answer or a tracker's session to log. */
export const waits = (d: DayThings | undefined): boolean => !!d && (d.tags.length > 0 || d.waiting.length > 0);

/** Days further back than `from` that still wait for you, the newest first. */
export const waitingBefore = (things: Map<string, DayThings>, from: string): DayThings[] => [...things.values()].filter((d) => d.day < from && waits(d)).sort((a, b) => isoOrder(b.day, a.day));

/* --------------------------------- counts --------------------------------- */

export interface DayCounts {
  /** Days you were on court (the gym is not). */
  days: number;
  won: number;
  lost: number;
  /** Every other session on court. */
  practices: number;
  /** Matches nobody won: stopped by rain, or logged without a result. Never called a practice. */
  open: number;
  /** Everything off court: the gym, a run. */
  gym: number;
}

export function countDays(things: Map<string, DayThings>, days: string[]): DayCounts {
  const n: DayCounts = { days: 0, won: 0, lost: 0, practices: 0, open: 0, gym: 0 };
  for (const day of days) {
    const all = things.get(day)?.sessions ?? [];
    const court = all.filter((s) => s.kind !== 'fitness');
    n.gym += all.length - court.length;
    if (court.length) n.days += 1;
    for (const s of court) {
      if (s.kind !== 'match') n.practices += 1;
      else if (s.won === undefined || s.ended?.how === 'stopped') n.open += 1;
      else if (s.won) n.won += 1;
      else n.lost += 1;
    }
  }
  return n;
}

/* ------------------------------- four weeks ------------------------------- */

export const WEEKS_SHOWN = 4;
/** A player who has just joined still sees last week and this one. */
const WEEKS_LEAST = 2;

/**
 * How many weeks the page shows: four, or for a new player only the weeks since they joined (or since the first thing
 * on their log, when that is further back), never fewer than two.
 */
export function weeksFor(today: string, joined: string | undefined, first: string | undefined): number {
  const from = joined && first ? (joined < first ? joined : first) : joined ?? first;
  if (!from) return WEEKS_LEAST;
  const weeks = daysBetween(weekStart(from), weekStart(today)) / 7 + 1;
  return Math.min(WEEKS_SHOWN, Math.max(WEEKS_LEAST, Math.round(weeks)));
}

/** The weeks shown, oldest first, Monday to Sunday; the last one is this week, its days still to come included. */
export function lastWeeks(today: string, count: number): string[][] {
  const monday = weekStart(today);
  return Array.from({ length: count }, (_, i) => {
    const start = addDays(monday, (i - count + 1) * 7);
    return Array.from({ length: 7 }, (__, k) => addDays(start, k));
  });
}

/** The first day on your log (or with something waiting), if any. */
export function firstDay(things: Map<string, DayThings>): string | undefined {
  let first: string | undefined;
  for (const day of things.keys()) if (!first || day < first) first = day;
  return first;
}

/** The last day you were on court, if any. */
export function lastOnCourt(things: Map<string, DayThings>): string | undefined {
  let last: string | undefined;
  for (const d of things.values()) if ((!last || d.day > last) && d.sessions.some((s) => s.kind !== 'fitness')) last = d.day;
  return last;
}

/** The day the page opens on: the one asked for when it is on the page, else the last one with something on it; none when the weeks are bare. */
export function openingDay({ things, shown, today, asked }: { things: Map<string, DayThings>; shown: string[]; today: string; asked?: string }): string | null {
  if (asked && (asked <= today || things.has(asked)) && shown.includes(asked)) return asked;
  for (let i = shown.length - 1; i >= 0; i--) if (things.has(shown[i])) return shown[i];
  return null;
}

/* --------------------------------- months --------------------------------- */

/** How far back your log on this phone goes (remote's read of practice_sessions): a month only partly inside it would be counted short, so it is not shown. */
export const LOG_DAYS = 400;

export interface Month {
  /** "2026-12". */
  key: string;
  /** Its weeks, Monday to Sunday; a null is a day of another month. This month stops at the end of this week. */
  weeks: (string | null)[][];
  days: string[];
  counts: DayCounts;
}

const monthOf = (day: string) => day.slice(0, 7);

/**
 * Your months, newest first: from this one back to the first with anything on it. A month with nothing at all on it is
 * left out, except this one and last one, where a missed day can still be filled in from its place.
 */
export function monthsBack(things: Map<string, DayThings>, today: string): Month[] {
  const oldest = addDays(today, 1 - LOG_DAYS);
  const first = firstDay(things) ?? today;
  const weekEnd = addDays(weekStart(today), 6);
  const months: Month[] = [];
  const at = new Date(`${today.slice(0, 7)}-01T12:00:00`);
  for (;;) {
    const start = localDay(at);
    if (months.length && start < oldest) break;
    const last = localDay(new Date(at.getFullYear(), at.getMonth() + 1, 0, 12));
    const until = monthOf(today) === monthOf(start) && weekEnd < last ? weekEnd : last;
    const days: string[] = [];
    for (let d = start; d <= until; d = addDays(d, 1)) days.push(d);
    const back = (monthOf(today) === monthOf(start)) || monthOf(addDays(`${monthOf(today)}-01`, -1)) === monthOf(start);
    if (back || days.some((d) => things.has(d))) {
      const cells: (string | null)[] = [...Array.from({ length: daysBetween(weekStart(start), start) }, () => null), ...days];
      while (cells.length % 7) cells.push(null);
      months.push({
        key: monthOf(start),
        weeks: Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7)),
        days,
        counts: countDays(things, days),
      });
    }
    if (start <= first) break;
    at.setMonth(at.getMonth() - 1);
  }
  // Last month with nothing on it, and nothing before it either: a player who started this month.
  while (months.length > 1 && !months[months.length - 1].days.some((d) => things.has(d))) months.pop();
  return months;
}

/* ---------------------------------- posts ---------------------------------- */

/** The picture a post shows small: the first photo, or a clip's cover. One put away in your archive, or taken down, shows none (it still counts as posted). */
export const pictureOf = (p: Post): string | undefined =>
  (p.archived || p.removed ? undefined : p.kind === 'clip' || p.videoUrl ? p.thumbnailUrl : p.imageUrls?.[0] ?? p.imageUrl ?? p.thumbnailUrl) || undefined;

export interface SessionPosts { post?: Post; auto?: Post }

/**
 * Your posts by the session they carry: the one you posted, and the one the server made for a session that logged
 * itself. Two posts of one session: the newest.
 */
export function postsBySession(posts: Post[], me: ID | null): (s: Pick<PracticeSession, 'id' | 'activityId'>) => SessionPosts {
  const own = new Map<string, Post>();
  const auto = new Map<string, Post>();
  if (me) {
    for (const p of posts) {
      if (p.authorId !== me || !p.session) continue;
      const into = p.autoLogged ? auto : own;
      for (const key of [p.session.activityId ? `a:${p.session.activityId}` : '', p.session.sessionId ? `s:${p.session.sessionId}` : '']) {
        const had = key ? into.get(key) : undefined;
        if (key && (!had || had.createdAt < p.createdAt)) into.set(key, p);
      }
    }
  }
  const find = (m: Map<string, Post>, s: Pick<PracticeSession, 'id' | 'activityId'>) => (s.activityId ? m.get(`a:${s.activityId}`) : undefined) ?? m.get(`s:${s.id}`);
  return (s) => ({ post: find(own, s), auto: find(auto, s) });
}

/** The day's photo: the look's own match first (the later of two), then whatever else on it has one. */
export function photoOfDay(d: DayThings | undefined, postFor: (s: PracticeSession) => Post | undefined): string | undefined {
  if (!d) return undefined;
  const told = d.sessions.find((s) => s.kind === 'match' && s.won !== undefined && s.ended?.how !== 'stopped');
  for (const s of told ? [told, ...d.sessions.filter((x) => x !== told)] : d.sessions) {
    const post = postFor(s);
    const uri = post ? pictureOf(post) : undefined;
    if (uri) return uri;
  }
  return undefined;
}
