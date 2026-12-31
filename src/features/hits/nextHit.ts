import type { Conversation, FeedGroup, HitRequest, ID, Message } from '@/data/types';
import { isAnytime } from './anytime';

/** When a hit comes off the pages: an hour after it starts, or, one set for Anytime, as its day ends. */
export const hitEnds = (h: Pick<HitRequest, 'startsAt'>) => Date.parse(h.startsAt) + (isAnytime(h.startsAt) ? 0 : 3_600_000);
/** Still ahead, or started within the hour (one set for Anytime until its day ends), and not called off. */
export const ahead = (h: HitRequest, now = Date.now()) => !h.cancelled && hitEnds(h) > now;
const soonest = (hits: HitRequest[]) => hits.reduce<HitRequest | undefined>((a, b) => (!a || b.startsAt < a.startsAt ? b : a), undefined);

/** A chat's next hit: the one it is the chat of, else the soonest one sent in it that you can still see. */
export function nextHitIn(chat: Pick<Conversation, 'id'>, thread: Message[], hits: HitRequest[], now = Date.now()): HitRequest | undefined {
  const own = hits.find((h) => h.conversationId === chat.id && ahead(h, now));
  if (own) return own;
  const sent = new Set(thread.filter((m) => m.kind === 'hit-request' && m.sharedId && !m.hiddenByWords).map((m) => m.sharedId!));
  return sent.size ? soonest(hits.filter((h) => sent.has(h.id) && ahead(h, now))) : undefined;
}

/**
 * A group's next hit: the one from its chat, else the soonest by someone in it. One of your own, or one only for the
 * people invited, counts only when others in the group are in it or invited: a hit between two of you is not the group's. `visible` says which may show for you:
 * the same rule as Open hits.
 */
export function nextGroupHit(group: Pick<FeedGroup, 'id' | 'members'>, inChat: HitRequest | undefined, hits: HitRequest[], visible: (h: HitRequest) => boolean, me: ID | null, now = Date.now()): HitRequest | undefined {
  if (inChat) return inChat;
  const others = new Set<ID>(group.members.map((m) => m.id).filter((id) => id !== me));
  const theirs = (h: HitRequest) => {
    // For one group alone (migration 280): that group's, and no other's.
    if (h.forGroup) return h.forGroup.id === group.id;
    if (h.authorId !== me && !others.has(h.authorId)) return false;
    if (h.authorId !== me && h.audience !== 'invite_only') return true;
    // Your own invite is the only one you can read on someone else's hit, so a singles hit in a bigger group may be between
    // the two of you: not the group's. Any other is taken as the group's.
    return [...h.joinedIds, ...(h.invitedIds ?? [])].some((id) => id !== h.authorId && (others.has(id) || (id === me && (others.size === 1 || h.format !== 'singles'))));
  };
  return soonest(hits.filter((h) => theirs(h) && ahead(h, now) && visible(h)));
}
