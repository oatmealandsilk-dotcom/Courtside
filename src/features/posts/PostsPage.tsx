import React, { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import type { Post } from '@/data/types';
import { CourtSpinner } from '@/components/CourtSpinner';
import { PlainPage } from '@/components/plain/Plain';
import { Screen } from '@/components/ui';
import { useGalleryInPage, type FeedSlot, type GalleryEmpty, type GalleryPaging } from '@/features/activity/feedLooks/ActivitiesList';
import { useSaysPosts } from '@/features/navigation/postInFront';
import { useSidePanel } from '@/features/feed/sidePanel';
import { goBack } from '@/lib/goBack';
import { usePostWide } from '@/features/feed/postWide';
import { useApp } from '@/store/AppContext';
import { useTheme } from '@/theme/ThemeProvider';
import { PostsList } from './PostsList';

/*
 * A person's posts (or a court's, or a group's) as a page of their own, Instagram's "Posts" from a profile grid (Dec 1,
 * owner, of the old full-screen post page: "Screens like these should be completely gone from the app and web now";
 * features/posts/newPostLook): back, a plain title, and the posts as the gallery's cards (Discover's, ActivitiesList's
 * `ig`, with its `page` extras: share, who liked it, who was with them, tags, a take-down's notice), starting at the one
 * tapped, the others above and below it. No boxes, no blurred sides, no stats card: a session's title and numbers are
 * one plain line whose tap opens the stats; the caption's tap opens the comments; a clip opens the full-screen reel; a
 * photo opens full screen; double tap likes; ••• is the post's menu (edit, pin, archive, delete, report…), as before.
 */

const NO_SLOTS: FeedSlot[] = [];

/**
 * The page's order, dealt once: a like, a pin or a post arriving never reshuffles what is on screen. A post that reaches
 * the phone later goes in where the list's own order puts it, among the ones already dealt. `sticky`: one that leaves
 * the list stays where it was while it is still on the phone (your archive: a post unarchived from it stays on screen).
 */
function useDealt(list: Post[], all: Post[], ready: boolean, sticky: boolean): Post[] {
  const dealt = useRef<string[] | null>(null);
  return useMemo(() => {
    if (!ready) return [];
    const live = list.map((p) => p.id);
    if (!dealt.current) dealt.current = live;
    else {
      const out = [...dealt.current];
      const have = new Set(out);
      let prev: string | null = null;
      for (const id of live) {
        if (!have.has(id)) {
          out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, id);
          have.add(id);
        }
        prev = id;
      }
      dealt.current = out;
    }
    const inList = new Map(list.map((p) => [p.id, p]));
    const onPhone = sticky ? new Map(all.map((p) => [p.id, p])) : null;
    return dealt.current.flatMap((id) => {
      const p = inList.get(id) ?? onPhone?.get(id);
      return p ? [p] : [];
    });
  }, [list, all, ready, sticky]);
}

export function PostsPage({ title, posts, start, ready = true, paging, empty, emptyPage, sticky = false }: {
  /** The page's plain title: "Posts", "Tagged", "Archived", a court's or a group's name. */
  title: string;
  /** The posts, in the page's order, the people rules already kept (features/posts/personPosts). */
  posts: Post[];
  /** The tapped post: the page opens on it. */
  start?: string;
  /** The list is known (a court's first page, a group's): until then a quiet spinner. */
  ready?: boolean;
  /** Where older posts come from (a group's pages); none: everything is here already. */
  paging?: GalleryPaging;
  /** The words when there are no posts at all. */
  empty?: GalleryEmpty;
  /** Or a page of its own then (a group's: invite people). */
  emptyPage?: ReactNode;
  /** Posts that leave the list stay on screen (your archive). */
  sticky?: boolean;
}) {
  // Hears a theme change, so its own colours never lag the page's.
  useTheme();
  const { posts: all } = useApp();
  // On a computer the posts are two side by side (postWide): the page as wide as they are, or the second is cut in half.
  const wide = usePostWide();
  const shown = useDealt(posts, all, ready, sticky);
  // A tapped notification about a post on screen here opens no second copy of it (features/notifications/goTo).
  const saysPosts = useSaysPosts();
  const feed = useGalleryInPage({
    posts: shown,
    rollup: false,
    nearCount: 0,
    paused: !ready,
    postsIn: ready,
    start: null,
    slots: NO_SLOTS,
    everything: true,
    page: true,
    paging: paging ?? NO_PAGING,
    empty: empty ?? EMPTY,
    onShow: saysPosts,
    sim: 'pclip',
  });
  const nothing = ready && !shown.length && !paging?.more;
  // Comments docked on the right of a computer screen (DragSheet's side panel): the column gives up the panel's width on
  // its right, so the post stays whole beside the comments instead of under them (Home's way, with the same ease).
  const sidePanel = useSidePanel();
  const column = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = column.current as unknown as HTMLElement | null;
    if (!node?.style) return;
    node.style.transition = 'padding-right 300ms cubic-bezier(.22,.61,.36,1)';
    node.style.paddingRight = sidePanel ? `${sidePanel}px` : '';
  }, [sidePanel, ready, nothing]);
  return (
    <Screen title={title} compactTitle titleLines={1} onBack={() => goBack()} scroll={false} padded={false} scrollsInside column={wide.column || undefined}>
      {!ready ? (
        <View style={styles.wait}><CourtSpinner size={28} /></View>
      ) : nothing && emptyPage ? (
        <PlainPage center>{emptyPage}</PlainPage>
      ) : (
        <View ref={column} style={styles.column}>
          <PostsList feed={feed} startKey={start} />
        </View>
      )}
      {feed.viewerNode}
    </Screen>
  );
}

const NO_PAGING: GalleryPaging = { more: false, load: async () => undefined };
const EMPTY: GalleryEmpty = { icon: 'images-outline', title: 'No posts yet' };

const styles = StyleSheet.create({
  wait: { paddingVertical: 60, alignItems: 'center' },
  column: { flex: 1 },
});
