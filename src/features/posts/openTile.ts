import { router } from 'expo-router';

import type { Post } from '@/data/types';
import { newPostLookOn } from './newPostLook';
import { isClipPost, type PostsSet } from './personPosts';

/** The reel's clips round the one tapped, in the list's order (at most 30, as a clip card hands the reel). */
export function reelIdsFrom(list: Pick<Post, 'id' | 'kind' | 'videoUrl'>[], start: string): string[] {
  const clips = list.filter(isClipPost);
  const i = clips.findIndex((p) => p.id === start);
  if (i < 0) return [start];
  const from = Math.max(0, i - 10);
  return clips.slice(from, from + 30).map((p) => p.id);
}

/**
 * A profile's (or Archive's) grid tile. A clip opens the full-screen reel on it, the grid's other clips above and below
 * it, as Instagram's grid does (and as a clip card does everywhere since Nov 28); anything else opens the person's posts
 * page on it (app/posts/[userId]). A clip taken down by an admin opens in the reel only for its author (the reel leaves
 * it out for anyone else, admins included, and would open on another clip): for anyone else, the posts page, marked. With NEW_POST_LOOK 'today', every tile opens the old full-screen feed, as before.
 */
export function openGridTile(post: Post, userId: string, set: PostsSet, grid: Post[], me: string | null) {
  if (newPostLookOn && isClipPost(post) && (!post.removed || post.authorId === me)) {
    router.push({ pathname: '/reel', params: { ids: reelIdsFrom(grid, post.id).join(','), start: post.id } });
    return;
  }
  router.push({ pathname: '/posts/[userId]', params: { userId, post: post.id, set } });
}
