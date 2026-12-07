import { router } from 'expo-router';

import type { ID, Post } from '@/data/types';
import { isGuestNow } from '@/features/guest/guestStatus';
import { newPostLookOn } from '@/features/posts/newPostLook';
import { isClipPost } from '@/features/posts/personPosts';

/**
 * A post, from inside the app (a notification, a Saved or Search tile, a
 * chat's shared clip, a city's top clip...). A post has no page of its own:
 * /post/<id> works out its author's posts page and then swaps itself for it.
 * Pushed from inside the app, that swap came only after the push had begun, so
 * an empty page slid in first and the post cut in after it landed (sweep, Nov
 * 30). When the post is already here, this opens that same page directly:
 * the same page, the same place in it, one slide. A post not loaded yet, an
 * archived one, or a guest on the website still goes by /post/<id>, which
 * fetches it or says it is gone, exactly as before.
 * Since Dec 1 (features/posts/newPostLook) a clip opens the full-screen reel,
 * its author's other clips round it (`of`: app/reel.tsx picks them), as a clip
 * card does everywhere; anything else, the author's posts page on it. Something taken down goes by /post/<id>,
 * which knows whose it is: the reel only for its author (it leaves it out for anyone else, admins included).
 */
export function openPost(post: (Pick<Post, 'id' | 'authorId' | 'archived'> & Partial<Pick<Post, 'kind' | 'videoUrl' | 'removed'>>) | null | undefined, id: ID = post?.id ?? '') {
  if (!post || post.archived || post.removed || isGuestNow()) { router.push(`/post/${id}`); return; }
  if (newPostLookOn && isClipPost({ kind: post.kind ?? 'note', videoUrl: post.videoUrl })) {
    router.push({ pathname: '/reel', params: { start: post.id, of: post.authorId } });
    return;
  }
  router.push({ pathname: '/posts/[userId]', params: { userId: post.authorId, post: post.id, set: 'own' } });
}
