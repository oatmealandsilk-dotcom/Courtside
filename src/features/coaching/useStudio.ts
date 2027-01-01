import type { Coach } from '@/data/types';
import { useMyLessons } from '@/features/lessons/useLessons';
import { useApp } from '@/store/AppContext';
import { usePaidBooking } from './bookings';
import { studioLine, type StudioReach } from './studioSummary';

/** What the studio's steps depend on: whether paid booking is open to you, and your lesson hours. Asked for only by a coach. */
export function useStudioReach(coach: Coach | undefined): StudioReach {
  const { lessonSetup } = useApp();
  const paid = usePaidBooking();
  const { lessons } = useMyLessons(false, !!coach);
  return { paid, hours: lessons === 'off' ? 'off' : lessons === undefined ? undefined : lessonSetup };
}

/** Where your studio stands, for the rows that lead to it; null when you are not a coach. */
export function useStudioLine(coach: Coach | undefined) {
  const { coachingRequests, coachQuestions, currentUserId, lessons } = useApp();
  const reach = useStudioReach(coach);
  return coach ? studioLine(coach, coachingRequests, coachQuestions, currentUserId, reach, Array.isArray(lessons) ? lessons : []) : null;
}
