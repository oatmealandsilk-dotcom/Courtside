import type { HitRequest, ID, Post, PracticeSession, SessionTag, Story } from '@/data/types';
import { activeDays, localDay, matchRecord } from '@/features/practice/stats';

export interface YearInTennis {
  year: number;
  /** Days you logged a session or posted anything. */
  days: number;
  hours: number;
  /** Sessions on court, the ones the hours are from: never the gym. */
  sessions: number;
  clips: number;
  views: number;
  likes: number;
  topPost?: Post;
  matchesPlayed: number;
  matchesWon: number;
  /** A match with no result is played, but neither won nor lost. */
  matchesLost: number;
  longestStreak: number;
  /** The people you played with most, and on how many days: tagged in your posts, in the same hits, or on the same logged sessions. */
  partners: { id: ID; days: number }[];
  /** Each of those days, first to last ("2026-03-14"). */
  played: string[];
  /** The days of the longest streak, first to last. */
  streak: string[];
}

/**
 * The recap is out from 1 December to 15 January, like Spotify's: it names
 * the year it covers, or null outside those weeks.
 */
export function wrappedYear(now = new Date()): number | null {
  const m = now.getMonth();
  if (m === 11) return now.getFullYear();
  if (m === 0 && now.getDate() <= 15) return now.getFullYear() - 1;
  return null;
}

/** Your year in tennis, worked out from what you logged and posted in it. */
export function yearInTennis(me: ID, year: number, data: { sessions: PracticeSession[]; posts: Post[]; stories: Story[]; hitRequests: HitRequest[]; sessionTags?: SessionTag[]; /** Never named: people you blocked. */ leaveOut?: ID[] }, now = Date.now()): YearInTennis {
  const inYear = (at: string) => new Date(at).getFullYear() === year;
  const sessions = data.sessions.filter((s) => s.userId === me && s.day.startsWith(`${year}-`));
  const posts = data.posts.filter((p) => p.authorId === me && !p.archived && inYear(p.createdAt));
  const stories = data.stories.filter((s) => s.authorId === me && inYear(s.createdAt));
  const days = [...activeDays(me, sessions, posts, stories)].filter((d) => d.startsWith(`${year}-`)).sort();

  const onCourt = sessions.filter((s) => s.kind !== 'fitness');

  // The longest run of days in a row with something tennis in it.
  let streak: string[] = [];
  let run: string[] = [];
  let before = '';
  for (const d of days) {
    const prev = new Date(`${d}T12:00:00`);
    prev.setDate(prev.getDate() - 1);
    run = before === localDay(prev) ? [...run, d] : [d];
    if (run.length > streak.length) streak = run;
    before = d;
  }

  // A match you logged and posted is one match: posted scores count only on days with no logged match.
  const loggedMatches = sessions.filter((s) => s.kind === 'match');
  const record = matchRecord(loggedMatches);
  const loggedDays = new Set(loggedMatches.map((s) => s.day));
  const postedMatches = posts.filter((p) => p.match && !loggedDays.has(localDay(p.createdAt)));

  // By the day: a hit you also logged, and posted, is one day with them, not three.
  const partnerDays = new Map<ID, Set<string>>();
  const bump = (id: ID, day: string) => {
    if (id === me || data.leaveOut?.includes(id)) return;
    partnerDays.set(id, (partnerDays.get(id) ?? new Set()).add(day));
  };
  for (const p of posts) p.taggedUserIds?.forEach((id) => bump(id, localDay(p.createdAt)));
  for (const h of data.hitRequests) {
    // Only a hit that has begun: one still ahead has not been played with anyone.
    if (h.cancelled || !inYear(h.startsAt) || Date.parse(h.startsAt) > now) continue;
    const people = [h.authorId, ...h.joinedIds];
    if (people.includes(me)) people.forEach((id) => bump(id, localDay(h.startsAt)));
  }
  // And each session played together this year (sweep Dec 15): a tag on it they accepted, yours of them or theirs of
  // you. Only posts' tags and hits counted, so a partner you logged sessions with every week could be left out.
  for (const t of data.sessionTags ?? []) {
    if (t.status !== 'accepted' || t.dropped || !t.day.startsWith(`${year}-`)) continue;
    if (t.taggerId === me) bump(t.taggedId, t.day);
    else if (t.taggedId === me) bump(t.taggerId, t.day);
  }

  const clips = posts.filter((p) => p.kind === 'clip' || !!p.videoUrl);
  const topPost = [...posts].sort((a, b) => b.likedBy.length - a.likedBy.length)[0];
  return {
    year,
    days: days.length,
    hours: Math.round(onCourt.reduce((sum, s) => sum + s.minutes, 0) / 60),
    sessions: onCourt.length,
    clips: clips.length,
    views: clips.reduce((sum, p) => sum + (p.views ?? 0), 0),
    likes: posts.reduce((sum, p) => sum + p.likedBy.length, 0),
    topPost: topPost && topPost.likedBy.length > 0 ? topPost : undefined,
    matchesPlayed: loggedMatches.length + postedMatches.length,
    matchesWon: record.won + postedMatches.filter((p) => p.match?.won === true).length,
    matchesLost: record.lost + postedMatches.filter((p) => p.match?.won === false).length,
    longestStreak: streak.length,
    streak,
    played: days,
    partners: [...partnerDays].map(([id, on]) => ({ id, days: on.size })).sort((a, b) => b.days - a.days).slice(0, 3),
  };
}
