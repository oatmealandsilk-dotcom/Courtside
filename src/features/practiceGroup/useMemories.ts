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
  const { posts, users, currentUserId, followingIds, blockedIds, mutedIds, feedGroups, feedGroupsOn, actions } = useApp();
  const group = feedGroups.find((g) => g.id === groupId);
  const [read, setRead] = useState(false);
  // A memory's page opened cold (a reload) reads your groups itself: whose posts belong isn't known without them.
  useEffect(() => { if (currentUserId && feedGroupsOn === null) void actions.loadFeedGroups(); }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = read && feedGroupsOn !== null;
  useEffect(() => {
    if (!currentUserId) return undefined;
    let live = true;
    void actions.loadFeedGroupPosts(groupId).catch(() => undefined).finally(() => { if (live) setRead(true); });
    return () => { live = false; };
    // (Again once you are in it: the server gives a group's posts to its members only.)
  }, [groupId, currentUserId, !!group]); // eslint-disable-line react-hooks/exhaustive-deps
  const memories = useMemo(() => {
    const own = group ? posts.filter((p) => inGroupFeed(p, groupId, group) && !!pictureOf(p)) : [];
    return keepShown(own, { users, me: currentUserId, followingIds, blockedIds, mutedIds, groupId })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [posts, group, groupId, users, currentUserId, followingIds, blockedIds, mutedIds]);
  return { memories, ready };
}
