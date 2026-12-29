import { useMemo } from 'react';

import type { ID, Post } from '@/data/types';
import { inGroupFeed } from '@/features/groups/groupFeed';
import { keepShown } from '@/features/posts/personPosts';
import { pictureOf } from '@/features/practiceGroup/useMemories';
import { useApp } from '@/store/AppContext';

/** Each of your groups' picture: its own photo, else the newest one in its feed that you may see (Messages' cards, Send to's cards). */
export function useGroupCovers(): Map<ID, string | undefined> {
  const { feedGroups, posts, users, currentUserId, followingIds, blockedIds, mutedIds } = useApp();
  return useMemo(() => new Map<ID, string | undefined>(feedGroups.map((g) => {
    if (g.look?.photoUrl) return [g.id, g.look.photoUrl];
    const newest = keepShown(posts.filter((p) => inGroupFeed(p, g.id, g) && pictureOf(p)), { users, me: currentUserId, followingIds, blockedIds, mutedIds, groupId: g.id })
      .reduce<Post | undefined>((a, b) => (!a || b.createdAt > a.createdAt ? b : a), undefined);
    return [g.id, newest ? pictureOf(newest) : undefined];
  })), [feedGroups, posts, users, currentUserId, followingIds, blockedIds, mutedIds]);
}
