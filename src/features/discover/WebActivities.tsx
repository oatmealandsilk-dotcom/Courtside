import React, { useMemo } from 'react';
import { View } from 'react-native';

import { ActivitiesStart } from '@/components/ActivitiesStart';
import { PaneScroller, type PaneList, type PaneScrollerProps } from '@/components/ui/PaneScroller';
import { useGalleryInPage, type FeedSlot, type InPageRow } from '@/features/activity/feedLooks/ActivitiesList';
import { ACTIVITIES_LOOK } from '@/features/activity/feedLooks/activitiesLook';
import { useGalleryPosts } from '@/features/activity/feedLooks/galleryPosts';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';
import { spacing } from '@/theme';

/*
 * The website's Activities as a section of its Feed (features/feed/webNewFeed's WEB_DISCOVER, Dec 6, owner: "Website
 * should look like new feed"): exactly the Activities it had (the Feed's ActivitiesGallery): the same posts and rules
 * (galleryPosts: your friends' sessions, a new player's near ones, the "who played" row per day, an admin's pushed-down
 * ones last), the same cards, the same "Follow more players" start for a new player, a clip opening the full-screen
 * reel and a photo full screen, as one continuous list in the section's own place, under the Feed's row.
 */

const NO_SLOTS: FeedSlot[] = [];
const NO_ROWS: InPageRow[] = [];

export function WebActivities({ paused, picture, onRefresh, ...pane }: Omit<PaneScrollerProps, 'list' | 'children'> & {
  /** Another section on show, or a picture of the tab: nothing marked seen, no pages asked for. */
  paused: boolean;
  /** A picture of the tab sliding in under a finger: drawn, never alive. */
  picture: boolean;
}) {
  const { remoteLoaded } = useApp();
  const rollup = ACTIVITIES_LOOK === 'gallery-rollup';
  const { list, showStart, nearCount, nearAuthors, ready } = useGalleryPosts(rollup);
  const sessions = list.length;
  // Kept as it is between unrelated draws, so the rows are not all drawn again for nothing.
  const start = useMemo(() => (showStart ? <ActivitiesStart inList topInset={0} bottomInset={spacing.lg} nearCount={nearCount} sessions={sessions} shown={!paused} onTop /> : null), [showStart, nearCount, sessions, paused]);
  // The posts are in: the store's own, not just the phone's copy from last time (the rows past them can show).
  const postsIn = ready && (remoteLoaded || !isSupabaseConfigured);
  const feed = useGalleryInPage({ posts: list, rollup, nearCount, near: nearAuthors, paused: paused || picture, postsIn, start, slots: NO_SLOTS, sim: 'wactclip' });
  const { reopen } = feed;
  const pull = useMemo(() => (onRefresh ? async () => { try { return await onRefresh(); } finally { reopen(); } } : undefined), [onRefresh, reopen]);
  const rows: PaneList<InPageRow> = { data: ready ? feed.data : NO_ROWS, renderItem: feed.renderItem, keyExtractor: feed.keyExtractor, onEndReached: picture ? undefined : feed.onEndReached, onViewableItemsChanged: feed.onViewableItemsChanged, viewabilityConfig: feed.viewabilityConfig, viewabilityPairs: feed.viewabilityPairs, onMoving: feed.onMoving, motionReports: feed.motionReports };
  // A photo tapped full screen (the gallery's viewer, its own full-screen layer) beside the list, which never moves under it.
  // (The list's head is only a mark the auto-tester finds the list by: Activities brings its own start in its rows.)
  return <><PaneScroller {...pane} onRefresh={picture ? undefined : pull} list={rows}><View testID="activities-head" /></PaneScroller>{picture ? null : feed.viewerNode}</>;
}
