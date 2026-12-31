import type { ID, Post, PracticeSession } from '@/data/types';
import { held } from '@/features/notifications/held';
import { confirm } from '@/lib/confirm';
import { isSupabaseConfigured } from '@/lib/supabase';
import { isOwnAutoPostOf } from './autoLogSharing';

/*
 * A session that logged itself has a post the app made of it (migration 193). Taking the session off your log, or
 * disconnecting the tracker it came from, deletes that post for good, with everyone's likes and comments: the questions
 * asked first say so, to the people it is true for (sweep Dec 29: they said nothing of it). Read as the question is asked.
 */

/** Whether every post of yours is here to count (the opening load brings only the newest, loadPostsOf the rest; the demo holds them all). */
const allHere = (me?: ID | null) => !isSupabaseConfigured || (!!me && held().ownPostsIn === me);

/** For "Disconnect WHOOP?" and the other trackers: a sentence to put last, or nothing when it made none. */
export function trackerPostsGo(source: string): string {
  const { currentUserId: me, posts = [] } = held();
  const n = posts.filter((p) => p.autoLogged && p.authorId === me && p.session?.source === source).length;
  if (!allHere(me)) return ' Any posts it made for you go too, for good, with their likes and comments.';
  if (!n) return '';
  return n === 1 ? ' The post it made for you goes too, for good, with its likes and comments.' : ` The ${n} posts it made for you go too, for good, with their likes and comments.`;
}

/** For one session: its post, when the app made one. Logged by hand, or posted by you: your post stays, so nothing. */
export function sessionPostGoes(s: Pick<PracticeSession, 'id' | 'activityId' | 'autoLogged'>): string {
  if (!s.autoLogged) return '';
  const { currentUserId: me, posts = [] } = held();
  if (posts.some((p) => isOwnAutoPostOf(p, me, s.activityId, s.id))) return ' Its post goes too, with its likes and comments.';
  const isMine = (p: Post) => p.authorId === me && !!p.session && ((!!s.activityId && p.session.activityId === s.activityId) || p.session.sessionId === s.id);
  return allHere(me) || posts.some(isMine) ? '' : ' If CourtSide made a post of it, that goes too, with its likes and comments.';
}

/** "Remove this session?", the same wherever one can be taken off your log. One that logged itself never comes back to To do. */
export function askRemoveSession(s: PracticeSession, remove: () => void) {
  confirm({
    title: 'Remove this session?',
    message: `${s.autoLogged ? 'It comes off your streak and totals, and won’t come back.' : 'It comes off your streak and totals.'}${sessionPostGoes(s)}`,
    confirmLabel: 'Remove', destructive: true, onConfirm: remove,
  });
}
