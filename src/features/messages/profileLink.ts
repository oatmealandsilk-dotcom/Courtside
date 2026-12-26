import type { ID } from '@/data/types';
import { firstLink, isOnlyLink, type FoundLink } from '@/lib/links';

/*
 * A player's profile link in a chat ("Copy link" on Send profile, pasted
 * here): a plain message this app draws as the player's card (ProfileCard),
 * the way a group's link is drawn as its invite (inviteMessage).
 */

const PROFILE_URL = /^https?:\/\/(?:app|share)\.courtsidebase\.com\/user\/([A-Za-z0-9_-]{1,64})\/?(?:[?#].*)?$/i;

/** Whose profile an address is, when it is a CourtSide profile's; otherwise null. */
export const profileInLink = (url: string): ID | null => PROFILE_URL.exec(url)?.[1] ?? null;

/** The words the share sheet puts before a profile's link (profileShareText): the card says it better, so they are not repeated. */
const SHARE_WORDS = /^(?:Come hit with me|Play with .{1,60} \(@[A-Za-z0-9_]{2,24}\)) on CourtSide$/;

/** A message that is only its link's card: a link and nothing else, or a shared profile's own words and link. */
export function cardOnlyLink(body: string): FoundLink | null {
  const only = isOnlyLink(body);
  if (only) return only;
  const link = firstLink(body);
  if (!link || !profileInLink(link.url)) return null;
  const rest = `${body.slice(0, link.start)}${body.slice(link.start + link.text.length)}`.trim();
  return SHARE_WORDS.test(rest) ? link : null;
}

/** A message's words without its link, when the link starts or ends them; one mid-sentence stays, or the sentence would break. */
export function withoutLink(body: string, link: FoundLink): string {
  const before = body.slice(0, link.start).trim();
  const after = body.slice(link.start + link.text.length).trim();
  return before && after ? body : before || after || body;
}
