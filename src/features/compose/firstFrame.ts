import type { Post } from '@/data/types';

/** One moment of a clip, give or take a frame and a half. `undefined` for the second is the clip's very start. */
export const sameMoment = (a: number | undefined, b: number | undefined) => a !== undefined && Math.abs(a - (b ?? 0)) <= 0.05;

/**
 * Where a new post's clip starts, when its cover is something else (a frame picked further in, a picture of your own):
 * its first frame then goes up beside the cover (startPicture). Nothing when the cover already is that frame.
 */
export function firstFrameAt(media: { kind: 'photo' | 'video'; uri?: string; thumbnailUrl?: string; coverFrom?: number } | null, trimStart?: number): number | undefined {
  if (media?.kind !== 'video' || !media.uri || !media.thumbnailUrl || sameMoment(media.coverFrom, trimStart)) return undefined;
  return trimStart ?? 0;
}

/**
 * A post given another cover. `firstFrameUrl` is only there when the cover is not the clip's start, so a cover that was
 * that start moves over to it, and one that is the start needs none beside it.
 */
export const newCover = (post: Pick<Post, 'videoUrl' | 'thumbnailUrl' | 'firstFrameUrl'>, thumbnailUrl: string, isStart: boolean): Pick<Post, 'thumbnailUrl' | 'firstFrameUrl'> => ({
  thumbnailUrl,
  firstFrameUrl: isStart || !post.videoUrl ? undefined : post.firstFrameUrl ?? post.thumbnailUrl,
});
