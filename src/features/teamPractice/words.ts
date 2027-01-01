import type { TeamPractice } from '@/data/types';
import { daysAhead } from '@/features/hits/format';
import { clockWords } from '@/features/players/openToHit';

/* A group's practices (migration 289) in words, and which one is next. */

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const WEEKDAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export const startOf = (p: Pick<TeamPractice, 'startsAt'>) => Date.parse(p.startsAt);
export const endOf = (p: Pick<TeamPractice, 'startsAt' | 'minutes'>) => startOf(p) + p.minutes * 60_000;

/** "Today", "Tomorrow", "Thursday", "Thu, Jan 14". */
export function dayWords(at: Date, now = new Date()): string {
  const d = daysAhead(at, now);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  return at.toLocaleDateString('en-US', d > 1 && d < 7 ? { weekday: 'long' } : { weekday: 'short', month: 'short', day: 'numeric' });
}

/** "Thursday at 4:00pm". */
export const whenWords = (p: TeamPractice) => `${dayWords(new Date(p.startsAt))} at ${clockWords(new Date(p.startsAt))}`;

/** "4:00 to 5:30pm": am or pm once when both ends share it. */
export function timesWords(p: Pick<TeamPractice, 'startsAt' | 'minutes'>): string {
  const from = clockWords(new Date(startOf(p)));
  const to = clockWords(new Date(endOf(p)));
  return from.slice(-2) === to.slice(-2) && /m$/.test(from) ? `${from.slice(0, -2)} to ${to}` : `${from} to ${to}`;
}

/** "Mon, Wed and Fri". */
export function daysWords(days: number[]): string {
  const names = days.length === 1 ? [WEEKDAYS_LONG[days[0] - 1]] : days.map((d) => WEEKDAYS[d - 1] as string);
  return names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Starting by 10am, a team is asked the day before at the latest: at 9 that morning is too late (the server's rule). */
export const NOT_THAT_MORNING = 10 * 60;

/** "Asks Sunday": when the team will be asked about it; nothing once it has been. */
export function asksWords(p: TeamPractice, now = new Date()): string | undefined {
  const at = new Date(p.startsAt);
  at.setDate(at.getDate() - (p.startMin <= NOT_THAT_MORNING ? Math.max(1, p.askDays) : p.askDays));
  at.setHours(9, 0, 0, 0);
  return at.getTime() > now.getTime() ? `Asks ${daysAhead(at, now) < 2 ? dayWords(at, now).toLowerCase() : at.toLocaleDateString('en-US', { weekday: 'long' })}` : undefined;
}

export function tally(p: TeamPractice): { coming: number; cant: number; waiting: number } {
  const players = p.players ?? [];
  return { coming: p.players ? players.filter((x) => x.coming).length : p.coming, cant: players.filter((x) => x.coming === false).length, waiting: players.filter((x) => x.coming === null).length };
}

/** "2 haven't answered, 1 can't come", or "Everyone has answered". */
export function restWords(p: TeamPractice): string {
  const { cant, waiting } = tally(p);
  if (!p.team) return 'Nobody else is in the group yet';
  return [waiting ? `${waiting} ${waiting === 1 ? 'hasn’t' : 'haven’t'} answered` : 'Everyone has answered', cant ? `${cant} can’t come` : ''].filter(Boolean).join(', ');
}

/** Attendance opens half an hour before it starts, as the server has it. */
export const rollCallOpen = (p: TeamPractice, now = Date.now()) => p.yours && !p.calledOff && now >= startOf(p) - 30 * 60_000;

export const practiceKey = (p: Pick<TeamPractice, 'practiceId' | 'day'>) => `${p.practiceId}|${p.day}`;

/** A group's practices: the next one, the ones after it, and (its coach's) ones that are over with nobody marked. */
export function sortPractices(all: TeamPractice[] | 'off' | undefined, groupId: string, now = Date.now()) {
  const mine = Array.isArray(all) ? all.filter((p) => p.groupId === groupId) : [];
  const ahead = mine.filter((p) => endOf(p) > now);
  const next = ahead.find((p) => !p.calledOff);
  return { next, after: ahead.filter((p) => p !== next), unmarked: mine.filter((p) => p.yours && !p.calledOff && !p.saved && p.team > 0 && endOf(p) <= now) };
}

/** Players still to answer a practice: only once its team is being asked, so the app asks when the phone alert does. */
export const practiceWaits = (p: TeamPractice, now = Date.now()) => !p.yours && !p.calledOff && p.answer === null && startOf(p) > now && !asksWords(p, new Date(now));
