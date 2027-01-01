import type { HitPlay, HitRequest, ID, LiveSession, PracticeSession } from '@/data/types';
import { isMapCourtId } from '@/features/places/courtName';
import { placeForLog } from '@/features/hits/flexible';
import { dayMoment, earliestStart, isAnytime } from '@/features/hits/anytime';
import { HIT_MINUTES } from '@/features/hits/followUp';
import { localDay } from '@/features/practice/stats';

/*
 * Hits that log themselves (Dec 31, Robert: "if you do a hit with someone it should automatically log as a session";
 * migration 309). One "Yes, we played" logs it for everyone in it, one clock runs for the whole hit, and each person has
 * one session of it however many of them tap. These are the plain rules; store/hitPlays does it, components/HitClock
 * keeps this phone's clock in step, app/hit-sheet asks and starts, app/good-hit says well done.
 */

const HOUR = 3_600_000;
/** The clock can be started this long before (the server says the same). */
const EARLY = 30 * 60_000;

/** "Good hit", once a hit is logged. */
export const goodHit = (hit: ID) => `/good-hit?hit=${encodeURIComponent(hit)}` as const;
/** Its sheet: 'ask' "Did you hit with Mira?", 'finish' the same while it is on, 'start' the clock and how long, 'after' how long it was and a note. */
export const hitSheet = (hit: ID, step: 'ask' | 'finish' | 'start' | 'after') => `/hit-sheet?hit=${encodeURIComponent(hit)}&step=${step}` as const;

/** The page of the clock going on this phone: a hit's fills the screen (app/hit-clock), any other session's is its sheet. */
export const livePage = (live: LiveSession | null | undefined) => (live?.hitId ? '/hit-clock' as const : '/live-session' as const);

/** This phone's own marks (followUp.markAsked): a hit's clock you put away, and the note that a hit was logged for you, shown. */
export const leftClock = (hit: ID) => `clock:${hit}`;
export const toldLogged = (hit: ID) => `logged:${hit}`;

/** You are in it, and somebody else is. */
export const inHit = (h: HitRequest, me: ID | null): boolean => !!me && !h.cancelled
  && (h.authorId === me ? h.joinedIds.some((id) => id !== me) || !!h.hiddenJoins : h.joinedIds.includes(me));

/** The hit has begun (an Anytime one, once its day has). */
export const hitBegun = (h: Pick<HitRequest, 'startsAt'>, now = Date.now()) => earliestStart(h.startsAt) <= now;
/** The clock can be started: from half an hour before to three hours after the start, or all day for Anytime. */
export const clockOpen = (h: Pick<HitRequest, 'startsAt'>, now = Date.now()) => now >= earliestStart(h.startsAt) - EARLY && now <= Date.parse(h.startsAt) + (isAnytime(h.startsAt) ? 0 : 3 * HOUR);
/** A clock with no limit that nobody stopped says nothing after this many minutes: it is not picked up, and you are asked instead. */
const NO_LIMIT_OVER = 300;
/** A clock that is going for you: not stopped, its length not up, the hit not finished, and you haven't ended yours. */
export const clockGoing = (p: HitPlay | undefined, now = Date.now()): boolean => !!p?.clock && !p.clock.endedAt && !p.finished && p.said !== 'yes'
  && now < Date.parse(p.clock.startedAt) + (p.clock.minutes ?? NO_LIMIT_OVER) * 60_000;
/** You said it didn't happen, or someone said you didn't come: its clock is not yours. */
export const notMine = (p: HitPlay | undefined) => p?.said === 'no' || p?.said === 'out';
/** The hit a session started now would be: on at a set time (never Anytime, which is all day), not finished, and yours. */
export const hitOnNow = (hits: HitRequest[], plays: Record<ID, HitPlay>, me: ID | null, now = Date.now()) =>
  hits.find((h) => inHit(h, me) && !isAnytime(h.startsAt) && clockOpen(h, now) && !plays[h.id]?.finished && plays[h.id]?.said !== 'yes' && !notMine(plays[h.id]));

/** The moment this many minutes after a hit's set start (none for Anytime), for a clock. */
export const lateIn = (h: Pick<HitRequest, 'startsAt'>, minutes: number): string | undefined => {
  const at = Date.parse(h.startsAt) + minutes * 60_000;
  return isAnytime(h.startsAt) || !Number.isFinite(at) ? undefined : new Date(at).toISOString();
};
/** Until this long after the start, what you want of a hit is its chat or its clock ("I'm on court 3"); after it, to finish it. */
export const FINISH_FROM = 30;
/** Finishing is the thing to do with it now: yours, on, and half an hour in. */
export const finishable = (h: HitRequest, plays: Record<ID, HitPlay>, me: ID | null, now = Date.now()): boolean =>
  !!hitOnNow([h], plays, me, now) && !plays[h.id]?.said && now >= Date.parse(h.startsAt) + FINISH_FROM * 60_000;
