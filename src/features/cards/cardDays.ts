import { useMemo } from 'react';

import type { ID, PracticeSession, Post, Story } from '@/data/types';
import { activeDays, localDay } from '@/features/practice/stats';
import { useApp } from '@/store/AppContext';

/**
 * The days a profile card's picture is drawn from (art B, "Your month"; owner, Dec 15: "Do B"): the player's last 30
 * days, oldest first and today last, each played or not. A window that rolls with the days, so a card is never all
 * but empty on the 1st of a month, and it looks at the same last 30 days as the days-played count.
 */
export const CARD_WINDOW = 30;

export interface CardDays {
  /** The last 30 days, oldest first, today last: true for a day played. */
  played: readonly boolean[];
  /** How many of them were played. */
  count: number;
  /**
   * The streak still alive, as the streak itself counts it (features/practice/stats: it ends today, or yesterday while
   * today has nothing yet): its first and last day as places in `played`, and whether it began before the 30 days.
   */
  run: { from: number; to: number; before: boolean } | null;
}

/** The last 30 days as of `now`, from a set of days played ("2026-12-14", in the phone's own calendar). */
export function cardDaysOf(days: ReadonlySet<string>, now: Date = new Date()): CardDays {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  // Noon of each day, so a clock change never moves one day into the next.
  const day = (back: number) => localDay(new Date(y, m, d - back, 12));
  const played = Array.from({ length: CARD_WINDOW }, (_, i) => days.has(day(CARD_WINDOW - 1 - i)));
  const last = CARD_WINDOW - 1;
  const to = played[last] ? last : played[last - 1] ? last - 1 : -1;
  let run: CardDays['run'] = null;
  if (to >= 0) {
    let from = to;
    while (from > 0 && played[from - 1]) from -= 1;
    run = { from, to, before: from === 0 && days.has(day(CARD_WINDOW)) };
  }
  return { played, count: played.filter(Boolean).length, run };
}

/**
 * The days this viewer may count as played for a player, counted the way the streak counts them (activeDays): a day
 * with a session logged, or a post or an Instant put up.
 *  - Your own card: your whole log, exactly as your own streak counts it.
 *  - Anyone else's: only their posts and Instants already on this phone for you to see. Their sessions never count
 *    (a log is private to its player, migration 39, so a session saved with "Only me" never shows on their card),
 *    nor anything held back for its player alone (a session that logged itself, before they choose who sees it),
 *    put away in their archive, taken down, reported by you, or an Instant gone from the rail.
 */
export function daysSeen(
  userId: ID,
  viewer: ID | null,
  log: { sessions: PracticeSession[]; posts: Post[]; stories: Story[] },
  hidden: ReadonlySet<ID> = new Set(),
  now: Date = new Date(),
): Set<string> {
  if (userId === viewer) return activeDays(userId, log.sessions, log.posts, log.stories);
  const days = new Set<string>();
  for (const p of log.posts) {
    if (p.authorId === userId && !p.autoHeld && !p.archived && !p.removed && !hidden.has(p.id)) days.add(localDay(p.createdAt));
  }
  for (const st of log.stories) {
    const up = !(Date.parse(st.expiresAt) <= now.getTime());
    if (st.authorId === userId && up && !st.archived && !st.removed && !hidden.has(st.id)) days.add(localDay(st.createdAt));
  }
  return days;
}

/**
 * A player's last 30 days for their card, as the person looking at it may see them (daysSeen), from what the app
 * already holds. Nothing for a player blocked either way. The window moves on at midnight.
 */
export function useCardDays(userId: ID | null | undefined): CardDays {
  const { currentUserId, sessions, posts, stories, reportedIds, blockedIds, blockedMeIds } = useApp();
  const today = localDay(new Date());
  return useMemo(() => {
    if (!userId || blockedIds.includes(userId) || blockedMeIds.includes(userId)) return cardDaysOf(new Set());
    return cardDaysOf(daysSeen(userId, currentUserId, { sessions, posts, stories }, new Set(reportedIds)));
    // `today` is here only to turn the window over at midnight.
  }, [userId, currentUserId, sessions, posts, stories, reportedIds, blockedIds, blockedMeIds, today]);
}

/** The picture in words, for a screen reader: "12 days played in the last 30 days". */
export function cardDaysSpoken(days: CardDays): string {
  if (!days.count) return `No days played in the last ${CARD_WINDOW} days`;
  return `${days.count} ${days.count === 1 ? 'day' : 'days'} played in the last ${CARD_WINDOW} days`;
}
