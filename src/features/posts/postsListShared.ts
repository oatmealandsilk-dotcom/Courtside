import type { useGalleryInPage } from '@/features/activity/feedLooks/ActivitiesList';

/** What a person's posts page hands its list: the gallery's rows and how to draw and follow them (useGalleryInPage). */
export type GalleryInPage = ReturnType<typeof useGalleryInPage>;

export interface PostsListProps {
  feed: GalleryInPage;
  /** The tapped post's row key (its id): the list opens with it at the top, the posts before it above, out of sight. */
  startKey?: string;
}

/** Where the tapped post sits in the rows (-1: none, or it is first, so nothing has to go in above it). */
export const startIndex = (feed: GalleryInPage, startKey?: string) => (startKey ? feed.data.findIndex((item) => item.key === startKey) : -1);

/** The bottom bar ducks as the list scrolls, as on every page (Screen, Archive). */
export const duck = (last: { y: number }, y: number, compact: { value: number }) => {
  if (last.y < 0) { last.y = y; return; }
  const dy = y - last.y;
  last.y = y;
  if (Math.abs(dy) > 0.3 && y >= 0) compact.value = Math.max(0, Math.min(1, compact.value + dy / 150));
};