/** Yours that left the open list an hour after the start and are not finished: kept in yours until three hours after it. */
export const stillOn = (hits: HitRequest[], plays: Record<ID, HitPlay>, me: ID | null, now = Date.now()): HitRequest[] =>
  hits.filter((h) => finishable(h, plays, me, now) && now >= Date.parse(h.startsAt) + HOUR);
/** Finish it from a list or the Session sheet: this phone's own clock, when it runs, or its sheet, so a stray tap never ends a hit. */
export const finishWay = (hit: ID, live: LiveSession | null | undefined) => (live?.hitId === hit ? '/hit-clock' as const : hitSheet(hit, 'finish'));

/** What a hit's own page offers someone in it, now. */
export type HitStep = 'start' | 'finish' | 'done' | null;
export function hitStep(h: HitRequest, play: HitPlay | undefined, me: ID | null, now = Date.now()): HitStep {
  if (!inHit(h, me)) return null;
  if (play?.finished || play?.said === 'yes') return 'done';
  if (now > Date.parse(h.startsAt) + 7 * 24 * HOUR) return null;
  if (clockGoing(play) || hitBegun(h, now)) return 'finish';
  return clockOpen(h, now) ? 'start' : null;
}

/** How long to say it was when no clock ran: since it was set to start, to the five minutes, when that makes sense for tennis; else the usual hour and a half. */
export function guessMinutes(h: Pick<HitRequest, 'startsAt'>, play: HitPlay | undefined, now = Date.now()): number {
  const clock = play?.clock && !play.finished && !play.clock.endedAt ? play.clock : undefined;
  const from = clock ? Date.parse(clock.startedAt) : isAnytime(h.startsAt) ? NaN : Date.parse(h.startsAt);
  const since = Math.round((now - from) / 60_000);
  // (One with no limit left running since long ago says nothing about how long you played.)
  if (clock && (clock.minutes || since <= NO_LIMIT_OVER)) return Math.max(5, Math.min(clock.minutes ?? 600, since));
  if (clock) return HIT_MINUTES;
  return since >= 20 && since <= 180 ? Math.round(since / 5) * 5 : HIT_MINUTES;
}

/** The day it goes in your log, on this phone's clock: the clock's start, else the hit's own day. */
export const playDay = (h: Pick<HitRequest, 'startsAt'>, play?: HitPlay) => localDay(play?.clock ? play.clock.startedAt : dayMoment(h.startsAt));

/** A live session for the hit's clock: what it is and where. */
export function clockFor(h: HitRequest, clock: NonNullable<HitPlay['clock']>, me: ID): Partial<LiveSession> & Pick<LiveSession, 'kind'> {
  const { id, name, lat, lng } = h.place;
  return {
    kind: h.format === 'hit' ? 'practice' : 'match', hitId: h.id, startedAt: clock.startedAt,
    ...(clock.minutes ? { plannedMinutes: clock.minutes } : {}), ...(clock.by && clock.by !== me ? { startedBy: clock.by } : {}),
    ...(isMapCourtId(id) && lat !== undefined && lng !== undefined ? { court: { id: id!, name, lat, lng } } : { place: placeForLog(h.place) }),
  };
}

/** The others in it this account can see, the poster first. */
export const matesOf = (h: HitRequest, me: ID | null, hidden: ID[] = []): ID[] => [h.authorId, ...h.joinedIds].filter((id, i, all) => id !== me && all.indexOf(id) === i && !hidden.includes(id));

/** "Mira", "Mira and Dev", "Mira, Dev and Sam". */
export const namesInWords = (names: string[]) => (names.length <= 1 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** Monday to Sunday of this week, each with whether you were on court (fitness is not tennis). */
export function weekOnCourt(sessions: PracticeSession[], me: ID, now = new Date()): { day: string; letter: string; on: boolean; today: boolean }[] {
  const played = new Set(sessions.filter((s) => s.userId === me && s.kind !== 'fitness').map((s) => s.day));
  const today = localDay(now);
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7), 12);
  return ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((letter, i) => {
    const day = localDay(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i, 12));
    return { day, letter, on: played.has(day), today: day === today };
  });
}
