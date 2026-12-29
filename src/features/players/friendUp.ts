import type { ID, LastSeen } from '@/data/types';
import { checkInEnds } from '@/features/players/checkIn';
import { milesBetween } from '@/features/players/geo';
import type { LatLng } from '@/features/players/positions';

/** A friend this near keeps the same clock as you. */
const SAME_CLOCK_MILES = 150;

/**
 * A friend's row with when their Up to hit is over, at the latest. The server's own time when it sends one; else worked
 * out from when they tapped (checkInEnds: 10pm, or 2 hours when they tapped at 8pm or later). That is 10pm where they
 * are, so only for a friend about where you are (`here`). For anyone further off, or who hides their activity (their row
 * says no time), none is said, and the row lasts until the next load leaves it out.
 */
export function withFriendEnd(row: LastSeen, here: LatLng | null): LastSeen {
  if (!row.mutual || row.until || !row.seenAt || !here || milesBetween(here, row) > SAME_CLOCK_MILES) return row;
  const at = new Date(row.seenAt);
  return Number.isFinite(at.getTime()) ? { ...row, until: checkInEnds(at).toISOString() } : row;
}

/** When a friend's Up to hit is over (withFriendEnd). Null when it isn't known. */
export const friendUpEnds = (row: LastSeen): string | null => (row.mutual && row.until) || null;

/** A friend's row this phone still holds from earlier, whose Up to hit has ended since. */
export const friendUpOver = (row: LastSeen, now = Date.now()): boolean => {
  const ends = friendUpEnds(row);
  return !!ends && Date.parse(ends) <= now;
};

/**
 * A friend (you follow each other) who tapped Up to hit: the server sends a friend's row only while that runs, and
 * marks it `mutual` (map_players). So the mark alone says they are up, which is what the
 * button promises them. Nobody else is ever marked, and the teen rules are the server's.
 *
 * Only until it has run out (friendUpEnds): a row this phone still holds from earlier is over by then. And only while
 * you still follow them here: an unfollow ends it before the next load. Says nothing about where they are.
 */
export function friendUp(row: LastSeen | undefined, followingIds: ID[], now = Date.now()): boolean {
  return !!row?.mutual && followingIds.includes(row.userId) && !friendUpOver(row, now);
}
