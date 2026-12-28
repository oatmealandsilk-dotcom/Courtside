import type { Conversation, HitRequest } from '@/data/types';
import { isGroupChat, isMuted } from '@/features/messages/groupRules';
import { hitEnd } from './followUp';

/*
 * Every hit makes a group chat of its own, so they pile up (Dec 27, owner: "the hits groupchats should be archived after
 * the hits after a day"). A day after its hit, a hit's chat leaves the main Messages list for "Past hits". Nothing is
 * stored: it is worked out from the hit's time each time the list is drawn, so a hit moved to another day is right too.
 */

const DAY_MS = 86_400_000;

/**
 * A hit's chat to put away: its hit ended (or was called off) and nobody has written for a day (`lastAt`: its newest
 * message). So a chat still going stays, and a new message brings one back. One you pinned stays, and so does one with
 * something you have not read, so the unread badge never counts a chat the main list does not show.
 */
export function isPastHitChat(c: Conversation, hits: HitRequest[], lastAt = c.updatedAt, now = Date.now()): boolean {
  if (!isGroupChat(c) || c.pinnedAt || now - Date.parse(lastAt) < DAY_MS) return false;
  if ((c.unreadCount > 0 || c.markedUnread) && !isMuted(c)) return false;
  // The open-hits list is the freshest word on a hit; it lets one go an hour after it starts, and the chat's own copy stays.
  const open = hits.filter((h) => h.conversationId === c.id);
  const its = open.length ? open : c.hits ?? [];
  return its.length > 0 && its.every((h) => h.cancelled || now - hitEnd(h) >= DAY_MS);
}
