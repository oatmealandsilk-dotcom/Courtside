import type { Conversation, HitRequest, ID, User } from '@/data/types';
import { hitWhenHere } from '@/features/hits/courtClock';
import { hitWhen } from '@/features/hits/format';

/** What a list of chats needs to know of the hit a chat is for: its day stands in for a picture, its time and place for a name. */
export type ChatHit = Pick<HitRequest, 'startsAt' | 'cancelled'> & Partial<Pick<HitRequest, 'place'>>;

/** The hit this is the chat of (the latest, if it had several); undefined for any other chat. */
export function chatHit(c: Conversation, hits: HitRequest[]): ChatHit | undefined {
  const open = hits.filter((h) => h.conversationId === c.id);
  const its: ChatHit[] = open.length ? open : c.hits ?? [];
  return its.reduce<ChatHit | undefined>((a, b) => (!a || b.startsAt > a.startsAt ? b : a), undefined);
}

/**
 * "Hit with Sam · Today 9:00am": what a hit's chat is called in a list, the same in the inbox and in New message. Who comes
 * first, since that is who you look for (Jan 1: "Today 9:00pm your time at Alder…" ran off the row and named nobody). With
 * nobody else in it yet, its court: "Hit at Alder Park · Today 9:00am".
 */
export function hitChatName(c: Conversation, hit: ChatHit, users: User[], me: ID | null | undefined): string {
  const place = c.title?.replace(/^Hit · /, '');
  const others = c.participantIds.filter((id) => id !== me).map((id) => users.find((u) => u.id === id)?.name.trim().split(/\s+/)[0]).filter(Boolean);
  const who = !others.length ? (place ? `Hit at ${place}` : 'Hit') : others.length === 1 ? `Hit with ${others[0]}` : others.length === 2 ? `Hit with ${others[0]} and ${others[1]}` : `Hit with ${others[0]} and ${others.length - 1} more`;
  // (The court's clock may not be yours: hitWhenHere says so, at the end, where a narrow row can cut it.)
  return `${who} · ${hit.place ? hitWhenHere({ startsAt: hit.startsAt, place: hit.place }) : hitWhen(hit.startsAt)}`;
}
