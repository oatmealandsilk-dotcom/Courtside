import { fetchDemotedPosts, fetchFeedScores } from '@/data/api';
import type { FeedScore, ID } from '@/data/types';
import { clearDemoted, demotedAsked, takeDemoted } from '@/features/feed/demoted';
import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * How each post has done in feeds (migration 143), and whether and when you
 * saw it on any phone (migration 150), as last loaded, for rankFeed: kept
 * here rather than in the app's state because nothing on screen shows it; it
 * only orders the feed. Loaded at sign-in alongside everything else, again
 * on a later deal once a minute old, and afresh (`force`) when For you is
 * dealt from the top: a pull, or coming back to the app after a while.
 *
 * The posts an admin pushed to the bottom (migration 152) are asked for in
 * the same breath and kept the same way, in features/feed/demoted.
 */
let scores: Record<ID, FeedScore> = {};
let loadedAt = 0;
let loading: Promise<void> | null = null;
/** Whose answer `scores` is ("whether you saw it" differs per account). */
let owner: string | null = null;

export const feedScores = (): Record<ID, FeedScore> => scores;

/** The posts this phone holds, as the app's state has them: what the numbers are asked for (AppContext says, as it starts). */
let held: () => ID[] = () => [];
export const scoresFor = (posts: () => ID[]) => { held = posts; };

/**
 * Asks again when the last answer is over a minute old, or always with
 * `force` (unless it is no older than `within`: just asked for, for this very deal). Named for another account than the last answer's, that answer is
 * dropped at once and the new one asked for. Never throws: without it the
 * feed ranks from this phone's own record of what you have seen.
 */
export function loadFeedScores({ force = false, userId, within = 0 }: { force?: boolean; userId?: string | null; within?: number } = {}): Promise<void> {
  if (userId !== undefined && userId !== owner) {
    owner = userId;
    scores = {};
    loadedAt = 0;
    loading = null;
    clearDemoted();
  }
  // Signed out (guest mode on the website, Oct 17): both answers are for an account, and the
  // guest feed never holds a pushed-down post anyway (guest_feed, migration 164).
  if (owner === null && isSupabaseConfigured) return Promise.resolve();
  if (loading) return loading;
  if (Date.now() - loadedAt < (force ? within : 60_000)) return Promise.resolve();
  const asker = owner;
  const askedAt = demotedAsked();
  const run = Promise.all([
    fetchFeedScores(held())
      // No answer (offline, a failed call): the last one stays. Swapping it for nothing would put what you
      // saw on another phone back above "You're all caught up" on the next pull.
      .then((next) => { if (owner !== asker || !next) return; scores = next; loadedAt = Date.now(); })
      .catch(() => {}),
    // The same for what is pushed down: no answer keeps the last list.
    fetchDemotedPosts()
      .then((ids) => { if (owner !== asker || !ids) return; takeDemoted(ids, askedAt); })
      .catch(() => {}),
  ])
    .then(() => undefined)
    .finally(() => { if (loading === run) loading = null; });
  loading = run;
  return run;
}
