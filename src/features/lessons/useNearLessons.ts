import { useEffect, useMemo } from 'react';
import { useIsFocused } from 'expo-router';

import type { Lesson, OpenLesson } from '@/data/types';
import { milesBetween } from '@/features/players/geo';
import type { LatLng } from '@/features/players/positions';
import { useOpenClock } from '@/features/players/useOpenClock';
import { useApp } from '@/store/AppContext';
import { isAhead } from './times';

/** As far as a lesson is offered: a coach is worth a longer drive than a hit, never another city. */
const LESSON_MILES = 30;
/** A booked lesson stands among the open hits from this many days before it. */
const SOON_MS = 7 * 86_400_000;

export interface NearLesson { key: string; open?: OpenLesson; lesson?: Lesson; miles?: number }

/** What the open hits lists show of lessons: yours this week, then coaches near `from` with a free time, soonest first. */
export function useNearLessons(from: LatLng | null): NearLesson[] {
  const { currentUserId, currentUser, users, openLessons, lessons, blockedIds, blockedMeIds, actions } = useApp();
  const focused = useIsFocused();
  useEffect(() => { if (currentUserId && focused) { void actions.loadOpenLessons(); void actions.loadLessons(); } }, [currentUserId, focused]); // eslint-disable-line react-hooks/exhaustive-deps
  // A page left open: one that is over, or a free time gone by, leaves the list by itself.
  const now = useOpenClock(useMemo(() => [...(Array.isArray(lessons) ? lessons.map((l) => l.endsAt) : []), ...(openLessons ?? []).map((o) => o.next[0])], [lessons, openLessons]));
  return useMemo(() => {
    const mine = Array.isArray(lessons) ? lessons.filter((l) => !l.cancelledBy && l.playerId && isAhead(l) && Date.parse(l.startsAt) - Date.now() < SOON_MS) : [];
    const town = currentUser?.location?.trim().toLowerCase();
    const near = (openLessons ?? []).flatMap((o): NearLesson[] => {
      if (blockedIds.includes(o.coachUserId) || blockedMeIds.includes(o.coachUserId) || Date.parse(o.next[0]) <= Date.now()) return [];
      const { lat, lng } = o.place;
      const miles = from && lat !== undefined && lng !== undefined ? milesBetween(from, { lat, lng }) : undefined;
      // A place only typed has no spot: its coach's own town says whether it is near.
      if (miles === undefined ? !town || users.find((u) => u.id === o.coachUserId)?.location?.trim().toLowerCase() !== town : miles > LESSON_MILES) return [];
      return [{ key: `open-${o.coachId}`, open: o, miles }];
    });
    return [...mine.map((l) => ({ key: l.id, lesson: l })), ...near];
  }, [openLessons, lessons, from?.lat, from?.lng, currentUser?.location, users, blockedIds, blockedMeIds, now]); // eslint-disable-line react-hooks/exhaustive-deps
}
