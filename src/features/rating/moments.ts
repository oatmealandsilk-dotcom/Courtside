import type { Comment, HitRequest, ID, Post, PracticeSession, Story } from '@/data/types';
import { computeStats } from '@/features/practice/stats';

/*
 * The happy moments for the phone's own rating box (useRatePrompt asks,
 * rateApp.ts shows it). Dec 17, owner: "Ask a good moments not forced".
 * Pure, so each moment can be checked on its own: a look at your things now
 * (`rateLook`), and whether something good just happened between two looks
 * (`happyMoment`). Each one counts only when it has just happened, never
 * for what was already there when the app loaded (useRatePrompt waits for
 * that to settle before it compares).
 */

/** A session logged just now, once your log holds this many (the 2nd on). */
export const SESSIONS_NEEDED = 2;
/** Your streak reaching this many days in a row. */
export const STREAK_DAYS = 3;
/** A session, post or Instant made in the last five minutes was made just now, not loaded from before. */
export const FRESH_MS = 5 * 60_000;
/** A comment from the last day that has just come in is news (one from longer ago is old news brought in late). */
export const COMMENT_FRESH_MS = 24 * 3_600_000;
/** No asking in an account's first day. */
export const NEW_ACCOUNT_MS = 24 * 3_600_000;
/** No asking this soon after something went wrong (an error toast, lib/toast `troubleAt`). */
export const TROUBLE_MS = 60_000;

export type HappyMoment = 'session' | 'reaction' | 'join' | 'streak';

/** What a look sees of your things: only ids, counts and when each was made. */
export interface RateLook {
  /** Your sessions: id → when it was made. */
  sessions: Map<ID, number>;
  /** Your posts: id → how many others have liked it. */
  likes: Map<ID, number>;
  /** Others' comments on your posts: id → its post and when it was written. */
  comments: Map<ID, { post: ID; at: number }>;
  /** Your hits (not called off): id → how many others are in it. */
  joins: Map<ID, number>;
  /** Your streak, in days. */
  streak: number;
  /** Everything of yours that keeps a streak going (sessions, posts, Instants): kind and id → when it was made. */
  made: Map<string, number>;
}

export interface RateData {
  sessions: PracticeSession[];
  posts: Post[];
  comments: Comment[];
  stories: Story[];
  hitRequests: HitRequest[];
}

const when = (at: string) => { const t = Date.parse(at); return Number.isFinite(t) ? t : 0; };

/** Your things as they are now. */
export function rateLook(me: ID, data: RateData, now = new Date()): RateLook {
  const mine = data.sessions.filter((s) => s.userId === me);
  // Your posts that count (as before: not archived, taken down or logged on its own by a tracker).
  const posts = data.posts.filter((p) => p.authorId === me && !p.archived && !p.removed && !p.autoLogged);
  const postIds = new Set(posts.map((p) => p.id));
  const made = new Map<string, number>();
  for (const s of mine) made.set(`s:${s.id}`, when(s.createdAt));
  for (const p of data.posts) if (p.authorId === me) made.set(`p:${p.id}`, when(p.createdAt));
  for (const st of data.stories) if (st.authorId === me) made.set(`i:${st.id}`, when(st.createdAt));
  return {
    sessions: new Map(mine.map((s) => [s.id, when(s.createdAt)] as const)),
    likes: new Map(posts.map((p) => [p.id, p.likedBy.filter((id) => id !== me).length] as const)),
    comments: new Map(data.comments
      .filter((c) => postIds.has(c.postId) && c.authorId !== me && !c.removed && !c.hiddenByWords)
      .map((c) => [c.id, { post: c.postId, at: when(c.createdAt) }] as const)),
    joins: new Map(data.hitRequests
      .filter((h) => h.authorId === me && !h.cancelled)
      .map((h) => [h.id, h.joinedIds.filter((id) => id !== me).length + (h.hiddenJoins ?? 0)] as const)),
    streak: computeStats(me, data.sessions, data.posts, data.stories, now).currentStreakDays,
    made,
  };
}

/**
 * Whether something good has just happened between the last look (`was`) and
 * this one, and which:
 *
 * - 'session': a session you just logged, once your log holds 2 or more;
 * - 'reaction': a new like or comment from someone else on one of your posts
 *   (the very first counts), on a post the last look already had;
 * - 'join': someone joining a hit you scheduled, one the last look already had;
 * - 'streak': your streak reaching 3 days, with something you just logged or
 *   posted (never a day turning over, never a load).
 */
export function happyMoment(was: RateLook, now: RateLook, at = Date.now()): HappyMoment | null {
  const fresh = (t: number, within: number) => t > 0 && at - t < within;
  if (now.sessions.size >= SESSIONS_NEEDED && [...now.sessions].some(([id, t]) => !was.sessions.has(id) && fresh(t, FRESH_MS))) return 'session';
  if (now.streak >= STREAK_DAYS && was.streak < STREAK_DAYS && [...now.made].some(([key, t]) => !was.made.has(key) && fresh(t, FRESH_MS))) return 'streak';
  if ([...now.likes].some(([id, n]) => was.likes.has(id) && n > (was.likes.get(id) ?? 0))) return 'reaction';
  if ([...now.comments].some(([id, c]) => !was.comments.has(id) && was.likes.has(c.post) && fresh(c.at, COMMENT_FRESH_MS))) return 'reaction';
  if ([...now.joins].some(([id, n]) => was.joins.has(id) && n > (was.joins.get(id) ?? 0))) return 'join';
  return null;
}

/** An account made in the last day is never asked. One with no time it was made is treated as new. */
export function newAccount(joinedAt: string | undefined, at = Date.now()): boolean {
  const t = joinedAt ? Date.parse(joinedAt) : NaN;
  return !Number.isFinite(t) || at - t < NEW_ACCOUNT_MS;
}

/** Something went wrong (an error toast) a moment ago. */
export function troubledLately(troubleAt: number, at = Date.now()): boolean {
  return troubleAt > 0 && at - troubleAt < TROUBLE_MS;
}
