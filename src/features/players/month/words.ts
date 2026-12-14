import type { DailyHealth, DetectedActivity, Integration, PlayerGoal, PlayerProfile, PracticeSession, SessionTag, TournamentEntry } from '@/data/types';
import { KIND_LABEL, activityTitle } from '@/features/activity/format';
import { scoreText } from '@/features/activity/score';
import { andList, type PersonWord } from '@/features/activity/sessionTags';
import { workoutName } from '@/features/activity/workouts';
import { localDay } from '@/features/practice/stats';
import { daysUntil, shortLength, tournamentName } from '@/features/players/tennisProfile';
import { WEEKS_SHOWN, addDays, lookOf, waits, type DayCounts, type DayThings } from './month';

/*
 * What the Tennis profile says, as plain words: short, sentence case, the person first ("You beat Mira"), and never a
 * zero. Nothing here draws.
 */

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const date = (day: string) => new Date(`${day}T12:00:00`);

/** "Sunday, December 13", with the year only when it is another one. */
export function dayName(day: string, today: string): string {
  return date(day).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) });
}
/** "November 4", with the year only when it is another one. */
const dayShort = (day: string, today: string) => date(day).toLocaleDateString(undefined, { month: 'long', day: 'numeric', ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) });
/** "Nov", over the first day shown and each first of a month. */
export const monthShort = (day: string) => date(day).toLocaleDateString(undefined, { month: 'short' });
/** "December", or "December 2025" in another year. */
export function monthName(key: string, today: string): string {
  return date(`${key}-01`).toLocaleDateString(undefined, key.slice(0, 4) === today.slice(0, 4) ? { month: 'long' } : { month: 'long', year: 'numeric' });
}

/** "10 days on court", "1 day on court"; with none to count, no number at all. */
export const daysTitle = (c: DayCounts) => (c.days ? `${n(c.days, 'day')} on court` : 'Your days on court');

export type KeyMark = 'won' | 'lost' | 'court' | 'gym';
/** The line under the title: what the weeks hold, each part with its mark, whatever is none left out. */
export interface KeyPart { mark?: KeyMark; text: string }
const SPAN: Record<number, string> = { 2: 'Last two weeks', 3: 'Last three weeks', 4: 'Last four weeks' };
export function countParts(c: DayCounts): KeyPart[] {
  return [
    ...(c.won ? [{ mark: 'won' as const, text: `${c.won} won` }] : []),
    ...(c.lost ? [{ mark: 'lost' as const, text: `${c.lost} lost` }] : []),
    ...(c.practices ? [{ mark: 'court' as const, text: n(c.practices, 'practice') }] : []),
    // Matches nobody won are said only when there is no result to lead with: never a practice, never a loss.
    ...(c.open && !c.won && !c.lost ? [{ mark: 'court' as const, text: n(c.open, 'match', 'matches') }] : []),
  ];
}
export function keyParts(c: DayCounts, weeks: number, lastDay: string | undefined, today: string): KeyPart[] {
  if (!c.days) {
    // Back after a break: when it was, never "0 days".
    // Only the gym in these weeks: the line says what its grey marks are, instead of reading as if nothing counted.
    const gym: KeyPart[] = c.gym ? [{ mark: 'gym', text: n(c.gym, 'workout') }] : [];
    if (!lastDay && gym.length) return [{ text: SPAN[weeks] ?? SPAN[WEEKS_SHOWN] }, ...gym];
    return [{ text: lastDay ? `You last played ${dayShort(lastDay, today)}` : 'The days you play fill in here.' }, ...gym];
  }
  // A first day or two: what the page is for says more than a count of one.
  if (weeks < WEEKS_SHOWN && c.days === 1) return [{ text: 'The days you play fill in here.' }];
  return [{ text: SPAN[weeks] ?? SPAN[WEEKS_SHOWN] }, ...countParts(c)];
}

/* --------------------------------- a session --------------------------------- */

/** Who was across the net and who was beside you, by the names your own log shows. */
export interface Who { vs: string[]; with: string[] }
export const whoFrom = (p: { vs: PersonWord[]; with: PersonWord[] } | null): Who => ({ vs: p?.vs.map((w) => w.name) ?? [], with: p?.with.map((w) => w.name) ?? [] });

/** "You beat Mira", "You and Dev lost to June and Sam", "Practice with Mira", "Run". */
export function sessionTitle(s: Pick<PracticeSession, 'kind' | 'won' | 'ended' | 'workout'>, who: Who): string {
  if (s.kind === 'fitness') return s.workout ? workoutName(s.workout) : KIND_LABEL.fitness;
  if (s.kind !== 'match') return who.with.length ? `${KIND_LABEL[s.kind]} with ${andList(who.with)}` : KIND_LABEL[s.kind];
  const us = who.with.length ? `You and ${andList(who.with)}` : 'You';
  const them = andList(who.vs);
  const told = s.ended?.how === 'stopped' ? undefined : s.won;
  if (told === true) return them ? `${us} beat ${them}` : `${us} won`;
  if (told === false) return them ? `${us} lost to ${them}` : `${us} lost`;
  return them ? `${us} played ${them}` : who.with.length ? `Match with ${andList(who.with)}` : KIND_LABEL.match;
}

