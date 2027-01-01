import type { ID } from '@/data/types';
import { notKnownAdult } from '@/features/players/age';
import { isOfficial } from '@/features/players/official';
import { useApp } from '@/store/AppContext';

/**
 * Whether you may be offered "Ask … to hit" for this player: only someone the hit form itself would invite (its own
 * mayAsk). One you may message, and following each other unless you are known to be an adult.
 */
export function useMayAsk(userId: ID | undefined): boolean {
  const { currentUser, currentUserId, followEdges, blockedIds, blockedMeIds, actions } = useApp();
  const follows = (a: ID | null | undefined, b: ID) => followEdges.some((e) => e.followerId === a && e.followingId === b);
  return !!userId && userId !== currentUserId && !blockedIds.includes(userId) && !blockedMeIds.includes(userId) && !isOfficial(userId) && actions.canMessage(userId)
    && !!currentUser && (!notKnownAdult(currentUser) || (follows(currentUserId, userId) && follows(userId, currentUser.id)));
}
