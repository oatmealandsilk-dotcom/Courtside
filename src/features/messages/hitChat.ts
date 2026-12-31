import type { Conversation, HitRequest } from '@/data/types';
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

/** "Today 9:00am at Alder Park": what a hit's chat is called in a list, the same in the inbox and in New message. */
export function hitChatName(c: Conversation, hit: ChatHit): string {
  const place = c.title?.replace(/^Hit · /, '');
  const when = hit.place ? hitWhenHere({ startsAt: hit.startsAt, place: hit.place }) : hitWhen(hit.startsAt);
  return place ? `${when} at ${place}` : when;
}
