import React, { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import Home from '../../(tabs)/index';
import { CourtSpinner } from '@/components/CourtSpinner';
import { StillComing } from '@/components/StillComing';
import { EmptyState, Screen } from '@/components/ui';
import { parseCourtParams } from '@/features/places/court';
import { useCourtPosts } from '@/features/places/useCourtPosts';
import { goBack } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { useTheme } from '@/theme/ThemeProvider';
import { colors } from '@/theme';
import { newPostLookOn } from '@/features/posts/newPostLook';
import { PostsPage } from '@/features/posts/PostsPage';
import { idsPosts, isClipPost, keepShown } from '@/features/posts/personPosts';
import { reelIdsFrom } from '@/features/posts/openTile';

/**
 * A court's posts as the same full-screen feed as Home, starting on the one
 * tapped: the same list as the court's grid, in the same order, so the tile
 * you tapped is the page you land on. The order is fixed when it opens, so a
 * like or a page arriving never reshuffles what you are swiping through.
 * Since Dec 1 (features/posts/newPostLook): a clip opens the full-screen reel of the court's clips, on it; anything
 * else the posts page (the gallery's cards, PostsPage) titled with the court's name, on it.
 */
export default function CourtReel() {
  // Hears a theme change, so its own colours never lag the page's.
  useTheme();
  const params = useLocalSearchParams<{ id: string; name?: string; lat?: string; lng?: string; post?: string }>();
  const { posts, users, currentUserId, followingIds, blockedIds, mutedIds } = useApp();
  const parsed = parseCourtParams(params, posts);
  const place = useMemo(() => parsed, [parsed?.id, parsed?.name, parsed?.lat, parsed?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  const { posts: list, status, refresh } = useCourtPosts(place);
  const loading = useStillLoading();
  const ids = useRef<string[] | null>(null);
  // Fixed once the court's first page is in (and the account behind it): opened
  // from the grid that is a frame away; a link opened cold or a reload waits for
  // it, so the reel never settles on the few posts that happened to be here.
  // Not read (no connection) and nothing here to show: said so, and Try again reads it.
  const unread = !ids.current && status === 'failed' && !list.length;
  if (!ids.current && place && status !== 'loading' && !unread) ids.current = list.map((p) => p.id);

  if (!place) {
    return (
      <Screen title="Court" compactTitle onBack={() => goBack()}>
        {loading
          ? <StillComing />
          : <EmptyState icon="location-outline" title="This court isn’t available" body="This link doesn’t say where the court is." action={wayOn.openMap} />}
      </Screen>
    );
  }
  if (unread) {
    return (
      <Screen title={place.name || 'Court'} compactTitle onBack={() => goBack()}>
        <EmptyState icon="cloud-offline-outline" title="Couldn’t load the posts" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => { void refresh(); } }} />
      </Screen>
    );
  }
  const startPost = params.post ? posts.find((p) => p.id === params.post) : undefined;
  if (newPostLookOn && ids.current && (!startPost || !isClipPost(startPost))) {
    const list = keepShown(idsPosts(posts, ids.current), { users, me: currentUserId, followingIds, blockedIds, mutedIds, start: params.post, fromGrid: true });
    return <PostsPage title={place.name || 'Court'} posts={list} start={params.post} />;
  }
  if (newPostLookOn && !ids.current) {
    return <PostsPage title={place.name || 'Court'} posts={[]} ready={false} />;
  }
  if (!ids.current) {
    return (
      <View style={[StyleSheet.absoluteFill, styles.wait, { backgroundColor: colors.bg }]}>
        <CourtSpinner size={28} />
      </View>
    );
  }
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
      {newPostLookOn
        ? <Home scope={{ ids: reelIdsFrom(idsPosts(posts, ids.current), params.post ?? ''), start: params.post, reel: true }} />
        : <Home scope={{ ids: ids.current, start: params.post }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wait: { alignItems: 'center', justifyContent: 'center' },
});
