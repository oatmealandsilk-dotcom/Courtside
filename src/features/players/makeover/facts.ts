import type { ID, PlayerProfile, PracticeSession, User } from '@/data/types';
import { localDay, lostOf, previous } from '@/features/practice/stats';
import { ratingHidden, verifyWord } from '@/features/players/ratingProof';
import { fitnessWord, handWord, backhandWord, playingFor, ratingText, shortLength, styleWord, surfaceOf, surfaceWord, yearsWords } from '@/features/players/tennisProfile';
import { isoOrder } from '@/lib/isoOrder';

/*
 * What the Tennis profile makeover says, as plain words a first-time player reads without help: no scale names left
 * unexplained, no marks to decode, never a zero said as if it meant something. Nothing here draws.
 */

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/**
 * Your level and what its number means: "4.0", "NTRP level", "on a scale from 1 to 7". None set: null. A high UTR
 * carries its mark (migration 250): "Not verified" until an admin approves it, then "10 verified"; '' otherwise.
 */
export function levelWords(p: Pick<PlayerProfile, 'skillSystem' | 'rating' | 'ratingCheck' | 'ratingClaim' | 'ratingUnverified' | 'ratingVerified'>): { figure: string; name: string; scale: string; mark: string } | null {
  // A rating waiting for its check (migration 241) has no number to say.
  if (!(p.rating > 0) || ratingHidden(p)) return null;
  const figure = ratingText(p);
  if (p.skillSystem === 'UTR') return { figure, name: 'UTR rating', scale: 'on a scale from 1 to 16', mark: verifyWord(p) };
  if (p.skillSystem === 'ITF') return { figure, name: 'ITF level', scale: '1 is the highest', mark: '' };
  return { figure, name: 'NTRP level', scale: 'on a scale from 1 to 7', mark: '' };
}

/** How you play, each as its own labelled fact, only what you picked: [["Style", "Aggressive baseliner"], …]. */
export function playFacts(p: PlayerProfile, now = new Date()): [string, string][] {
  const court = surfaceOf(p);
  const play = playingFor(p, now);
  const facts: [string, string][] = [];
  if (styleWord(p)) facts.push(['Style', styleWord(p)]);
  if (handWord(p)) facts.push(['Plays', handWord(p)]);
  if (backhandWord(p)) facts.push(['Backhand', backhandWord(p).replace(' backhand', '')]);
  if (court) facts.push(['Favourite court', surfaceWord[court].replace(' court', '')]);
  if (play) facts.push(['Playing for', yearsWords(play).replace(/^Playing /, '')]);
  if (fitnessWord(p)) facts.push(['Fitness', fitnessWord(p)]);
  return facts;
}

/** Wins and losses, how many matches had a result, and the share won (0–1), from your totals. */
export function recordOf(user: Pick<User, 'stats'>): { won: number; lost: number; played: number; share: number } {
  const won = Math.max(0, user.stats.matchesWon);
  const lost = lostOf(user.stats);
  const played = won + lost;
  return { won, lost, played, share: played ? won / played : 0 };
}

const tennis = (s: PracticeSession) => s.kind !== 'fitness';
const newest = (a: PracticeSession, b: PracticeSession) => (a.day < b.day ? 1 : a.day > b.day ? -1 : isoOrder(b.createdAt, a.createdAt));

/** Your matches with a result, newest first. A match stopped short has no result and is left out. */
export function lastMatches(sessions: PracticeSession[], me: ID, count = 5): PracticeSession[] {
  return sessions.filter((s) => s.userId === me && s.kind === 'match' && typeof s.won === 'boolean' && s.ended?.how !== 'stopped').sort(newest).slice(0, count);
}

/** Your latest sessions of any kind, newest first. */
export function lastSessions(sessions: PracticeSession[], me: ID, count = 4): PracticeSession[] {
  return sessions.filter((s) => s.userId === me).sort(newest).slice(0, count);
}

/** Tennis this week (the last seven days, today included): how many times, how long, how many days. */
export function thisWeek(sessions: PracticeSession[], me: ID, now = new Date()): { times: number; minutes: number; days: number } {
  const from = previous(localDay(now), 6);
  const mine = sessions.filter((s) => s.userId === me && tennis(s) && s.day >= from);
  return { times: mine.length, minutes: mine.reduce((m, s) => m + s.minutes, 0), days: new Set(mine.map((s) => s.day)).size };
}

/** This week said as one sentence: "You played 3 times this week, 4h 30m in all." */
export function weekSentence(w: { times: number; minutes: number }): string {
  if (!w.times) return 'No tennis logged this week yet.';
  return `You played ${w.times === 1 ? 'once' : `${w.times} times`} this week, ${shortLength(w.minutes)} in all.`;
}

/** Hours of tennis in each of the last `count` months, oldest first: { key: "2026-12", label: "Dec", minutes }. */
export function monthHours(sessions: PracticeSession[], me: ID, count = 6, now = new Date()): { key: string; label: string; minutes: number; current: boolean }[] {
  const out: { key: string; label: string; minutes: number; current: boolean }[] = [];
  for (let back = count - 1; back >= 0; back--) {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1, 12);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    out.push({ key, label: d.toLocaleDateString(undefined, { month: 'short' }), minutes: 0, current: back === 0 });
  }
  for (const s of sessions) {
    if (s.userId !== me || !tennis(s)) continue;
    const slot = out.find((m) => s.day.startsWith(m.key));
    if (slot) slot.minutes += s.minutes;
  }
  return out;
}

/** This month against last month, in words: "4h more than November", "Same as November", or null with nothing to compare. */
export function monthCompare(months: { label: string; minutes: number }[], now = new Date()): string | null {
  if (months.length < 2) return null;
  const [before, current] = months.slice(-2);
  if (!before.minutes) return null;
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 1, 12).toLocaleDateString(undefined, { month: 'long' });
  const diff = current.minutes - before.minutes;
  if (Math.abs(diff) < 30) return `About the same as ${last}`;
  return `${shortLength(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than ${last} so far`;
}

/** "Today", "Yesterday", "Mon, Dec 14". */
export function whenWord(day: string, now = new Date()): string {
  const today = localDay(now);
  if (day === today) return 'Today';
  if (day === previous(localDay(now))) return 'Yesterday';
  return new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

/** "9 days in a row", or null under two. */
export const streakWords = (days: number) => (days >= 2 ? `${days} days in a row` : null);

export { n as countWords };
