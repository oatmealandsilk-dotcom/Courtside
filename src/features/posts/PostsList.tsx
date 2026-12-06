import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { FlatList, StyleSheet, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useNavigation } from 'expo-router';

import type { InPageRow } from '@/features/activity/feedLooks/ActivitiesList';
import { barCompact } from '@/features/navigation/barShrink';
import { useBarInset } from '@/features/navigation/barInset';
import { isPageDragging, subscribePageDragging } from '@/features/navigation/swipeLock';
import { spacing } from '@/theme';
import { duck, startIndex, type PostsListProps } from './postsListShared';

/** The posts before the tapped one go in above it at the latest this long after the page opens (its slide in done). */
const WHOLE_AFTER_MS = 700;

/**
 * A person's posts as one list (the iPhone; the website's is PostsList.web.tsx), opened with the tapped post at its top,
 * as Instagram's "Posts": it is drawn from the tapped post down first, so the page slides in already on it, and once the
 * slide has landed the posts before it go in above it, the list keeping what is on screen exactly where it is
 * (maintainVisibleContentPosition): nothing moves, nothing frames in; a swipe down shows them.
 */
export function PostsList({ feed, startKey }: PostsListProps) {
  const at = startIndex(feed, startKey);
  const [whole, setWhole] = useState(at <= 0);
  const data: InPageRow[] = whole || at <= 0 ? feed.data : feed.data.slice(at);
  const navigation = useNavigation();
  useEffect(() => {
    if (whole) return undefined;
    let done = false;
    const go = () => { if (!done) { done = true; setWhole(true); } };
    const off = navigation.addListener('transitionEnd' as never, go);
    const t = setTimeout(go, WHOLE_AFTER_MS);
    return () => { done = true; off(); clearTimeout(t); };
  }, [whole, navigation]);
  const barInset = useBarInset();
  // While a sideways swipe is under way the list stands down, as a page's own scroller does (Screen).
  const swiping = useSyncExternalStore(subscribePageDragging, isPageDragging, () => false);
  const last = useRef({ y: -1 });
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => duck(last.current, e.nativeEvent.contentOffset.y, barCompact), []);
  const { onMoving } = feed;
  const moving = useCallback((now: boolean) => onMoving?.(now), [onMoving]);
  return (
    <FlatList
      style={styles.flex}
      data={data}
      renderItem={feed.renderItem}
      keyExtractor={feed.keyExtractor}
      maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
      onEndReached={feed.onEndReached}
      onEndReachedThreshold={1.5}
      {...(feed.viewabilityPairs
        ? { viewabilityConfigCallbackPairs: feed.viewabilityPairs }
        : { onViewableItemsChanged: feed.onViewableItemsChanged, viewabilityConfig: feed.viewabilityConfig })}
      initialNumToRender={3}
      maxToRenderPerBatch={4}
      windowSize={7}
      contentContainerStyle={{ paddingBottom: barInset + spacing.xxxl }}
      scrollEnabled={!swiping}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={onScroll}
      onScrollBeginDrag={() => moving(true)}
      onScrollEndDrag={() => moving(false)}
      onMomentumScrollBegin={() => moving(true)}
      onMomentumScrollEnd={() => moving(false)}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
