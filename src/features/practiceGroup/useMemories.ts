import { useEffect, useMemo, useState } from 'react';

import type { ID, Post } from '@/data/types';
import { inGroupFeed } from '@/features/groups/groupFeed';
import { keepShown } from '@/features/posts/personPosts';
import { useApp } from '@/store/AppContext';

/** A post's picture: a photo's, or a clip's cover. */
export const pictureOf = (p: Post) => p.thumbnailUrl ?? p.imageUrl ?? p.firstFrameUrl;

/**
 * The group's memories: the photos and videos already in its feed, newest first, by the feed's own rules (whose posts,
 * nothing taken down, nobody you blocked or muted). Nothing is shown here that the feed doesn't.
 */
export function useMemories(groupId: ID): { memories: Post[]; ready: boolean } {
  const { posts, users, currentUserId, followingIds, blockedIds, mutedIds, feedGroups, actions } = useApp();
  const group = feedGroups.find((g) => g.id === groupId);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    void actions.loadFeedGroupPosts(groupId).catch(() => undefined).finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, [groupId]); // eslint-disable-line react-hooks/exhaustive-deps
  const memories = useMemo(() => {
    const own = group ? posts.filter((p) => inGroupFeed(p, groupId, group) && !!pictureOf(p)) : [];
    return keepShown(own, { users, me: currentUserId, followingIds, blockedIds, mutedIds, groupId })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [posts, group, groupId, users, currentUserId, followingIds, blockedIds, mutedIds]);
  return { memories, ready };
}
