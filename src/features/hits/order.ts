import { useSyncExternalStore } from 'react';

import type { HitRequest, ID } from '@/data/types';
import { spotsFor } from './audience';
import { isoOrder } from '@/lib/isoOrder';

/** Whether this account posted the hit or is in it. */
export const isMyHit = (hit: Pick<HitRequest, 'authorId' | 'joinedIds'>, me: ID | null): boolean =>
  !!me && (hit.authorId === me || hit.joinedIds.includes(me));

/**
 * Hits joined from their card just now: they keep their place in the list while you are looking at it (Dec 28: I'm in no
 * longer opens the chat, so the card must not jump to the top from under the finger that tapped it). Let go once the
 * page is left; from then on they lead the list with your others.
 */
const heldInPlace = new Set<ID>();
export const holdInPlace = (hitId: ID) => { heldInPlace.add(hitId); };
/** Let go of: the lists are put in order again (useHitsClock), or a hit just joined stayed buried among the others until something else changed. */
export const letGoOfPlace = (hitId: ID) => {
  if (!heldInPlace.delete(hitId)) return;
  letGo += 1;
  listeners.forEach((hear) => hear());
};
let letGo = 0;
const listeners = new Set<() => void>();
const listen = (hear: () => void) => { listeners.add(hear); return () => { listeners.delete(hear); }; };
/** Counts the hits let go of: whatever keeps a list in order has it among what it goes by. */
export const useLetGoCount = (): number => useSyncExternalStore(listen, () => letGo, () => letGo);

/** Yours, and so at the head of the list. */
export const leadsList = (hit: HitRequest, me: ID | null): boolean => isMyHit(hit, me) && !heldInPlace.has(hit.id);

/** Whether there is no spot this account could take (counting the people it is not shown, and spots saved for others). */
export const isHitFull = (hit: HitRequest, me: ID | null): boolean => spotsFor(hit, me) <= 0;

/**
 * The order a list of hit cards is shown in (Oct 7, audit items 18 and 19):
 * the ones you posted or are in first, soonest first, so your own plans are
 * never buried; then the ones you could still join; then the full ones,
 * which can only be looked at. Inside the last two, the order they came in
 * (near first, soonest first) is kept. Only the order changes: which hits
 * show is decided before this, by the same rules as always.
 */
export function hitListOrder<T>(items: T[], hitOf: (item: T) => HitRequest, me: ID | null): T[] {
  const mine: T[] = [];
  const open: T[] = [];
  const full: T[] = [];
  for (const item of items) {
    const hit = hitOf(item);
    (leadsList(hit, me) ? mine : isHitFull(hit, me) && !heldInPlace.has(hit.id) ? full : open).push(item);
  }
  mine.sort((a, b) => isoOrder(hitOf(a).startsAt, hitOf(b).startsAt));
  return [...mine, ...open, ...full];
}
