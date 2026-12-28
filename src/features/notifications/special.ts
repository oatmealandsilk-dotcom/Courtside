import type { NotificationKind } from '@/data/types';

/** The line the server puts on the follow an invite makes (migration 68): said in the verb, not again under it. */
export const INVITE_LINE = 'Joined CourtSide from your link';

/**
 * The few alerts that wear the soft tint (Dec 28, owner: "maybe some notifications should be more important than
 * others … maybe like a gradient notification"; picked: "Soft tint maybe save the card for bigger things"). Good news
 * about you or your people that does not come every day:
 *  - your week on court,
 *  - someone in for your hit,
 *  - someone who joined from your link.
 * Likes, follows and anything called off stay plain: with everything special, nothing is.
 */
export function isSpecial(kind: NotificationKind, preview: string | undefined): boolean {
  if (kind === 'weekly-recap' || kind === 'hit-join') return true;
  return (kind === 'follow' || kind === 'follow-request') && preview === INVITE_LINE;
}
