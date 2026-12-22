import type { Post } from '@/data/types';

/**
 * Carousel posts (owner, Oct 15: "can you make post so you can do carousel.
 * So select multiple photos, just posts though"). Ten at most, as on
 * Instagram; the database holds the same limit (migration 159).
 */
export const CAROUSEL_MAX = 10;

/**
 * Several photos wherever a photo post is made (owner, Dec 14: "you should be
 * able to post multiple photos like Instagram carousel"): a plain post and
 * every kind of session post, with "Add more photos" there from the first
 * photo on. `false` is how it was before that: only "Create a post" could hold
 * several, and only when they were all picked at once.
 */
export const SEVERAL_PHOTOS_EVERYWHERE: boolean = true;

/**
 * Every photo of a post, in order, cover first. A single-photo post is a
 * list of one, so a screen can draw either the same way.
 */
export function photosOf(post: Pick<Post, 'imageUrl' | 'imageUrls'>): string[] {
  if (post.imageUrls && post.imageUrls.length > 1) return post.imageUrls;
  return post.imageUrl ? [post.imageUrl] : [];
}

/** Two photos or more: drawn as a carousel, and a grid tile gets the stacked-photos mark. */
export function isCarousel(post: Pick<Post, 'imageUrls' | 'videoUrl' | 'kind'>): boolean {
  return !post.videoUrl && post.kind !== 'clip' && (post.imageUrls?.length ?? 0) > 1;
}

/**
 * The list a new post carries: kept only with 2 to 10 non-empty photos,
 * and always led by the cover so imageUrl and imageUrls[0] never disagree.
 */
export function carouselFor(cover: string | undefined, photos: (string | undefined)[] | undefined): string[] | undefined {
  if (!cover || !photos) return undefined;
  const rest = photos.filter((u): u is string => !!u && u !== cover);
  const list = [cover, ...rest].slice(0, CAROUSEL_MAX);
  return list.length > 1 ? list : undefined;
}

/** One page of a carousel: its picture (a photo, or a video's still) and, for a video, the clip itself. */
export interface Slide { picture: string; video?: string }

/**
 * Every page of a post, in order, cover first (Dec 22, owner: "in a carousel it can be photos and videos"): a photo
 * carousel's photos, or a mixed one's photos and videos (slideVideos lines up with imageUrls). One photo is a list of one.
 */
export function slidesOf(post: Pick<Post, 'imageUrl' | 'imageUrls' | 'slideVideos'>): Slide[] {
  const pictures = photosOf(post);
  const videos = post.slideVideos && post.imageUrls && post.slideVideos.length === post.imageUrls.length && pictures === post.imageUrls ? post.slideVideos : undefined;
  return pictures.map((picture, i) => (videos?.[i] ? { picture, video: videos[i] } : { picture }));
}

/**
 * A new post's pages, kept in step: 2 to 10 pages, the cover first, each picture once, and the videos list only when
 * at least one page is a video (carouselFor's rules, with the videos moved along with their stills).
 */
export function carouselWithVideos(slides: Slide[]): { imageUrls?: string[]; slideVideos?: string[] } {
  const seen = new Set<string>();
  const kept = slides.filter((s) => !!s.picture && !seen.has(s.picture) && (seen.add(s.picture), true)).slice(0, CAROUSEL_MAX);
  if (kept.length < 2) return {};
  const imageUrls = kept.map((s) => s.picture);
  return kept.some((s) => s.video) ? { imageUrls, slideVideos: kept.map((s) => s.video ?? '') } : { imageUrls };
}
