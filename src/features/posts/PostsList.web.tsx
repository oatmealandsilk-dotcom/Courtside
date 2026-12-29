import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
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
/** Rows drawn on the first frame below the tapped one, and rows added each frame after it (above it and below), so a long list never lands as one long draw. */
const FIRST_ROWS = 8;
const ROWS_PER_FRAME = 10;
/** Scrolled no further than this from the top of a list opened at its top (a group's), posts arriving above go in on screen. */
const AT_TOP_PX = 10;
/** Further than this from where the page put it: the reader's own scroll (the page itself lands within a pixel). */
const MOVED_PX = 4;

type Box = { getBoundingClientRect: () => DOMRect };

/**
 * A person's posts as one list, in a browser (the iPhone's is PostsList.tsx), opened with the tapped post at its top.
 * react-native-web has no maintainVisibleContentPosition, so this keeps the place itself: after any change to the rows
 * (the posts before the tapped one going in above it, a later page, a post arriving) the row at the top of the screen
 * is found again and the scroller moved by exactly as much as it moved, before the browser paints. So the page opens
 * on the tapped post and nothing on screen ever jumps.
 * Until the reader scrolls, the row held is the tapped post itself, at the top of the screen, whatever comes after it is
 * drawn: its own height (a post opened by its address is here before its author is, and has none yet: the page used to
 * hold the row under it and end up at the end of the list, empty), a taller row above it, or the post itself, when the
 * list was here first.
 * The rows go in a few at a time, one batch a frame (the tapped one and a few under it first, then the ones before it
 * and after it), so a person with hundreds of posts never lands as one long draw.
 * The end: while the tapped post is one of the last, what is under it is shorter than the screen, and the browser
 * would not let the page scroll far enough to keep it at the top once the posts before it go in (it would drop down
 * the screen). So blank room under the last row makes up the difference, and it shrinks away as the reader scrolls up
 * (always below the screen's edge, so that never moves anything either).
 * A list opened at its top (a group's): posts arriving above go in on screen while the reader is still at the top.
 */
