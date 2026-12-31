import type { Post } from '@/data/types';

/**
 * What a post is, in one word, for the places that name a post sent or kept (a shared card in a chat, the inbox's
 * line, Archive, the grids' spoken labels). Every shared post used to be called a "Clip" with a play mark, sessions
 * and photos too, and Archive called a photo a "Note" (a photo post is kept as kind 'note'). One helper, so they never
 * disagree (sweep Dec 15, round 2).
 */
export type PostWord = 'Clip' | 'Session' | 'Photo' | 'Post';

export function postWord(post: Pick<Post, 'kind' | 'videoUrl' | 'imageUrl' | 'imageUrls' | 'session'>): PostWord {
  if (post.videoUrl || post.kind === 'clip') return 'Clip';
  if (post.session || post.kind === 'session') return 'Session';
  if (post.imageUrl || post.imageUrls?.length) return 'Photo';
  return 'Post';
}

/** The kind as the grids read it aloud ("Open photo: …"): the post's kind, except a video or a photo kept as a note says clip or photo. */
export function spokenKind(post: Pick<Post, 'kind' | 'videoUrl' | 'imageUrl' | 'imageUrls'>): string {
  if (post.kind === 'note' && post.videoUrl) return 'clip';
  return post.kind === 'note' && (post.imageUrl || post.imageUrls?.length) ? 'photo' : post.kind;
}
