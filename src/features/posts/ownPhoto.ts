import type { ID, Post } from '@/data/types';
import { localDay } from '@/features/practice/stats';

/** One of your own photos (a clip's cover is one too), with the day it went up. */
export interface OwnPhoto { post: Post; uri: string; day: string }

/** Your posts with a picture, newest first. What was shared to one group only stays there: these go on pictures you share. */
export function ownPhotos(me: ID, posts: Post[]): OwnPhoto[] {
  return posts.flatMap((post): OwnPhoto[] => {
    if (post.authorId !== me || post.archived || post.groupId) return [];
    const uri = post.videoUrl || post.kind === 'clip' ? post.thumbnailUrl : post.imageUrl || post.thumbnailUrl;
    return uri ? [{ post, uri, day: localDay(post.createdAt) }] : [];
  }).sort((a, b) => b.post.createdAt.localeCompare(a.post.createdAt));
}
