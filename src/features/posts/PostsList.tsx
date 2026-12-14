import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { FlatList, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useNavigation } from 'expo-router';

import type { InPageRow } from '@/features/activity/feedLooks/ActivitiesList';
import { createListMotion } from '@/features/activity/feedLooks/listMotion';
import { POST_VIDEOS_ON } from '@/features/feed/postVideos';
import { barCompact } from '@/features/navigation/barShrink';
import { useBarInset } from '@/features/navigation/barInset';
import { isPageDragging, subscribePageDragging } from '@/features/navigation/swipeLock';
import { spacing } from '@/theme';
import { duck, startIndex, type PostsListProps } from './postsListShared';

/** The posts before the tapped one go in above it at the latest this long after the page opens (its slide in done). */
const WHOLE_AFTER_MS = 700;
/** A list opened at its top (a group's), scrolled no further than this: posts arriving above go in on screen. */
const AT_TOP_PT = 10;

/**
 * A person's posts as one list (the iPhone; the website's is PostsList.web.tsx), opened with the tapped post at its top,
 * as Instagram's "Posts": it is drawn from the tapped post down first, so the page slides in already on it, and once the
 * slide has landed the posts before it go in above it, the list keeping what is on screen exactly where it is
 * (maintainVisibleContentPosition): nothing moves, nothing frames in; a swipe down shows them.
 * The end: while the tapped post is one of the last, what is under it is shorter than the screen, and the list could
 * not keep it at the top once the ones before it go in (it would stand past the end, blank under it, until a touch
 * bounced it back). So blank room under the last row makes up the difference while it opens, and shrinks away as the
 * reader scrolls up (always below the screen's edge, so that never moves anything either).
 * A list opened at its top (a group's): posts arriving above go in on screen while the reader is still at the top.
 */
export function PostsList({ feed, startKey }: PostsListProps) {
  const at = startIndex(feed, startKey);
  const [whole, setWhole] = useState(at <= 0);
  const data: InPageRow[] = whole || at <= 0 ? feed.data : feed.data.slice(at);
  const navigation = useNavigation();
  // The room under the end (see above): sized from the list's own height and its content's, without the room.
  const sizes = useRef({ view: 0, content: 0, y: 0 });
  const [room, setRoom] = useState(0);
  const roomRef = useRef(0);
  roomRef.current = room;
  const fitRoom = useCallback((grow: boolean) => {
    const { view, content, y } = sizes.current;
    if (!view || !content) return;
    const need = Math.max(0, Math.ceil(y + view - (content - roomRef.current)));
    const next = grow ? need : Math.min(roomRef.current, need);
    if (next !== roomRef.current) { roomRef.current = next; setRoom(next); }
  }, []);
  const measured = useRef(false);
  const wanted = useRef(false);
  const goWhole = useCallback(() => { if (measured.current) setWhole(true); else wanted.current = true; }, []);
  useEffect(() => {
    if (whole) return undefined;
    let done = false;
    const go = () => { if (!done) { done = true; goWhole(); } };
    const off = navigation.addListener('transitionEnd' as never, go);
    const t = setTimeout(go, WHOLE_AFTER_MS);
    // Never held for long on a list that will not measure.
    const cap = setTimeout(() => setWhole(true), WHOLE_AFTER_MS * 2);
    return () => { done = true; off(); clearTimeout(t); clearTimeout(cap); };
  }, [whole, navigation, goWhole]);
  // Sized while it opens (the tapped post at the top, the ones before it still out): the room it needs, then the rest.
  const onSized = useCallback(() => {
    // Once whole, only a scroll (with its own offset, never a stale one) lets the room go.
    if (whole) return;
    if (startKey) fitRoom(true);
    if (sizes.current.view && sizes.current.content) {
      measured.current = true;
      if (wanted.current) { wanted.current = false; setWhole(true); }
    }
  }, [whole, startKey, fitRoom]);
  const barInset = useBarInset();
  // While a sideways swipe is under way the list stands down, as a page's own scroller does (Screen).
  const swiping = useSyncExternalStore(subscribePageDragging, isPageDragging, () => false);
  const last = useRef({ y: -1 });
  // How the list moves, told to the card that plays by itself as PaneScroller tells it (postVideos): a clip scrolled to
  // slowly starts under the finger, and the next one waits ready. Off, only "moving" and "stopped", as before.
  const { onMoving, motionReports } = feed;
  const tells = POST_VIDEOS_ON && motionReports;
  const motion = useMemo(createListMotion, []);
  const finger = useRef(false);
  const coasting = useRef(false);
  const onDrag = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!tells) { onMoving?.(true); return; }
    finger.current = true;
    coasting.current = false;
    onMoving?.(true, motion.start(e.nativeEvent.contentOffset.y, true));
  }, [tells, motion, onMoving]);
  // The lift says whether it coasts (where it will come to rest) and how fast, so it never reads as rest in between.
  const onLift = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    finger.current = false;
    const { contentOffset: { y }, targetContentOffset: to, velocity } = e.nativeEvent;
    if (tells && to && Math.abs(to.y - y) > 0.5) {
      coasting.current = true;
      onMoving?.(true, motion.lift(y, to.y, Math.abs(velocity?.y ?? 0) * 1000));
    } else onMoving?.(false);
  }, [tells, motion, onMoving]);
  const onRest = useCallback(() => { coasting.current = false; onMoving?.(false); }, [onMoving]);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    duck(last.current, y, barCompact);
    sizes.current.y = y;
    if (roomRef.current && whole) fitRoom(false);
    if (finger.current || coasting.current) { const how = motion.move(y, finger.current); if (how) onMoving?.(true, how); }
  }, [whole, fitRoom, motion, onMoving]);
  return (
    <FlatList
      style={styles.flex}
      data={data}
      renderItem={feed.renderItem}
      keyExtractor={feed.keyExtractor}
      maintainVisibleContentPosition={startKey ? HOLD : HOLD_UNLESS_AT_TOP}
      onLayout={(e) => { sizes.current.view = e.nativeEvent.layout.height; onSized(); }}
      onContentSizeChange={(_w, h) => { sizes.current.content = h; onSized(); }}
      ListFooterComponent={room ? <View style={{ height: room }} /> : null}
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
      onScrollBeginDrag={onDrag}
      onScrollEndDrag={onLift}
      onMomentumScrollBegin={tells ? undefined : () => onMoving?.(true)}
      onMomentumScrollEnd={onRest}
    />
  );
}

const HOLD = { minIndexForVisible: 0 };
const HOLD_UNLESS_AT_TOP = { minIndexForVisible: 0, autoscrollToTopThreshold: AT_TOP_PT };

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
