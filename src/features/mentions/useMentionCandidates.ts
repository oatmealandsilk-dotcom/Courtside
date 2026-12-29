import { useCallback, useMemo } from 'react';
import type { User } from '@/data/types';
import { closenessOf, type Closeness } from '@/features/people/closeness';
import { useFindable } from '@/features/people/findable';
import { plain, startsWord } from '@/features/search/words';
import { useApp } from '@/store/AppContext';

export interface MentionCandidate {
  user: User;
  /** Why they are near the top: shown as a small tag. */
  reason: 'In this chat' | 'Played together' | 'You chat' | 'Following' | 'Follows you' | 'Interacts with you' | '';
}

const reasonFor = (c: Closeness | undefined): MentionCandidate['reason'] =>
  !c ? '' : c.played ? 'Played together' : c.chats ? 'You chat' : c.following ? 'Following' : c.followsYou ? 'Follows you' : c.interacts ? 'Interacts with you' : '';

/**
 * Who to offer when someone types "@" or tags people: the people closest to
 * you first (features/people/closeness: who you play with, tag, message and
 * follow), everyone you have nothing to do with last. Typing narrows the list
 * by handle or name without changing that order, except that a handle typed in
 * full comes first. Who can be offered is search's own rule (useFindable):
 * teens like anyone, never someone blocked either way or a suspended account
 * (an admin still gets those, at the very end).
 *
 * `priorityIds` go before all of them: in a group chat, its own people, since
 * they are who you are talking to; from a hit, the people who were in it.
 */
export function useMentionCandidates(priorityIds?: string[]) {
  const { users, currentUserId, followingIds, followEdges, sessionTags, hitRequests, posts, comments, conversations, messages, feedGroups } = useApp();
  const { findable } = useFindable();
  // By value, so a new array with the same people does not rank everyone again.
  const priorityKey = priorityIds?.join(',') ?? '';

  // Worked out the first time a list is asked for, not as things load: every text box in the app calls this hook.
  const ranked = useMemo(() => {
    let list: MentionCandidate[] | null = null;
    return () => {
      if (list) return list;
      if (!currentUserId) return [];
      const close = closenessOf({ me: currentUserId, users, followingIds, followEdges, sessionTags, hitRequests, posts, comments, conversations, messages, groups: feedGroups });
      const first = new Set(priorityKey ? priorityKey.split(',') : []);
      const score = (u: User) => close.get(u.id)?.score ?? 0;
      list = users
        .filter((u) => findable(u))
        .sort((a, b) => Number(!!a.suspended) - Number(!!b.suspended)
          || Number(first.has(b.id)) - Number(first.has(a.id))
          || score(b) - score(a)
          || a.name.localeCompare(b.name))
        .map((user) => ({ user, reason: first.has(user.id) ? 'In this chat' : reasonFor(close.get(user.id)) }));
      return list;
    };
  }, [users, currentUserId, followingIds, followEdges, sessionTags, hitRequests, posts, comments, conversations, messages, feedGroups, findable, priorityKey]);

  return useCallback((query: string, limit = 8) => {
    const q = plain(query).replace(/^@/, '');
    if (!q) return ranked().slice(0, limit);
    const matches = ranked().filter(({ user }) => user.handle.toLowerCase().startsWith(q) || startsWord(plain(user.name), q));
    const exact = matches.findIndex(({ user }) => user.handle.toLowerCase() === q);
    if (exact > 0) matches.unshift(...matches.splice(exact, 1));
    return matches.slice(0, limit);
  }, [ranked]);
}
