import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle, type ViewToken } from 'react-native';

import type { InPageRow } from '@/features/activity/feedLooks/ActivitiesList';
import { barCompact } from '@/features/navigation/barShrink';
import { useBarInset } from '@/features/navigation/barInset';
import { isPageDragging, subscribePageDragging } from '@/features/navigation/swipeLock';
import { spacing } from '@/theme';
import { duck, startIndex, type PostsListProps } from './postsListShared';

/** Vertical-only touches under the scroller, so a sideways swipe stays the page's (Screen's verticalOnlyTouch). */
const verticalOnlyTouch = { touchAction: 'pan-y' } as unknown as ViewStyle;
/** Asks for older posts once the end is this many screens away (the iPhone list's onEndReachedThreshold). */
const END_SCREENS = 1.5;

type Box = { getBoundingClientRect: () => DOMRect };

/**
 * A person's posts as one list, in a browser (the iPhone's is PostsList.tsx), opened with the tapped post at its top.
 * react-native-web has no maintainVisibleContentPosition, so this keeps the place itself: every row is drawn (a
 * person's posts, a court's, a group's pages: tens, not thousands), and after any change to the rows (the posts before
 * the tapped one going in above it a frame after it opens, a later page, a post arriving) the row at the top of the
 * screen is found again and the scroller moved by exactly as much as it moved, before the browser paints. So the page
 * opens on the tapped post and nothing on screen ever jumps.
 */
export function PostsList({ feed, startKey }: PostsListProps) {
  const scroller = useRef<ScrollView | null>(null);
  const rows = useRef(new Map<string, Box>());
  const box = () => (scroller.current as unknown as { getScrollableNode?: () => HTMLElement | null } | null)?.getScrollableNode?.() ?? null;
  // The row at the top of the screen and how far below the scroller's top it stands.
  const anchor = useRef<{ key: string; top: number } | null>(null);
  function noteAnchorNow() {
    const node = box();
    if (!node) return;
    const top = node.getBoundingClientRect().top;
    for (const item of dataRef.current) {
      const row = rows.current.get(item.key);
      if (!row) continue;
      const r = row.getBoundingClientRect();
      if (r.bottom - top > 1) { anchor.current = { key: item.key, top: r.top - top }; return; }
    }
  }
  const at = startIndex(feed, startKey);
  const [whole, setWhole] = useState(at <= 0);
  const data: InPageRow[] = whole || at <= 0 ? feed.data : feed.data.slice(at);
  const dataRef = useRef(data);
  // The rows about to change: where the row at the top of the screen stands now, read from the page as it still is
  // (this draw has not reached it yet), so the place kept below is exact even mid-scroll.
  if (dataRef.current !== data) noteAnchorNow();
  dataRef.current = data;
  const feedRef = useRef(feed);
  feedRef.current = feed;
  // The posts before the tapped one, a frame after it is drawn (the place kept below).
  useEffect(() => {
    if (whole) return undefined;
    const r = requestAnimationFrame(() => setWhole(true));
    return () => cancelAnimationFrame(r);
  }, [whole]);
  const barInset = useBarInset();
  const swiping = useSyncExternalStore(subscribePageDragging, isPageDragging, () => false);
  // What is on screen (half a row or more), for the gallery's seen marks and views, and the end's nearness for older pages.
  const shownKeys = useRef('');
  const askedAt = useRef(-1);
  const look = useCallback(() => {
    const node = box();
    if (!node) return;
    const frame = node.getBoundingClientRect();
    const tokens: ViewToken<InPageRow>[] = [];
    dataRef.current.forEach((item, index) => {
      const row = rows.current.get(item.key);
      if (!row) return;
      const r = row.getBoundingClientRect();
      const seen = Math.min(r.bottom, frame.bottom) - Math.max(r.top, frame.top);
      if (r.height > 0 && seen / r.height >= 0.5) tokens.push({ item, key: item.key, index, isViewable: true });
    });
    const keys = tokens.map((t) => t.key).join(',');
    if (keys !== shownKeys.current) {
      shownKeys.current = keys;
      feedRef.current.onViewableItemsChanged({ viewableItems: tokens });
    }
    const left = node.scrollHeight - node.scrollTop - node.clientHeight;
    if (left < node.clientHeight * END_SCREENS && askedAt.current !== dataRef.current.length) {
      askedAt.current = dataRef.current.length;
      feedRef.current.onEndReached();
    }
  }, []);
  // After the rows change: the row that was at the top goes back to where it stood, before the browser paints.
  useLayoutEffect(() => {
    const node = box();
    const a = anchor.current;
    if (node && a) {
      const row = rows.current.get(a.key);
      if (row) {
        const moved = row.getBoundingClientRect().top - node.getBoundingClientRect().top - a.top;
        if (Math.abs(moved) > 0.5) node.scrollTop += moved;
      }
    }
    anchor.current = null;
    look();
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const frame = useRef<number | null>(null);
  const last = useRef({ y: -1 });
  const onScroll = useCallback((e: { nativeEvent: { contentOffset: { y: number } } }) => {
    duck(last.current, e.nativeEvent.contentOffset.y, barCompact);
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => { frame.current = null; look(); });
  }, [look]);
  useEffect(() => () => { if (frame.current !== null) cancelAnimationFrame(frame.current); }, []);
  return (
    <ScrollView
      ref={scroller}
      style={styles.flex}
      contentContainerStyle={[verticalOnlyTouch, { paddingBottom: barInset + spacing.xxxl }]}
      scrollEnabled={!swiping}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={onScroll}
    >
      {data.map((item, index) => (
        <View
          key={item.key}
          ref={(node) => { if (node) rows.current.set(item.key, node as unknown as Box); else rows.current.delete(item.key); }}
        >
          {feed.renderItem({ item, index })}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
