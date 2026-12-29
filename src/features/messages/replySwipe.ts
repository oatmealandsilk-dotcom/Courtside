/*
 * Swipe a message to the right to answer it, the way WhatsApp, iMessage,
 * Instagram and Telegram all do: the bubble follows the finger, a reply
 * arrow fades in behind it, and past REPLY_AT a light tap says letting go
 * will reply. The phone (SwipeReply.tsx) and the browser (SwipeReply.web.tsx)
 * share these numbers so the two feel the same.
 *
 * Only a drag that starts on the message itself answers it. One that starts
 * beside it, on the empty part of its line, is the page's: it closes the
 * chat, as Instagram's does (Dec 28, Robert: "It should take you out of chat
 * like instagram"; PageSwipeBack).
 */
import { createContext } from 'react';

import type { Spot } from './timeSwipe';

/** A row tells the swipe round it where its message sits in the line (MessageTimes measures it). */
export const MessageSpotContext = createContext<((spot: Spot) => void) | null>(null);

/** A finger this close beside a message still counts as on it, so a one-word message is easy to catch. */
const NEAR = 10;

/** Whether a finger `x` along the line went down on the message (yes while its place is not known yet). */
export function onMessage(x: number, left: number, width: number): boolean {
  'worklet';
  return width <= 0 || (x >= left - NEAR && x <= left + width + NEAR);
}

/** How far the message must travel before letting go replies. */
export const REPLY_AT = 64;

/** Past that, the message moves ever more slowly, and never further than this. */
export const REPLY_MAX = 96;

/** A drag that starts this close to the screen's left edge is the page's own Back swipe, never a reply. */
export const EDGE = 28;

/** How far a finger travels sideways before the swipe takes it (past a tap's wobble, as the times' swipe). */
export const REPLY_SLOP = 10;

/** Finger travel to how far the message moves: one for one up to REPLY_AT, then stiffer, up to REPLY_MAX. */
export function replyTravel(dx: number): number {
  'worklet';
  if (dx <= 0) return 0;
  if (dx <= REPLY_AT) return dx;
  const over = dx - REPLY_AT;
  const room = REPLY_MAX - REPLY_AT;
  return REPLY_AT + room * Math.tanh(over / (room * 1.6));
}

/** How clearly the arrow shows at a distance: from nothing to all there just as letting go would reply. */
export function arrowShow(x: number): number {
  'worklet';
  return Math.min(1, Math.max(0, (x - 12) / (REPLY_AT - 12)));
}
