import type { ID, LastSeen } from '@/data/types';
import { checkInEnds } from '@/features/players/checkIn';

/**
 * When a friend's Up to hit is over, at the latest: the server sends their row with no end time, so it is worked out from
 * when they tapped (checkInEnds: 10pm, or 2 hours when they tapped at 8pm or later). Null when they hide their activity:
 * their row says no time, and lasts until the next load leaves it out.
 */
export function friendUpEnds(row: LastSeen): string | null {
  const at = row.mutual && row.seenAt ? new Date(row.seenAt) : null;
  return at && Number.isFinite(at.getTime()) ? checkInEnds(at).toISOString() : null;
}

/**
 * A friend (you follow each other) who tapped Up to hit: the server sends a friend's row only while that runs, and
 * marks it `mutual` (map_players), with no end time of its own. So the mark alone says they are up, which is what the
 * button promises them. Nobody else is ever marked, and the teen rules are the server's.
 *
 * Only until it has run out (friendUpEnds): a row this phone still holds from earlier is over by then. And only while
 * you still follow them here: an unfollow ends it before the next load. Says nothing about where they are.
 */
export function friendUp(row: LastSeen | undefined, followingIds: ID[], now = Date.now()): boolean {
  if (!row?.mutual || !followingIds.includes(row.userId)) return false;
  const ends = friendUpEnds(row);
  return !ends || Date.parse(ends) > now;
}
