import { flameStage } from './flameColor';
import type { ID, Post, PracticeSession, Story } from '@/data/types';
import { ownPhotos, type OwnPhoto } from '@/features/posts/ownPhoto';
import { activeDays, computeStats, localDay } from '@/features/practice/stats';

export interface Streak {
  days: number;
  /** Today is in it: the flame is lit. */
  today: boolean;
  best: number;
  photo?: OwnPhoto;
}

/** The photo in the flame: the newest of today's, or else your newest. The one place that picks it. */
const flamePhoto = (me: ID, posts: Post[]): OwnPhoto | undefined => ownPhotos(me, posts)[0];

export function streakNow(me: ID, sessions: PracticeSession[], posts: Post[], stories: Story[], now = new Date()): Streak {
  const stats = computeStats(me, sessions, posts, stories, now);
  return { days: stats.currentStreakDays, today: activeDays(me, sessions, posts, stories).has(localDay(now)), best: stats.longestStreakDays, photo: flamePhoto(me, posts) };
}

/** The color the next day brings, when it brings one. */
const NAMES = { clay: '', blue: 'blue', purple: 'purple', gold: 'golden' } as const;
const turns = (days: number) => (days > 1 && flameStage(days) !== flameStage(days - 1) ? NAMES[flameStage(days)] : '');

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
/** "Nine", and a figure from thirteen on. */
export const inWords = (n: number) => WORDS[n] ?? n.toLocaleString('en-US');

export const streakTitle = (days: number) => (days === 0 ? 'Light your flame' : `${inWords(days)} ${days === 1 ? 'day' : 'days'} going`);

export function streakLine({ days, today, best }: Streak): string {
  if (!days) return 'Play today to start a streak.';
  if (!today && turns(days + 1)) return `Play today to turn your flame ${turns(days + 1)}.`;
  if (today && turns(days)) return `Your flame just turned ${turns(days)}.`;
  if (!today) return `Play today to make it ${inWords(days + 1).toLowerCase()}.`;
  if (days < best) return `Your best is ${inWords(best).toLowerCase()}.`;
  return days === 1 ? 'Play tomorrow to make it two.' : 'Your best yet.';
}
