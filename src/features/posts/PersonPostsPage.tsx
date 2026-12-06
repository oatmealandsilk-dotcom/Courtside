import React, { useEffect, useMemo } from 'react';

import { useApp } from '@/store/AppContext';
import { keepShown, personPosts, type PostsSet } from './personPosts';
import { PostsPage } from './PostsPage';

const TITLES: Record<PostsSet, string> = { own: 'Posts', clips: 'Clips', activity: 'Activity', tagged: 'Tagged', archived: 'Archived' };

/**
 * One person's posts from their grid (own, clips, sessions, tagged; your archive), opened on the one tapped: the posts
 * page (PostsPage). The same posts the grid was built from (loadPostsOf), with the rules the old page kept.
 */
export function PersonPosts({ userId, set, start }: { userId: string; set: PostsSet; start?: string }) {
  const { posts, users, currentUserId, followingIds, blockedIds, mutedIds, actions } = useApp();
  useEffect(() => { if (userId) void actions.loadPostsOf(userId); }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(
    () => keepShown(personPosts(posts, currentUserId, userId, set, start), { users, me: currentUserId, followingIds, blockedIds, mutedIds, person: userId, start }),
    [posts, currentUserId, userId, set, start, users, followingIds, blockedIds, mutedIds],
  );
  return <PostsPage title={TITLES[set] ?? 'Posts'} posts={list} start={start} sticky={set === 'archived'} empty={set === 'archived' ? { icon: 'archive-outline', title: 'Nothing archived' } : undefined} />;
}
