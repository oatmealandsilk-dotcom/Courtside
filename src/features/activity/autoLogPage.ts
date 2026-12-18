import type { Href } from 'expo-router';

import type { DetectedActivity, Post, PracticeSession } from '@/data/types';

/** How long the server keeps a tracker's own record of a session (expire_activities, migration 58). */
const TRACKER_KEPT_MS = 30 * 86_400_000;

/**
 * Where your auto-logged session's card is posted from: the tracker's session while the server still
 * has it, the one in your log after that, null when neither is there. 'list' is Your sessions, for a
 * card that never said which tracker session it came from.
 */
export function autoLogPage(post: Post, sessions: PracticeSession[], activities: DetectedActivity[]): Href | 'list' | null {
  const s = post.session;
  const held = !!s?.activityId && activities.some((a) => a.id === s.activityId);
  // Played that day at the earliest, so the last day before it goes counts as gone: never an empty page.
  const played = Date.parse(s?.day ? `${s.day}T00:00:00` : post.createdAt);
  if (held || Date.now() - played < TRACKER_KEPT_MS) {
    return s?.activityId ? { pathname: '/log-session', params: { activity: s.activityId } } : 'list';
  }
  const logged = sessions.find((x) => x.userId === post.authorId && (x.id === s?.sessionId || (!!s?.activityId && x.activityId === s.activityId)));
  return logged ? { pathname: '/compose', params: { session: logged.id } } : null;
}
