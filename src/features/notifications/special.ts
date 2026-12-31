import type { NotificationKind } from '@/data/types';

/** The line the server puts on the follow an invite makes (migration 68): said in the verb, not again under it. */
export const INVITE_LINE = 'Joined CourtSide from your link';

/**
 * The few alerts that wear the soft tint (Dec 28, owner: "maybe some notifications should be more important than
 * others … maybe like a gradient notification"; picked: "Soft tint maybe save the card for bigger things"). Good news
 * about you or your people that does not come every day:
 *  - your week on court,
 *  - your group's week, when everyone kept their promise (a missed one is a plain row),
 *  - someone in for your hit,
 *  - someone who joined from your link.
 * Likes, follows and anything called off stay plain: with everything special, nothing is.
 */
/** The group's week line (migration 275) when everyone played their days, rather than when someone missed. */
const KEPT = /weeks in a row$|kept their promise$/;

/** The order they lead the New section in: your week, your group's, then the rest. 0 is not special. */
export function specialRank(kind: NotificationKind, preview: string | undefined): number {
  if (!isSpecial(kind, preview)) return 0;
  return kind === 'weekly-recap' ? 3 : kind === 'group-recap' ? 2 : 1;
}

export function isSpecial(kind: NotificationKind, preview: string | undefined): boolean {
  if (kind === 'weekly-recap' || kind === 'hit-join') return true;
  if (kind === 'group-recap') return KEPT.test(preview ?? '');
  return (kind === 'follow' || kind === 'follow-request') && preview === INVITE_LINE;
}
