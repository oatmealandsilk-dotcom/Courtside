import type { Post } from '@/data/types';
import { POST_VIDEOS_ON } from './postVideos';

/**
 * What a clip shows until it moves (owner, Dec 14: "Videos on post should not display thumbnail they should display
 * first frame and immediately play"): its own first kept frame, so nothing changes as it starts. The cover its author
 * picked is for where a post is only a picture: the profile's grid, Discover's tiles, search, a message, a link.
 *
 * `firstFrameUrl` is only there when the cover is another moment of the clip; without it the cover is that first frame
 * (or, on a post older than this and not looked at yet, the best there is).
 */
export const startPicture = (post: Pick<Post, 'firstFrameUrl' | 'thumbnailUrl' | 'imageUrl'>): string | undefined =>
  (POST_VIDEOS_ON ? post.firstFrameUrl : undefined) ?? post.thumbnailUrl ?? post.imageUrl;
