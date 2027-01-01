import type { User } from '@/data/types';
import { notKnownAdult } from '@/features/players/age';

/** Lessons are booked by adults (the server's rule too): what a teen, or someone whose age isn't known, is told in place of the times. A teen's parent books from their own account. */
export function barredWords(me: User | null | undefined, isGuest: boolean): string | null {
  if (isGuest || !me || !notKnownAdult(me)) return null;
  return me.ageGroup === 'teen' ? 'Lessons are booked by someone 18 or over. A parent can book this for you from their own account.' : 'Lessons are booked by someone 18 or over. If that’s you, add your birthday in Settings.';
}
