import { Platform } from 'react-native';
import { router, type Href } from 'expo-router';

import type { PickedMedia } from '@/components/MediaPicker';
import type { DetectedActivity, Post, PracticeSession } from '@/data/types';
import { autoLogPage } from '@/features/activity/autoLogPage';
import { CAROUSEL_MAX } from '@/features/compose/carousel';
import { askMediaSource, fromSourceMany } from '@/features/compose/mediaSource';
import { show as showToast } from '@/lib/toast';

/**
 * "Add photo" on your own session (Dec 18, owner: "super super intuitive like it should never be hard to find"): the same
 * three choices as the New post page (Take photo, Record video, Choose from library: askMediaSource) and the same photo
 * picker, opened from the tap itself, as a browser needs. What was picked goes to the post's photos page (app/post-photos)
 * in memory, the way the camera's shot goes to the composer (pendingShot): never in the address.
 */
let picked: { postId: string; media: PickedMedia[] } | null = null;

/** What was picked for this post, once: the photos page takes it as it opens. */
export function takePicked(postId: string): PickedMedia[] | null {
  if (!picked || picked.postId !== postId) return null;
  const media = picked.media;
  picked = null;
  return media;
}

/** Taking the photos or clip off a post with no words and no session: it would be left empty, so it says what to do instead. */
export const sayNeedsWords = () => showToast({ title: 'Write a caption first', body: 'With no picture and no words, nothing is left on this post. Save a caption, or delete the post.', icon: 'create-outline', long: true });

/** The photos page for a post: its photos to change, and, picked just now, new ones after them. */
export const photosPage = (postId: string, withPicked = false): Href => ({ pathname: '/post-photos', params: { id: postId, ...(withPicked ? { picked: '1' } : {}) } });

/**
 * A session that logged itself is not changed in place: a photo goes on by posting it (the composer, as "Add a photo or
 * score, and post it" in its menu), and the composer opens the photo picker by itself as it arrives (`photo`).
 */
export function autoPostPhotoPage(post: Post, sessions: PracticeSession[], activities: DetectedActivity[]): Href | null {
  const open = autoLogPage(post, sessions, activities);
  if (open === 'list') return '/your-sessions';
  if (!open || typeof open === 'string') return open;
  const params = (open.params ?? {}) as Record<string, string>;
  // The log's address hands a tracker's session to the composer (LogSessionRoute): straight there, with the photo ask.
  return { pathname: '/compose', params: { ...params, photo: '1' } };
}

/**
 * Where "Add photo" goes from a page that is closing as it is tapped (your session's ••• menu): your post's photos page,
 * where the picker opens by itself on a phone (a browser's tap is its Add photo there), or for a session that logged
 * itself, its New post page with the picker open. The same place the push opens.
 */
export function addPhotoPage(post: Post, sessions: PracticeSession[], activities: DetectedActivity[]): Href | null {
  return post.autoLogged ? autoPostPhotoPage(post, sessions, activities) : photosPage(post.id);
}

/**
 * The tap on "Add photo": where from, then the picker, then the post's photos page with what was picked. `onBusy` is
 * told while a phone gets several photos ready after its library closes (a second or two), so the button can turn the
 * app's ring meanwhile. Nothing picked: nothing happens.
 */
export function pickPhotosFor(post: Post, from: { sessions: PracticeSession[]; activities: DetectedActivity[] }, onBusy?: (busy: boolean) => void) {
  if (post.autoLogged) {
    const to = autoPostPhotoPage(post, from.sessions, from.activities);
    if (to) router.push(to);
    return;
  }
  askMediaSource('all', (source) => {
    if (source === 'trim') return;
    const hold = Platform.OS === 'web' ? null : setTimeout(() => onBusy?.(true), 600);
    // (Called straight from the tap: a browser opens its file box only then.)
    fromSourceMany(source, 'all', CAROUSEL_MAX, true)
      .then((list) => {
        if (!list?.length) return;
        picked = { postId: post.id, media: list };
        router.push(photosPage(post.id, true));
      })
      .catch((err) => showToast({ title: 'Couldn’t add photos', body: err instanceof Error ? err.message : String(err), icon: 'alert' }))
      .finally(() => {
        if (hold) clearTimeout(hold);
        onBusy?.(false);
      });
  });
}
