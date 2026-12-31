import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { DISCOVER } from '@/features/community/communityMapLook';
import { goBack, goHome } from '@/lib/goBack';
import { useIsFocused } from '@/lib/useIsFocused';

import { CourtSpinner } from '@/components/CourtSpinner';
import { EmptyState, Screen } from '@/components/ui';
import { routeId } from '@/lib/routeId';
import { useApp } from '@/store/AppContext';
import { publicRoute } from '@/features/share/publicRoute';
import { colors } from '@/theme';
import Home from '../(tabs)/index';
import { newPostLookOn } from '@/features/posts/newPostLook';
import { PersonPosts } from '@/features/posts/PersonPostsPage';
import { isClipPost, keepShown, personPosts } from '@/features/posts/personPosts';
import { reelIdsFrom } from '@/features/posts/openTile';
import { usePostWide } from '@/features/feed/postWide';
import { PostSpreadPage } from '@/features/feed/PostSpreadPage';
import { hasPicture } from '@/features/activity/feedLooks/ActivitiesList';

/** How long the page is back on top before it says the post has gone: longer than any menu's close takes it away. */
const GONE_AFTER_MS = 700;

/**
 * Over a post that was here and has gone (you deleted or reported it): nothing but the page's own colour while the page
 * leaves, which the menu sees to, so "This post isn't available" never shows under the closing menu. Still on top a
 * moment later, the page says so after all.
 */
function Leaving({ children }: { children: React.ReactNode }) {
  const focused = useIsFocused();
  const [stayed, setStayed] = useState(false);
  useEffect(() => {
    if (!focused) return undefined;
    const t = setTimeout(() => setStayed(true), GONE_AFTER_MS);
    return () => clearTimeout(t);
  }, [focused]);
  return stayed ? children : <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} />;
}

/**
 * A post's own address, kept for links, notifications and shares — but there
 * is no separate page for a post: it opens the way it is seen everywhere
 * else, as a page of its author's feed, with comments and buttons in place.
 * An older post the app has not loaded yet is fetched first, so a link never
 * says "gone" about something that is still there.
 * Since Dec 1 (features/posts/newPostLook): a clip opens the full-screen reel on it (its author's clips round it),
 * anything else its author's posts page (the gallery's cards) on it, both drawn right here (a push tap, compose, the
 * admin pages push this address: a swap to another page after the slide began slid an empty page in first). Something
 * taken down opens in the reel only for its author (the reel leaves it out for anyone else, admins included, and would
 * land on another clip): for anyone else it opens on the posts page, its notice on it.
 */
function PostDetail() {
  const id = routeId(useLocalSearchParams<{ id: string }>().id);
  const { posts, users, ready, actions, currentUserId, followingIds, blockedIds, mutedIds, isGuest } = useApp();
  const post = posts.find((p) => p.id === id);
  // The reel's clips, fixed once (a like or a page arriving never reshuffles them): reel.tsx's `of` rule.
  const reelIds = useRef<{ id: string; ids: string[] } | null>(null);
  // Which of your pages it opens on, fixed once per post: archiving or unarchiving it from its own menu right here keeps
  // the page you are on (the card leaves it), rather than swapping your Posts page for your Archived one or back.
  const setFor = useRef<{ key: string; set: 'own' | 'archived' } | null>(null);
  // 'gone' only when the server says it is not there for you; 'failed' when it could not be asked (offline), with Try again.
  const [looked, setLooked] = useState<'gone' | 'failed' | null>(null);
  // The website's wide looks on a computer (features/feed/postWide): a photo's page is the post at the window's size.
  const wide = usePostWide();

  // Shown to this account already: if it goes now, it was taken away here (deleted, reported), so it is never fetched again.
  // Its row may still be on the server for a moment, and that would put it back. Another login starts over.
  const seenBy = useRef<string | null>(null);
  const viewer = `${currentUserId}:${id}`;
  if (post) seenBy.current = viewer;
  else if (!ready || seenBy.current !== viewer) seenBy.current = null;
  const left = !post && seenBy.current !== null;

  useEffect(() => {
    if (!ready || post || left || looked || !id) return;
    void actions.loadPost(String(id)).then(() => setLooked('gone'), () => setLooked('failed'));
  }, [ready, post, left, looked, id, actions]);

  // An archived post is only ever yours to see, and it opens among your archived
  // ones: your feed of live posts leaves it out, and used to open the newest instead.
  const archivedMine = !!post?.archived && post.authorId === currentUserId;
  if (post && setFor.current?.key !== viewer) setFor.current = { key: viewer, set: archivedMine ? 'archived' : 'own' };
  const set = setFor.current?.key === viewer ? setFor.current.set : archivedMine ? 'archived' : 'own';
  const clip = !!post && isClipPost(post) && (!post.removed || post.authorId === currentUserId);
  if (!post || (post.archived && !archivedMine)) {
    const words = (
      <Screen title="Post" compactTitle onBack={() => goBack()}>
        {looked === 'failed' && !post ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load this post" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => setLooked(null) }} />
          : looked || post || left ? <EmptyState icon="lock-closed-outline" title="This post isn’t available" body={post ? 'Whoever posted it has archived it.' : "It was deleted, or it’s from a private account you don’t follow."} action={{ label: DISCOVER ? 'Browse Discover' : 'Browse the feed', onPress: goHome }} /> : <View style={{ paddingVertical: 60, alignItems: 'center' }}><CourtSpinner size={28} /></View>}
      </Screen>
    );
    return left ? <Leaving>{words}</Leaving> : words;
  }
  if (wide.look !== 'today' && !clip && !isGuest && hasPicture(post)) return <PostSpreadPage post={post} />;
  // A guest (guest mode, Oct 17) reads it right here, in the same full-screen feed page,
  // opened on this post: the author's other posts a guest may see follow it.
  if (newPostLookOn) {
    if (isGuest && clip) {
      return (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
          <Home scope={{ ids: [post.id], start: post.id, reel: true }} />
        </View>
      );
    }
    if (clip) {
      if (reelIds.current?.id !== post.id) {
        reelIds.current = {
          id: post.id,
          ids: archivedMine ? [post.id] : reelIdsFrom(keepShown(personPosts(posts, currentUserId, post.authorId, 'own', post.id), { users, me: currentUserId, followingIds, blockedIds, mutedIds, person: post.authorId, start: post.id }), post.id),
        };
      }
      return (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
          <Home scope={{ ids: reelIds.current.ids, start: post.id, reel: true }} />
        </View>
      );
    }
    return <PersonPosts userId={post.authorId} set={set} start={post.id} />;
  }
  if (isGuest) {
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
        <Home scope={{ userId: post.authorId, set: 'own', start: post.id }} />
      </View>
    );
  }
  return <Redirect href={{ pathname: '/posts/[userId]', params: { userId: post.authorId, post: post.id, set } }} />;
}

// A link shared outside the app opens here for anyone; signed out, it shows the public look (see SharedPage).
export default publicRoute('post', PostDetail);
