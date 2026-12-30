import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';

import Home from './(tabs)/index';
import { EmptyState } from '@/components/ui';
import { reachable } from '@/features/activity/feedLooks/galleryPosts';
import { demotedPosts } from '@/features/feed/demoted';
import { sinkDemoted } from '@/features/feed/rankFeed';
import { wayOn } from '@/lib/wayOn';
import { inGroupFeed } from '@/features/groups/groupFeed';
import { newPostLookOn } from '@/features/posts/newPostLook';
import { keepShown } from '@/features/posts/personPosts';
import { PostsPage } from '@/features/posts/PostsPage';
import { useApp } from '@/store/AppContext';
import { useTheme } from '@/theme/ThemeProvider';
import { colors } from '@/theme';

/**
 * One group's feed as a page of its own (Nov 28), for the iPhone with communityMapLook's DISCOVER, where the Feed tab
 * whose top row held the groups is gone (Discover is in its place): everything its members post, and what was shared to
 * it only, newest first, the same feed as the Feed's group words showed, with a back chevron. Opened by
 * openGroupFeed ("Feed" on a group's page, a post shared to a group, a group just made).
 * Since Dec 1 (features/posts/newPostLook) as the posts page (the gallery's cards), titled with the group's name.
 */
export default function GroupFeed() {
  // Hears a theme change, so its own colours never lag the page's.
  useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  // No group on the address (an old or cut-off link): your groups, never a blank page.
  if (!id) return <Redirect href="/groups" />;
  if (newPostLookOn) return <GroupPosts groupId={id} />;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
      <Home scope={{ groupId: id }} />
    </View>
  );
}

/** The group's posts, newest first (anything an admin pushed to the bottom last), its server pages asked for as the end nears. */
function GroupPosts({ groupId }: { groupId: string }) {
  const { posts, users, currentUserId, followingIds, blockedIds, mutedIds, feedGroups, feedGroupsOn, actions } = useApp();
  const group = feedGroups.find((g) => g.id === groupId);
  // Your groups, read once signed in if nothing has yet (a reload of this page, a link opened cold): without them the
  // page had no name and kept only the posts shared to the group, dropping every member's post (sweep Dec 15, round 4).
  useEffect(() => { if (currentUserId && feedGroupsOn !== true) void actions.loadFeedGroups(); }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  // The group's pages from the server (loadFeedGroupPosts): its newest first, then each older one; null, no more.
  const [next, setNext] = useState<string | null | undefined>(undefined);
  const nextRef = useRef(next);
  nextRef.current = next;
  // The first page could not be read (offline, say): with nothing here already, said as that with Try again, never as
  // an empty group (sweep Dec 15).
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    // Opened cold (a reload), the account comes a moment after the page: asked before it, there was nothing to ask as, and
    // the feed ended at whatever was here already.
    if (!currentUserId) return undefined;
    let live = true;
    void actions.loadFeedGroupPosts(groupId).then((n) => {
      if (!live) return;
      if (n === 'failed') { setFailed(true); setNext(null); } else { setFailed(false); setNext(n); }
    }).catch(() => { if (live) setNext(null); });
    return () => { live = false; };
  }, [groupId, currentUserId, tries]); // eslint-disable-line react-hooks/exhaustive-deps
  const retry = () => { setFailed(false); setNext(undefined); setTries((n) => n + 1); };
  const load = useCallback(async () => {
    const before = nextRef.current;
    if (!before) return;
    const n = await actions.loadFeedGroupPosts(groupId, before).catch(() => 'failed' as const);
    // An older page that didn't come is not the end of the feed: the next reach of the end asks again.
    if (n === 'failed') return;
    setNext(n);
  }, [actions, groupId]);
  const paging = useMemo(() => ({ more: !!next, load }), [next, load]);
  const list = useMemo(() => {
    const mine = posts.filter((p) => inGroupFeed(p, groupId, group) && reachable(p)).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const byId = new Map(mine.map((p) => [p.id, p]));
    const order = sinkDemoted(mine.map((p) => `p:${p.id}`), demotedPosts()).flatMap((k) => byId.get(k.slice(2)) ?? []);
    return keepShown(order, { users, me: currentUserId, followingIds, blockedIds, mutedIds, groupId });
  }, [posts, groupId, group, users, currentUserId, followingIds, blockedIds, mutedIds]);
  // Your groups are read, this is not one of them, and the server kept its posts back: its own page, which has Join.
  if (failed && feedGroupsOn === true && !group) return <Redirect href={`/g/${groupId}`} />;
  const name = group?.name ?? 'Group';
  // An empty group: one line, and the two things to do about it (its feed is everything its members post).
  const emptyPage = failed ? (
    <EmptyState
      page
      icon="cloud-offline-outline"
      title="Couldn’t load this group’s posts"
      body="Check your connection and try again."
      action={{ label: 'Try again', onPress: retry }}
    />
  ) : feedGroupsOn === true && !group ? (
    // Your groups are read and this is not one of them (you left, or an old link): nothing to invite people to.
    <EmptyState page icon="people-outline" title="You’re not in this group" body="This page is for its members." action={wayOn.findGroups} />
  ) : (
    <EmptyState
      page
      icon="people-outline"
      title="When members post, it shows up here"
      body={`${name}’s feed shows everything its members post.`}
      action={{ label: 'Invite people', onPress: () => router.push({ pathname: '/group-invite', params: { id: groupId } }) }}
    />
  );
  return <PostsPage title={name} posts={list} ready={next !== undefined || list.length > 0} paging={paging} emptyPage={emptyPage} />;
}
