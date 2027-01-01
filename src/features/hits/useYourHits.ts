import { useMemo } from 'react';

import type { HitRequest } from '@/data/types';
import { useOpenClock } from '@/features/players/useOpenClock';
import { useApp } from '@/store/AppContext';
import { hitOnNow, lateIn, stillOn } from './plays';
import { hitOverAt } from './visible';

/** The hits this account knows of: the open ones, and its own from the last two days, which leave the open list an hour after they start. */
function useKnownHits(): HitRequest[] {
  const { hitRequests, myPastHits } = useApp();
  return useMemo(() => { const open = new Set(hitRequests.map((h) => h.id)); return [...hitRequests, ...myPastHits.filter((h) => !open.has(h.id))]; }, [hitRequests, myPastHits]);
}

const NONE: HitRequest[] = [];
/**
 * Yours that began over an hour ago and nobody has finished yet (Dec 31, Robert: "is every function intuitive and findable"):
 * everyone else's list has let them go, but for the people in one it stays at the head of Community's list, with Finish hit
 * on it, until it is finished or three hours after its start. Never counted as an open hit.
 */
export function useHitsStillOn(): HitRequest[] {
  const { hitPlays, hitPlaysOn, currentUserId, blockedIds } = useApp();
  const known = useKnownHits();
  const mine = useMemo(() => (hitPlaysOn ? known.filter((h) => !blockedIds.includes(h.authorId)) : NONE), [known, hitPlaysOn, blockedIds]);
  const now = useOpenClock(useMemo(() => mine.flatMap((h) => [hitOverAt(h), lateIn(h, 180)]), [mine]));
  return useMemo(() => { const on = stillOn(mine, hitPlays, currentUserId, Math.max(now, Date.now())); return on.length ? on : NONE; }, [mine, hitPlays, currentUserId, now]);
}

/** The hit you are at (or about to be), if there is one: what the Session sheet leads with, and what Start a session starts. */
export function useHitOn(): HitRequest | undefined {
  const { hitPlays, hitPlaysOn, currentUserId } = useApp();
  const known = useKnownHits();
  return hitPlaysOn ? hitOnNow(known, hitPlays, currentUserId) : undefined;
}
