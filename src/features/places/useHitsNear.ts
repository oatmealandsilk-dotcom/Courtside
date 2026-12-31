import { useMemo } from 'react';

import type { HitRequest } from '@/data/types';
import { sameCourt } from '@/features/places/court';
import { useHitsClock } from '@/features/hits/useHitsClock';
import { canSeeHitAt, hitSpot, openHits } from '@/features/hits/visible';
import { milesBetween } from '@/features/players/geo';
import { useApp } from '@/store/AppContext';
import { isoOrder } from '@/lib/isoOrder';

/** An open hit at another court near this one, with how far it is from this court. */
export interface HitNear { hit: HitRequest; spot: { id?: string; name: string; lat: number; lng: number }; miles: number }

/**
 * The open hits at other courts within `reach` miles of a court (the court card's "Near this court", COURT_SHEET_LOOK),
 * with the same filters as Find Players and the court's own list (useCourtHits): called off, past, blocked, muted, the
 * teen rule. A hit with no court yet ("Flexible") has no spot, so it is never here. Nearest first; on a tie, soonest.
 */
export function useHitsNear(place: { id?: string; lat: number; lng: number } | null, reach = 5): HitNear[] {
  const { hitRequests, users, followingIds, currentUserId, blockedIds, mutedIds, seeing } = useApp();
  const clock = useHitsClock(hitRequests);
  return useMemo(() => {
    if (!place) return [];
    const usersById = new Map(users.map((u) => [u.id, u]));
    const seen = openHits(hitRequests, { blockedIds, mutedIds }).filter((h) => canSeeHitAt(h, { usersById, followingIds, currentUserId, seeing }));
    const near: HitNear[] = [];
    for (const hit of seen) {
      const spot = hitSpot(hit);
      if (!spot || sameCourt(spot, place)) continue;
      const miles = milesBetween(place, spot);
      if (miles <= reach) near.push({ hit, spot, miles });
    }
    return near.sort((a, b) => Math.round(a.miles * 10) - Math.round(b.miles * 10) || isoOrder(a.hit.startsAt, b.hit.startsAt));
  }, [hitRequests, users, followingIds, currentUserId, blockedIds, mutedIds, seeing, clock, place?.id, place?.lat, place?.lng, reach]); // eslint-disable-line react-hooks/exhaustive-deps
}
