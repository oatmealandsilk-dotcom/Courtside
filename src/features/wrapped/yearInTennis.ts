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
  /** Each month, January first: the days with tennis in them, and the hours on court. */
  months: { days: number; hours: number }[];
  /** The photos the year is told with, first to last, twelve at most (picked). */
  photos: YearPhoto[];
}

/** One of your own photos (a clip's cover is one too), and the words that stand with it. */
export interface YearPhoto { post: Post; uri: string; /** 0 to 11. */ month: number; day: string }

const MOST = 12;
/** With photos in fewer months than this, the best of them all are shown rather than one a month. */
const MONTHS_ENOUGH = 4;

/** The most-liked photo of each month; from only a few months, the most-liked of them all. In the order they were taken. */
function picked(posts: Post[]): YearPhoto[] {
  const all = posts.flatMap((post): YearPhoto[] => {
    // What was shared to one group only stays there: these go on the picture you share.
    if (post.groupId) return [];
    const uri = post.videoUrl || post.kind === 'clip' ? post.thumbnailUrl : post.imageUrl || post.thumbnailUrl;
    return uri ? [{ post, uri, month: new Date(post.createdAt).getMonth(), day: localDay(post.createdAt) }] : [];
  }).sort((a, b) => b.post.likedBy.length - a.post.likedBy.length || a.post.createdAt.localeCompare(b.post.createdAt));
  const best = all.filter((p, i) => all.findIndex((q) => q.month === p.month) === i);
  return (best.length >= MONTHS_ENOUGH ? best : all.slice(0, MOST)).sort((a, b) => a.post.createdAt.localeCompare(b.post.createdAt));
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
  let longest = 0;
  let run = 0;
  let before = '';
  for (const d of days) {
    const prev = new Date(`${d}T12:00:00`);
    prev.setDate(prev.getDate() - 1);
    run = before === localDay(prev) ? run + 1 : 1;
    longest = Math.max(longest, run);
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
    longestStreak: longest,
    months: Array.from({ length: 12 }, (_, m) => {
      const inMonth = (d: string) => Number(d.slice(5, 7)) - 1 === m;
      return { days: days.filter(inMonth).length, hours: Math.round(onCourt.filter((x) => inMonth(x.day)).reduce((sum, x) => sum + x.minutes, 0) / 60) };
    }),
    photos: picked(posts),
    partners: [...partnerDays].map(([id, on]) => ({ id, days: on.size })).sort((a, b) => b.days - a.days).slice(0, 3),
  };
}
