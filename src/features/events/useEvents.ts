import { useMemo } from 'react';

import { useHitsClock } from '@/features/hits/useHitsClock';
import { inListOrder, nearAndFurther, type ListedHit } from '@/features/hits/listed';
import { canSeeHitAt, openHits } from '@/features/hits/visible';
import { useMyLessons } from '@/features/lessons/useLessons';
import { IN_TOWN_MILES, measureFrom } from '@/features/players/mapModel';
import { useMyCity } from '@/features/players/useMyCity';
import { useTeamPractices } from '@/features/teamPractice/useTeamPractices';
import { byId } from '@/store/byId';
import { useApp } from '@/store/AppContext';
import { isEventHit, yourEvents } from './model';

/** Everything the tab lists: yours to run, yours to go to, and the events near you that you are not in (Community's own rules for who sees what). */
export function useEvents() {
  const { hitRequests, users, currentUser, currentUserId: me, feedGroups, lastSeen, followingIds, blockedIds, mutedIds, seeing, detectedCoords, locationEnabled } = useApp();
  const { practices } = useTeamPractices();
  const { lessons } = useMyLessons();
  const { city } = useMyCity(currentUser);
  const clock = useHitsClock(hitRequests);
  const mine = useMemo(() => yourEvents({
    hits: hitRequests, practices: Array.isArray(practices) ? practices : [], lessons: Array.isArray(lessons) ? lessons : [], users, me,
    groupName: (id) => feedGroups.find((g) => g.id === id)?.name,
  }), [hitRequests, practices, lessons, users, feedGroups, me, clock]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = me ? lastSeen[me] : undefined;
  const spot = locationEnabled && detectedCoords ? detectedCoords : last?.lat !== undefined && last.lng !== undefined ? { lat: last.lat, lng: last.lng } : null;
  const from = measureFrom(spot, city);
  const near: ListedHit[] = useMemo(() => {
    const usersById = byId(users);
    const seen = openHits(hitRequests, { blockedIds, mutedIds }).filter((h) => isEventHit(h) && h.authorId !== me && !(me && h.joinedIds.includes(me)) && canSeeHitAt(h, { usersById, followingIds, currentUserId: me, seeing }));
    return inListOrder(nearAndFurther(seen, { from, users, lastSeen, me, myTown: currentUser?.location, followingIds, townMiles: IN_TOWN_MILES }), me).listed;
  }, [hitRequests, users, blockedIds, mutedIds, followingIds, me, seeing, from?.lat, from?.lng, lastSeen, currentUser?.location, clock]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...mine, near };
}
