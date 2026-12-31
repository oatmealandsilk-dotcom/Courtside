import type { MediaCrop, Post } from '@/data/types';
import { CAROUSEL_MAX } from '@/features/compose/carousel';
import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * Photos or a clip put on a post after it went up (Dec 18, owner: Ambrose asked how to add a photo to a practice he had
 * already posted, and "this should be super super intuitive like it should never be hard to find"). The same post, so
 * its likes, comments and date stay; only the media changes. The store's setPostMedia sends what was picked here first.
 */
export type PostMediaChange =
  /**
   * The post's photos in order, the cover first, each online already or picked on this device. None: no media at all.
   * A page of a carousel that is a video: its still as `uri`, and the video itself, so it stays a video wherever it goes.
   */
  | { kind: 'photos'; photos: { uri: string; video?: string; orientation?: 'portrait' | 'landscape' }[] }
  /** A clip in their place, with what the editor decided (MediaEditor): its trim, sound, speed, crop and cover. */
  | {
    kind: 'clip';
    uri: string;
    cover?: string;
    orientation?: 'portrait' | 'landscape';
    label?: string;
    trimStart?: number;
    trimEnd?: number;
    muted?: boolean;
    volume?: number;
    speed?: number;
    crop?: MediaCrop;
    /** Where its first kept frame is, when the cover is another moment (features/compose/firstFrame). */
    firstFrameAt?: number;
  };

/** Every part of a post that is its media. */
export type PostMediaFields = Pick<Post, 'kind' | 'imageUrl' | 'imageUrls' | 'slideVideos' | 'videoUrl' | 'thumbnailUrl' | 'firstFrameUrl' | 'orientation' | 'mediaLabel' | 'trimStart' | 'trimEnd' | 'crop' | 'muted' | 'speed' | 'volume'>;

/**
 * What the post's media become: every field set or cleared, so nothing of the old photo or clip is left behind. A post
 * that was a clip and is photos now (or nothing) is a post again; one that gets a clip is a clip.
 */
export function mediaFields(post: Pick<Post, 'kind'>, change: PostMediaChange): PostMediaFields {
  const none: PostMediaFields = {
    kind: post.kind === 'clip' ? 'note' : post.kind,
    imageUrl: undefined, imageUrls: undefined, slideVideos: undefined, videoUrl: undefined, thumbnailUrl: undefined, firstFrameUrl: undefined,
    orientation: undefined, mediaLabel: undefined, trimStart: undefined, trimEnd: undefined, crop: undefined,
    muted: undefined, speed: undefined, volume: undefined,
  };
  if (change.kind === 'clip') {
    return {
      ...none,
      // (A clip is told by its video wherever it shows: isClipPost.)
      kind: post.kind,
      videoUrl: change.uri,
      thumbnailUrl: change.cover,
      orientation: change.orientation,
      mediaLabel: change.label,
      trimStart: change.trimStart,
      trimEnd: change.trimEnd,
      crop: change.crop,
      muted: change.muted || undefined,
      speed: change.speed && change.speed !== 1 ? change.speed : undefined,
      volume: change.volume,
    };
  }
  const photos = change.photos.slice(0, CAROUSEL_MAX);
  const cover = photos[0];
  if (!cover) return none;
  // One video left of a carousel: that clip on its own, whole, its still its cover (as the New post page makes one).
  if (photos.length === 1 && cover.video) return { ...none, kind: post.kind, videoUrl: cover.video, thumbnailUrl: cover.uri, orientation: cover.orientation };
  const videos = photos.length > 1 && photos.some((p) => p.video);
  return {
    ...none,
    imageUrl: cover.uri,
    imageUrls: photos.length > 1 ? photos.map((p) => p.uri) : undefined,
    slideVideos: videos ? photos.map((p) => p.video ?? '') : undefined,
    thumbnailUrl: cover.uri,
    // Photos and videos together are always upright, as the New post page posts them.
    orientation: videos ? 'portrait' : cover.orientation,
  };
}

/** Whether a post shows a photo or clip (the demo's drawn court cards count: ActivitiesList's hasPicture). */
export const hasMedia = (p: Post) => !!(p.imageUrl || p.imageUrls?.length || p.videoUrl || p.thumbnailUrl) || (!isSupabaseConfigured && !!p.mediaLabel);

/** Whether a post has anything besides its photos or clip: its words, its session or its match. The New post page never posts one with nothing on it, so none is left that way. */
export const hasMoreThanMedia = (p: Pick<Post, 'body' | 'session' | 'match'>) => !!(p.body.trim() || p.session || p.match);

/** Kinds a photo can be added to: never a gear or milestone card. */
const TAKES_PHOTOS = new Set<Post['kind']>(['note', 'session', 'match', 'clip']);

/**
 * Whether "Add photos" shows on this post: only to its author, on a post with no photo or clip that is still up (not
 * taken down) and of a kind that takes one. A session that logged itself counts too (its way in is posting it).
 */
export function canAddPhotos(post: Post, me: string | null | undefined): boolean {
  return !!me && post.authorId === me && !post.removed && TAKES_PHOTOS.has(post.kind) && !hasMedia(post);
}

/** How long a session without a photo is offered "Add a photo to…" after it was played (owner's lead: about 3 days). */
export const PROMPT_DAYS = 3;

/**
 * Your newest session with no photo or clip, from the last few days: what "Add a photo to…" offers, one at a time.
 * Your own post of a session that logged itself stands for it, so the server's card of it is never offered as well.
 */
export function photolessSession(posts: Post[], me: string | null | undefined, dismissed: ReadonlySet<string>, now = Date.now()): Post | null {
  if (!me) return null;
  const since = now - PROMPT_DAYS * 86_400_000;
  let best: Post | null = null;
  for (const p of posts) {
    if (!p.session || p.archived || dismissed.has(p.id) || !canAddPhotos(p, me)) continue;
    const at = Date.parse(p.createdAt);
    if (!(at >= since) || at > now + 60_000) continue;
    if (p.autoLogged && posts.some((q) => q.id !== p.id && q.authorId === me && !q.autoLogged && sameSession(q, p))) continue;
    if (!best || at > Date.parse(best.createdAt)) best = p;
  }
  return best;
}

/** Two posts of the same session: the same tracker session or the same session in the log. */
export function sameSession(a: Post, b: Post): boolean {
  const x = a.session;
  const y = b.session;
  if (!x || !y) return false;
  return (!!x.activityId && x.activityId === y.activityId) || (!!x.sessionId && x.sessionId === y.sessionId);
}
