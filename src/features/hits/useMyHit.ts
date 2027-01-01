import { useEffect } from 'react';

import type { HitRequest } from '@/data/types';
import { useApp } from '@/store/AppContext';

/** A hit of yours by id: from the open list, or, once it has left that an hour after its start, from your last two days (asked for when it is in neither). */
export function useMyHit(id: string | undefined): HitRequest | undefined {
  const { hitRequests, myPastHits, currentUserId, actions } = useApp();
  const hit = hitRequests.find((h) => h.id === id) ?? myPastHits.find((h) => h.id === id);
  const ask = !hit && !!id && !!currentUserId;
  useEffect(() => { if (ask) void actions.recentHits(); }, [ask, id]); // eslint-disable-line react-hooks/exhaustive-deps
  return hit;
}
