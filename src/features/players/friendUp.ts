import type { ID, LastSeen } from '@/data/types';

/**
 * A friend (you follow each other) who tapped Up to hit: the server sends a friend's row only while that runs, and
 * marks it `mutual` (map_players), with no end time of its own. So the mark alone says they are up, which is what the
 * button promises them. Nobody else is ever marked, and the teen rules are the server's.
 *
 * Only still today's, when it says when they were there: a row this phone has held since yesterday is over. One from
 * the last two hours counts across midnight too, as a late Up to hit lasts (until 10pm, or 2 hours late in the day). And only
 * while you still follow them here: an unfollow ends it before the next load. Says nothing about where they are.
 */
export function friendUp(row: LastSeen | undefined, followingIds: ID[], now = Date.now()): boolean {
  if (!row?.mutual || !followingIds.includes(row.userId)) return false;
  return !row.seenAt || now - Date.parse(row.seenAt) < 2 * 3_600_000 || new Date(row.seenAt).toDateString() === new Date(now).toDateString();
}
