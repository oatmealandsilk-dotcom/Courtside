import type { User } from '@/data/types';
import { ageUnknown, notKnownAdult } from '@/features/players/age';

/** Who sees your photo bank with its switch on, as the start of a sentence (the database's own rule, migration 312). */
export function bankAudience(me: Pick<User, 'ageGroup' | 'isPrivate'> | null | undefined, friendsOnly = false): string {
  if (!me) return 'Players';
  if (friendsOnly) return 'Friends who follow each other with you';
  if (notKnownAdult(me)) {
    if (ageUnknown(me)) return 'Friends who follow each other with you';
    return me.isPrivate ? 'Followers under 18, and friends who follow each other with you,' : 'Players under 18, and friends who follow each other with you,';
  }
  return me.isPrivate ? 'Your followers' : 'Everyone on CourtSide';
}
