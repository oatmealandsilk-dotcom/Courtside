import type { DetectedActivity, ID, PracticeSession, Post, SessionDetail } from '@/data/types';
import { localDay } from '@/features/practice/stats';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';
import { isOwnAutoPostOf } from './autoLogSharing';
import type { TennisFlags } from './flags';
import { ATTACH_DAYS, postOf, postedIndex, sourceOn, statsOf, type SessionPick } from './recent';

/*
 * Photos on the sessions that logged themselves, found again later (owner, Dec 17: "When I go to sessions there
 * should be my auto logged stuff where I can post pictures too", "Right now it's hard to find auto logged sessions
 * to add photos if you miss the initial noti").
 *
 *  - Your own Profile → Activity: each session the server logged for you (migration 185) that you have not posted
 *    yet sits among your sessions at its time, its tile saying "Add photos"; a tap opens New post for it, as Your
 *    sessions' button does. Its server-made card (migration 193), if the app holds it, is that same tile, never a
 *    second one. Only you see these: anyone else's view of your profile is unchanged. Once posted, your post is the tile.
 *    The newest AUTO_PHOTOS_MAX; more than that, a line above the grid opens Your sessions, where all of them are.
 *  - Your sessions: such a row's button says "Add photos" (not "Post it") and stays for the whole ATTACH_DAYS, the two
 *    weeks a session can still be attached to a post (its tracker's numbers are read for that long), rather than
 *    the hand-made look's 7 days.
 *
 * AUTO_PHOTOS_FOR: 'admins' to try it, then 'everyone'. The demo website (no Supabase) shows it to everyone unless it
 * is 'off'. Undo: 'off', then an update; both places are then exactly as before.
 */
export const AUTO_PHOTOS_FOR = 'admins' as 'off' | 'admins' | 'everyone';

/** The most "Add photos" tiles on Activity at once (three rows); the rest are in Your sessions. */
export const AUTO_PHOTOS_MAX = 9;

/** Whether this account gets them. */
export function useAutoPhotosOn(): boolean {
  const { currentUser } = useApp();
  if (AUTO_PHOTOS_FOR === 'off') return false;
  if (!isSupabaseConfigured || AUTO_PHOTOS_FOR === 'everyone') return true;
  return !!currentUser?.isAdmin;
}

/** One of your sessions that logged itself and is waiting for its photos. */
export type AutoPhoto = {
  key: string;
  /** When it was played to (the tracker's end), where its server-made card sits in time too. */
  createdAt: string;
  session: PracticeSession;
  pick: SessionPick;
  /** What its tile shows: its server-made card's own session, else what posting it would carry. */
  detail: SessionDetail;
  /** Its server-made card, if the app holds it: drawn as this tile instead. */
  autoPostId?: ID;
};

/** New post's params for it: the same ones Your sessions' button uses. */
export const addPhotosParams = (pick: SessionPick): { activity: string } | { session: string } =>
  (pick.type === 'tracker' ? { activity: pick.activity.id } : { session: pick.session.id });

/** Its tracker's session, while the app holds it and its source is on: posting it then carries the tracker's numbers. */
export function trackerOf(s: PracticeSession, activities: DetectedActivity[], flags: TennisFlags): DetectedActivity | undefined {
  const a = s.activityId ? activities.find((x) => x.id === s.activityId) : undefined;
  return a && sourceOn(a, flags) ? a : undefined;
}

/** Your sessions that logged themselves, not posted, still young enough to post (ATTACH_DAYS): newest first. */
export function autoPhotos({ me, sessions, activities, posts, flags, now = Date.now() }: {
  me: ID | null | undefined; sessions: PracticeSession[]; activities: DetectedActivity[]; posts: Post[]; flags: TennisFlags; now?: number;
}): AutoPhoto[] {
  if (!me) return [];
  const firstDay = localDay(now - ATTACH_DAYS * 86_400_000);
  const posted = postedIndex(posts, me);
  const list: AutoPhoto[] = [];
  for (const s of sessions) {
    if (s.userId !== me || !s.autoLogged || s.day < firstDay) continue;
    const activity = trackerOf(s, activities, flags);
    const pick: SessionPick = activity ? { type: 'tracker', activity, session: s } : { type: 'logged', session: s };
    if (postOf(pick, posted)) continue;
    const card = posts.find((p) => isOwnAutoPostOf(p, me, s.activityId, s.id));
    // Its card archived: you took it off your profile, so it stays off (Your sessions still has it).
    if (card?.archived) continue;
    list.push({
      key: `auto-photos:${s.id}`,
      createdAt: card?.createdAt ?? activity?.endedAt ?? s.createdAt,
      session: s,
      pick,
      detail: card?.session ?? statsOf(pick, []),
      autoPostId: card?.id,
    });
  }
  return list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
