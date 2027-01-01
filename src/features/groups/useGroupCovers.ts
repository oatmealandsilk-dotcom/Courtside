import { useMemo } from 'react';

import type { ID, MediaCrop, Post } from '@/data/types';
import { inGroupFeed } from '@/features/groups/groupFeed';
import { keepShown } from '@/features/posts/personPosts';
import { pictureOf } from '@/features/practiceGroup/useMemories';
import { useApp } from '@/store/AppContext';

/** A group's picture; `crop`: how a clip's was cut in the editor (components/CropFit). */
export interface GroupPicture { uri: string; crop?: MediaCrop }

/** Each of your groups' picture: its own photo, else the newest one in its feed that you may see (Messages' cards, Send to's cards). */
export function useGroupCovers(): Map<ID, GroupPicture | undefined> {
  const { feedGroups, posts, users, currentUserId, followingIds, blockedIds, mutedIds } = useApp();
  return useMemo(() => new Map<ID, GroupPicture | undefined>(feedGroups.map((g) => {
    if (g.look?.photoUrl) return [g.id, { uri: g.look.photoUrl }];
    const newest = keepShown(posts.filter((p) => inGroupFeed(p, g.id, g) && pictureOf(p)), { users, me: currentUserId, followingIds, blockedIds, mutedIds, groupId: g.id })
      .reduce<Post | undefined>((a, b) => (!a || b.createdAt > a.createdAt ? b : a), undefined);
    const uri = newest ? pictureOf(newest) : undefined;
    return [g.id, uri ? { uri, crop: newest?.crop } : undefined];
  })), [feedGroups, posts, users, currentUserId, followingIds, blockedIds, mutedIds]);
}
