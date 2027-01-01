import { useMemo } from 'react';

import type { HitRequest } from '@/data/types';
import { useOpenClock } from '@/features/players/useOpenClock';
import { useLetGoCount } from './order';
import { hitOverAt } from './visible';

/**
 * A clock for a list of hits: it moves on as each one is over, and at midnight, and draws nothing in between. Whatever keeps
 * the answer of openHits has it in its list, so a page left open lets a hit go by itself, and its "Today" stays true
 * (sweep Dec 29). It moves on, too, when a hit just joined may go to the head of its list (order's letGoOfPlace).
 */
export const useHitsClock = (hits: readonly Pick<HitRequest, 'startsAt'>[]): number => {
  const clock = useOpenClock(useMemo(() => hits.map(hitOverAt), [hits]));
  return clock + useLetGoCount();
};