export function PostsList({ feed, startKey }: PostsListProps) {
  const scroller = useRef<ScrollView | null>(null);
  const rows = useRef(new Map<string, Box>());
  const room = useRef<View | null>(null);
  const roomPx = useRef(0);
  const box = () => (scroller.current as unknown as { getScrollableNode?: () => HTMLElement | null } | null)?.getScrollableNode?.() ?? null;
  // The row at the top of the screen, how far below the scroller's top it stands, and the rows after it.
  const anchor = useRef<{ key: string; top: number; after: string[] } | null>(null);
  // The reader has scrolled off the tapped post: from then on the row at the top of the screen is the one that is held.
  const moved = useRef(false);
  // Where this page last put the scroller itself, so its own moves are never taken for the reader's.
  const put = useRef(0);
  // How far the tapped post stands below the scroller's top (null: not in the list).
  const startOff = () => {
    const node = box();
    const row = startKey ? rows.current.get(startKey) : undefined;
    return node && row ? row.getBoundingClientRect().top - node.getBoundingClientRect().top : null;
  };
  function noteAnchorNow() {
    const node = box();
    if (!node) return;
    // A list opened at its top, still at its top: nothing to hold, what arrives above shows.
    if (!startKey && node.scrollTop < AT_TOP_PX) return;
    const top = node.getBoundingClientRect().top;
    for (const [i, item] of dataRef.current.entries()) {
      const row = rows.current.get(item.key);
      if (!row) continue;
      const r = row.getBoundingClientRect();
      // (A row at the top with no height yet counts: its author is still on the way.)
      if (r.bottom - top > 1 || r.top - top >= -1) { anchor.current = { key: item.key, top: r.top - top, after: dataRef.current.slice(i + 1).map((d) => d.key) }; return; }
    }
  }
  // Where the tapped post is. Once it has gone (deleted, archived), the place it had: the rows around it stay drawn.
  const lastAt = useRef(0);
  const found = startIndex(feed, startKey);
  if (found >= 0) lastAt.current = found;
  const at = Math.max(0, Math.min(lastAt.current, feed.data.length - 1));
  // How many rows are drawn above the tapped one, and from it down.
  const [above, setAbove] = useState(0);
  const [below, setBelow] = useState(FIRST_ROWS);
  const from = Math.max(0, at - above);
  const to = Math.min(feed.data.length, at + below);
  const all = from === 0 && to >= feed.data.length;
  const sliced = useMemo(() => (from === 0 && to >= feed.data.length ? feed.data : feed.data.slice(from, to)), [feed.data, from, to]);
  const data: InPageRow[] = sliced;
  const dataRef = useRef(data);
  // The rows about to change: where the row at the top of the screen stands now, read from the page as it still is
  // (this draw has not reached it yet), so the place kept below is exact even mid-scroll.
  if (dataRef.current !== data) noteAnchorNow();
  dataRef.current = data;
  const feedRef = useRef(feed);
  feedRef.current = feed;
  // The next batch, a frame after the last is drawn (the place kept below).
  useEffect(() => {
    if (all) return undefined;
    const r = requestAnimationFrame(() => {
      if (at - above > 0) setAbove((n) => n + ROWS_PER_FRAME);
      if (at + below < feed.data.length) setBelow((n) => n + ROWS_PER_FRAME);
    });
    return () => cancelAnimationFrame(r);
  }, [all, at, above, below, feed.data.length]);
  const barInset = useBarInset();
  const swiping = useSyncExternalStore(subscribePageDragging, isPageDragging, () => false);
  // The blank room under the last row: exactly what lets the page stand at `target` (never more), so it is there while
  // the tapped post waits at the top for the ones before it, and shrinks away as the reader scrolls up from the end.
  const fitRoom = useCallback((target: number) => {
    const node = box();
    const el = room.current as unknown as HTMLElement | null;
    if (!node || !el?.style) return;
    const content = node.scrollHeight - roomPx.current;
    const next = Math.max(0, Math.ceil(target + node.clientHeight - content));
    if (next !== roomPx.current) {
      roomPx.current = next;
      el.style.height = `${next}px`;
    }
  }, []);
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
    // Older pages only once every row here is drawn (the rows still going in are not the end).
    const drawnAll = dataRef.current.length >= feedRef.current.data.length;
    const left = node.scrollHeight - roomPx.current - node.scrollTop - node.clientHeight;
    if (drawnAll && left < node.clientHeight * END_SCREENS && askedAt.current !== dataRef.current.length) {
      askedAt.current = dataRef.current.length;
      feedRef.current.onEndReached();
    }
  }, []);
  // Until the reader scrolls: the tapped post at the top of the screen. False when there is none to hold.
  const holdStart = () => {
    const node = box();
    const off = moved.current ? null : startOff();
    if (!node || off === null) return false;
    // (Worked out first: a smaller room can pull the page up by itself.)
    const stand = node.scrollTop + off;
    fitRoom(stand);
    if (Math.abs(off) > 0.5) node.scrollTop = stand;
    return true;
  };
  // After the rows change: the row that was at the top goes back to where it stood, before the browser paints (the room
  // under the end made enough for it first, so the move is never cut short).
  useLayoutEffect(() => {
    const node = box();
    const a = anchor.current;
    anchor.current = null;
    if (node && !holdStart()) {
      const kept = a ? rows.current.get(a.key) : undefined;
      // The row held has gone (the post was deleted, or archived): the next one takes its place, at the top of the screen. No
      // blank room is kept for it: with too little under it, the page closes up on what is left.
      const next = a && !kept ? a.after.map((key) => rows.current.get(key)).find((r) => !!r) : undefined;
      const row = kept ?? next;
      const by = a && row ? row.getBoundingClientRect().top - node.getBoundingClientRect().top - (kept ? a.top : Math.max(a.top, 0)) : 0;
      const stand = node.scrollTop + by;
      fitRoom(a && !kept ? 0 : stand);
      // (Off it and back: without a move of its own here, the browser holds what is under the gone row, and the post before it drops in.)
      if (next) node.scrollTop = stand - 1;
      if (next || Math.abs(by) > 0.5) node.scrollTop = stand;
    }
    if (node) put.current = node.scrollTop;
    look();
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  // The rows themselves growing (their author arriving, a picture finding its shape), also before the browser paints:
  // the tapped post held, and what is on screen told again.
  const grown = useRef(() => undefined as void);
  grown.current = () => {
    const node = box();
    if (!node?.clientHeight) return; // under another page: nothing is laid out
    if (holdStart()) put.current = node.scrollTop;
    look();
  };
  const list = useRef<View | null>(null);
  useEffect(() => {
    const node = list.current as unknown as Element | null;
    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(() => grown.current());
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  const frame = useRef<number | null>(null);
  const last = useRef({ y: -1 });
  const startOffRef = useRef(startOff);
  startOffRef.current = startOff;
  const onScroll = useCallback((e: { nativeEvent: { contentOffset: { y: number } } }) => {
    // Somewhere this page did not put it, and off the tapped post: the reader's own scroll.
    if (!moved.current && Math.abs(e.nativeEvent.contentOffset.y - put.current) > MOVED_PX && Math.abs(startOffRef.current() ?? Infinity) > MOVED_PX) moved.current = true;
    duck(last.current, e.nativeEvent.contentOffset.y, barCompact);
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => { frame.current = null; const node = box(); if (node) fitRoom(node.scrollTop); look(); });
  }, [look, fitRoom]);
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
      <View ref={list}>
        {data.map((item, index) => (
          <View
            key={item.key}
            ref={(node) => { if (node) rows.current.set(item.key, node as unknown as Box); else rows.current.delete(item.key); }}
          >
            {feed.renderItem({ item, index: from + index })}
          </View>
        ))}
      </View>
      <View ref={room} style={styles.room} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  room: { height: 0 },
});
