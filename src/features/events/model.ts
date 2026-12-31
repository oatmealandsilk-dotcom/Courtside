import type { HitRequest, ID, Lesson, TeamPractice, User } from '@/data/types';
import { dayMoment } from '@/features/hits/anytime';
import { joinedCount } from '@/features/hits/audience';
import { canEditHit } from '@/features/hits/editHit';
import { daysAhead, hitCalled, hitTime } from '@/features/hits/format';
import { ahead } from '@/features/hits/nextHit';
import { withWhom } from '@/features/lessons/LessonRow';
import { dayKey, dayWords as dayAt, isAhead, isOn, priceWords, timeIn } from '@/features/lessons/times';
import { clockWords } from '@/features/players/openToHit';
import { asksWords, dayWords, daysWords, endOf, practiceKey, practiceWaits, tally } from '@/features/teamPractice/words';

/** One thing on the Events tab, whichever of the three it is: a hit, a team's practice or a lesson. */
export interface EventItem {
  key: string;
  at: number;
  /** Midday of its day where it is, for the day's number. */
  date: Date;
  name: string;
  /** "6:00pm", or "Anytime". */
  time: string;
  /** "Today", "Saturday". */
  day: string;
  place: string;
  /** Where it stands, short: "2 of 4 in", "You’re in", "$60". `now`: something to do about it. */
  end: string;
  now?: boolean;
  /** Up to three figures for the card at the top. */
  figures: { figure: string; unit?: string; label: string }[];
  href: { pathname: string; params: Record<string, string> } | string;
  /** Its row's second line, when that is not just the time and the place: a practice says the days it comes round. */
  line?: string;
  /** Where its time, place and level are changed, when it is yours to change. */
  change?: { pathname: string; params: Record<string, string> };
  hit?: HitRequest;
  practice?: TeamPractice;
  lesson?: Lesson;
}

/**
 * A hit that is an event rather than two people looking for a game: three or more in all, one that comes round every
 * week, or a group's own. A singles hit stays where it is found today, on Community.
 */
export const isEventHit = (h: HitRequest) => h.spots >= 2 || !!h.repeats || !!h.forGroup;

function ofHit(h: HitRequest, me: ID | null, users: User[]): EventItem {
  const d = dayMoment(h.startsAt);
  const mine = h.authorId === me;
  const all = h.spots + 1;
  const inIt = Math.min(all, joinedCount(h) + 1);
  const left = all - inIt;
  const day = dayWords(d);
  return {
    key: `hit-${h.id}`, at: Date.parse(h.startsAt), date: d, day, time: hitTime(h.startsAt),
    name: hitCalled(h, mine, users.find((u) => u.id === h.authorId)?.name.split(' ')[0]), place: h.place.name,
    end: mine ? `${inIt} of ${all} in` : 'You’re in',
    figures: [{ figure: String(inIt), unit: `of ${all}`, label: 'In' }, { figure: String(left), label: left === 1 ? 'Spot left' : 'Spots left' }],
    href: `/hit-request/${h.id}`, hit: h, change: canEditHit(h, me) ? { pathname: '/edit-hit', params: { id: h.id } } : undefined,
  };
}

function ofPractice(p: TeamPractice, group: string | undefined): EventItem {
  const d = new Date(p.startsAt);
  const { coming, cant, waiting } = tally(p);
  const waits = practiceWaits(p);
  return {
    key: `practice-${practiceKey(p)}`, at: d.getTime(), date: d, day: dayWords(d), time: clockWords(d),
    name: group ? `${group} practice` : 'Practice', place: p.place.name,
    end: p.yours ? (coming || !asksWords(p) ? `${coming} of ${p.team} in` : asksWords(p)!) : p.answer ? 'You’re in' : p.answer === false ? 'You can’t' : waits ? 'Answer' : '',
    now: waits,
    figures: p.yours ? [{ figure: String(coming), label: 'Coming' }, { figure: String(cant), label: 'Can’t' }, { figure: String(waiting), label: 'To answer' }] : [{ figure: String(coming), unit: `of ${p.team}`, label: 'Coming' }],
    href: { pathname: '/team-practice', params: { id: p.practiceId, day: p.day } }, practice: p,
    line: p.days.length > 1 ? `${daysWords(p.days)}, ${clockWords(d)}` : undefined,
    change: p.yours ? { pathname: '/schedule-practice', params: { group: p.groupId, id: p.practiceId, day: p.day } } : undefined,
  };
}

function ofLesson(l: Lesson, users: User[]): EventItem {
  const { name } = withWhom(l, users);
  const key = dayKey(l.startsAt, l.tz);
  return {
    key: `lesson-${l.id}`, at: Date.parse(l.startsAt), date: new Date(`${key}T12:00:00`), day: dayAt(key, l.tz), time: timeIn(l.startsAt, l.tz),
    name: `Lesson with ${name.split(' ')[0]}`, place: l.place.name,
    end: l.yours ? (l.price === null ? 'Booked' : priceWords(l.price)) : 'Booked',
    figures: [], href: { pathname: '/lesson', params: { id: l.id } }, lesson: l,
  };
}

/** What you run and what you are going to, soonest first, and practices of yours that are over with nobody marked. */
export function yourEvents({ hits, practices, lessons, users, groupName, me, now = Date.now() }: {
  hits: HitRequest[]; practices: TeamPractice[]; lessons: Lesson[]; users: User[]; groupName: (id: ID) => string | undefined; me: ID | null; now?: number;
}): { run: EventItem[]; going: EventItem[]; unmarked: TeamPractice[] } {
  const live = practices.filter((p) => !p.calledOff);
  // A practice comes round for weeks: its next two, so one team never fills the list (its own page has the rest).
  const seen = new Map<ID, number>();
  const ps = live.filter((p) => endOf(p) > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).filter((p) => { const n = seen.get(p.practiceId) ?? 0; seen.set(p.practiceId, n + 1); return n < 2; });
  const hs = me ? hits.filter((h) => ahead(h, now)) : [];
  const ls = lessons.filter((l) => isOn(l) && isAhead(l, now));
  const soonest = (list: EventItem[]) => list.sort((a, b) => a.at - b.at);
  return {
    run: soonest([...hs.filter((h) => h.authorId === me).map((h) => ofHit(h, me, users)), ...ps.filter((p) => p.yours).map((p) => ofPractice(p, groupName(p.groupId))), ...ls.filter((l) => l.yours).map((l) => ofLesson(l, users))]),
    going: soonest([...hs.filter((h) => h.joinedIds.includes(me!)).map((h) => ofHit(h, me, users)), ...ps.filter((p) => !p.yours).map((p) => ofPractice(p, groupName(p.groupId))), ...ls.filter((l) => !l.yours).map((l) => ofLesson(l, users))]),
    unmarked: live.filter((p) => p.yours && !p.saved && p.team > 0 && endOf(p) <= now),
  };
}

/** "today", "tomorrow", "Saturday", after its time. */
export const dayAfter = (e: EventItem) => e.day.replace(/^To/, 'to');
/** Within the next hours of today: "in 3 hours". */
export function untilToday(e: EventItem, now = Date.now()): string | undefined {
  if (daysAhead(e.date, new Date(now)) !== 0 || e.time === 'Anytime') return undefined;
  if (e.at <= now) return 'on now';
  const mins = Math.ceil((e.at - now) / 60_000);
  const hours = Math.round(mins / 60);
  return mins < 60 ? `in ${mins} min` : `in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}