/** "7–6(5) 3–6 (10–7)"; a match one side retired from ends "ret.", one that was stopped "unfinished". */
export function sessionScore(s: Pick<PracticeSession, 'sets' | 'ended' | 'kind'>): string {
  const score = scoreText(s.sets);
  const end = s.kind !== 'match' || !s.ended ? '' : s.ended.how === 'retired' ? 'ret.' : 'unfinished';
  return score ? [score, end].filter(Boolean).join(end === 'ret.' ? ' ' : ', ') : end ? 'Unfinished' : '';
}

/** A tracker's session not logged yet: "Tennis", "Run". */
export const waitingTitle = (a: DetectedActivity) => activityTitle(a);

/* ------------------------------------ rows ------------------------------------ */

/** What still waits from before the weeks shown: "Sam tagged you", "Tennis to log", each with its day, or how many there are. `first`: a player's first name. */
export function olderWords(days: DayThings[], today: string, first: (id: string) => string): { name: string; value: string } | null {
  const tags = days.flatMap((d) => d.tags);
  const found = days.flatMap((d) => d.waiting);
  const many = tags.length + found.length;
  if (!many) return null;
  if (many > 1) return { name: 'To do', value: `${many} from earlier` };
  return { name: tags.length ? `${first(tags[0].taggerId)} tagged you` : `${waitingTitle(found[0])} to log`, value: dayShort(days[0].day, today) };
}

/**
 * Health's value: your recovery while it is from today or yesterday, else last night's sleep, else the name of what is
 * connected, else the ask. A reading from an earlier day is never shown as today's.
 */
export function healthValue(latest: DailyHealth | undefined, integrations: Integration[], now = new Date()): string {
  const day = latest ? (latest.date.length > 10 ? localDay(latest.date) : latest.date) : '';
  if (latest && day >= addDays(localDay(now), -1)) {
    if (latest.recovery) return `${latest.recovery}% recovery`;
    if (latest.sleepHours) return `${shortLength(Math.round(latest.sleepHours * 60))} of sleep`;
  }
  const on = integrations.find((i) => i.connected && i.category === 'wearable') ?? integrations.find((i) => i.connected && i.category === 'activity' && i.readsWorkouts);
  return on ? on.label : 'Connect a tracker';
}

/** "today", "tomorrow", "in 26 days". */
export const inDays = (iso: string, now = new Date()) => { const d = daysUntil(iso, now); return d <= 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`; };

/** The next tournament: its name and when. `short` is when alone, for a name too long for the row (it is one tap away). */
export function tournamentValue(next: TournamentEntry | undefined, now = new Date()): { text: string; short?: string } {
  if (!next) return { text: 'Add one' };
  const when = inDays(next.startsAt, now);
  return { text: `${tournamentName(next.name)}, ${when}`, short: `${when[0].toUpperCase()}${when.slice(1)}` };
}

/** About how wide words are in the phone's own font at a row's size, a touch over rather than under: known before anything is drawn, so a row is right on its first frame. */
export function roughWidth(text: string, size: number): number {
  let em = 0;
  for (const c of text) em += /[iljI.,'’:;|! ]/.test(c) ? 0.23 : /[ftr-]/.test(c) ? 0.33 : /[mwMW]/.test(c) ? 0.86 : /[A-Z]/.test(c) ? 0.67 : /\d/.test(c) ? 0.6 : 0.54;
  return em * size * 1.07;
}

export function goalsValue(goals: PlayerGoal[]): string {
  const open = goals.filter((g) => !g.done).length;
  return open ? `${open} in progress` : goals.length ? `${goals.length} done` : 'Set one';
}

export const gearValue = (g: PlayerProfile['gear']) => g?.racket?.trim() || g?.strings?.trim() || g?.shoes?.trim() || 'Add your racket';

/** How long until a goal's date: "75 days left", "2 months left", "date passed". */
export function goalLeft(iso: string, now = new Date()): string {
  const d = daysUntil(iso, now);
  if (d < 0) return 'date passed';
  if (d === 0) return 'due today';
  if (d === 1) return '1 day left';
  return d < 60 ? `${d} days left` : `${Math.floor(d / 30)} months left`;
}

/* --------------------------------- said aloud --------------------------------- */

/** A day's cell for a screen reader: "Saturday, December 12. Practice. Something to answer." */
export function daySpoken({ day, today, things, photo, titles }: { day: string; today: string; things: DayThings | undefined; photo: boolean; /** Each session in words, the latest first. */ titles: string[] }): string {
  const name = `${day === today ? 'Today, ' : ''}${dayName(day, today)}`;
  const tags: SessionTag[] = things?.tags ?? [];
  const wait = !waits(things) ? '' : tags.length ? `${tags.length === 1 ? 'A tag' : `${tags.length} tags`} to answer` : 'A session to log';
  return [name, lookOf(things) ? titles.join('. ') : things && waits(things) ? '' : 'Nothing logged', photo ? 'With a photo' : '', wait].filter(Boolean).join('. ');
}
