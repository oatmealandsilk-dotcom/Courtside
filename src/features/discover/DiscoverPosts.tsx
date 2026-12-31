import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { Post } from '@/data/types';
import { Press } from '@/components/Press';
import { ChallengePage } from '@/components/ChallengePage';
import { PostsSkeleton } from '@/components/Skeleton';
import { TipPage } from '@/components/TipPage';
import { PaneScroller, type PaneList, type PaneScrollerProps } from '@/components/ui/PaneScroller';
import { GALLERY, pictureHeight, pictureSize, useGalleryInPage, type FeedSlot, type InPageRow } from '@/features/activity/feedLooks/ActivitiesList';
import { useChallenge } from '@/features/challenge/useChallenge';
import { reachable, unfinishedClip } from '@/features/activity/feedLooks/galleryPosts';
import { sessionOnly } from '@/features/activity/format';
import { askActivity } from '@/features/community/activityAsk';
import { demotedPosts } from '@/features/feed/demoted';
import { feedScores, loadFeedScores } from '@/features/feed/feedScores';
import { rankFeed } from '@/features/feed/rankFeed';
import { WEB_DISCOVER } from '@/features/feed/webNewFeed';
import { loadSeen, seenOnPhone } from '@/features/feed/seenPosts';
import { GroupTile } from '@/features/groups/GroupTile';
import { openGroupFeed } from '@/features/groups/openGroupFeed';
import { requestScrollToTop, subscribeReveal } from '@/features/navigation/scrollToTop';
import { goToTab } from '@/features/navigation/startTab';
import { requestSection } from '@/features/navigation/swipeOrder';
import { isSupabaseConfigured } from '@/lib/supabase';
import { reelOpenNow } from '@/features/feed/reelHandOver';
import { clipZoomOn } from '@/features/motion/moveIn';
import { postGapOn } from '@/features/posts/postGapLook';
import { useDiscoverPeopleStrip } from '@/features/people/DiscoverPeopleStrip';
import { useApp } from '@/store/AppContext';
import { TextScale, colors, spacing, typography } from '@/theme';
import { corner as lookCorner } from '@/theme/look';
import { useThemedStyles } from '@/theme/ThemeProvider';

/*
 * Discover → Posts (Nov 28, owner: "we can have one page be posts, which is like an instagram scroll which isnt weighted
 * towards the bottom, and we can see videos photos etc much like instagram. if you click into the videos though it will
 * be like the instagram style, like how our current wieghted scroll is"; picked: "Discover tab and full screen map").
 *
 * Everyone's posts the way For you picks them (For you's own rule: shared with everyone, not group-only, not taken down
 * or archived, media the internet can reach, no photo-less session; and the people rules every feed keeps: nobody
 * blocked or muted, no private account you don't follow), in For you's order (rankFeed, which lifts people you follow),
 * as one continuous scroll, never paged or snapping, in the gallery's card language made Instagram's (ActivitiesList's
 * `ig`): the name (their real name, Dec 15), the picture at 4:5 (a clip's cover with a small play mark), the actions right under it (double-tap
 * a photo to like it; like, comments, save and •••), then a session's numbers and the caption; a text post as its words.
 * A clip opens the full-screen reel (For you's weighted swipe, clips only) on that clip, and back lands on the same
 * spot; a photo opens full screen (the gallery's viewer). Older posts come as the end nears, with the gallery's guard
 * against a run of pages that bring nothing. Clips show their cover; on an iPhone, with features/motion/moveIn's
 * switches on (admins first), the main clip on screen plays by itself, muted (the gallery's CardClip), and a tap grows
 * it into the reel rather than sliding the reel in (Apple's zoom), Back shrinking it into its card again.
 */

const NO_SLOTS: FeedSlot[] = [];
const NO_ROWS: InPageRow[] = [];
/** The "Your groups" row's tiles. */
const GROUP_TILE = 28;
/** How long a deal waits for the server to say what you have seen on other phones, at most (For you's SEEN_WAIT_MS). */
const SEEN_WAIT_MS = 1500;
/** The server's word of what you have seen, asked for this short a while ago, is a deal's own: it is not asked twice for one. */
const DEAL_SCORES_MS = 30_000;
/** Posts comes back dealt afresh, from the top, after the app has been away this long (For you's AWAY_REDEAL_MS). */
const AWAY_REDEAL_MS = 10 * 60_000;
/** A deal held while a reel moved in from Posts covered it waits this long after Posts is back, so the shrink back into its card has landed. */
const HELD_DEAL_MS = 600;
/** How new a post is to lead Posts' deal, ahead of the ranked order, while this phone has not shown it to you yet. */
const FRESH_MS = 24 * 60 * 60_000;
/** Where For you put its tip page and its weekly challenge page: after this many posts (the Feed's `feed`: 3, and 7 pages counting the tip). */
const TIP_AFTER = 3;
const CHALLENGE_AFTER = 6;
/** Players to follow (discoverPeople's DISCOVER_STRIP): one row after this many posts, never in a shorter feed. */
const PEOPLE_AFTER = 9;

/**
 * The order Posts was last dealt in, and for whom: a picture of the tab in a browser (WEB_DISCOVER: what slides in under
 * a finger) draws it exactly so, never a second deal that would change under the reader as the real tab takes over.
 */
let lastDealt: { user: string | null; ids: string[] } | null = null;

/** For you's own rule for what it may deal (the Feed's `forYou`), less the people rules (useDiscoverPosts). */
export const forDiscover = (p: Post) => reachable(p) && !p.groupId && !p.removed && !p.archived && !sessionOnly(p);

/** The posts Posts shows, in its order: dealt once (and again on a pull, the fresh load, a return after a while), as For you is. */
function useDiscoverPosts(deal: number, lifted: readonly string[], picture = false): { list: Post[]; ready: boolean } {
  const { ready: appReady, posts, users, comments, followingIds, followEdges, blockedIds, blockedMeIds, mutedIds, currentUserId, isGuest, guestLoaded } = useApp();
  // A guest's Posts (the website's guest mode, Oct 17) is dealt once guest mode's posts are in, not from the empty list before them.
  const ready = appReady && (!isGuest || guestLoaded);
  // A picture of the tab: the order last dealt, when there is one for this account (the deal below is not needed then).
  const [kept] = useState(() => (picture && lastDealt && lastDealt.user === currentUserId ? lastDealt.ids : null));
  const shown = useMemo(() => {
    const follows = new Set(followingIds);
    const hidden = new Set([...blockedIds, ...blockedMeIds, ...mutedIds]);
    const unfollowedPrivate = new Set(users.filter((u) => u.isPrivate && u.id !== currentUserId && !follows.has(u.id)).map((u) => u.id));
    return posts.filter((p) => forDiscover(p) && !hidden.has(p.authorId) && !unfollowedPrivate.has(p.authorId) && !unfinishedClip(p, currentUserId));
  }, [posts, users, followingIds, blockedIds, blockedMeIds, mutedIds, currentUserId]);
  // Each deal waits (briefly) to know what you have already seen, as For you's does: this phone's own list (read from the
  // phone) and the server's, for other phones and earlier visits (the ranking's scores, asked afresh for a later deal),
  // the server at most SEEN_WAIT_MS. Until the first is dealt, Posts shows nothing rather than an order about to change.
  const [dealtAt, setDealtAt] = useState<{ n: number; user: string | null } | null>(null);
  useEffect(() => {
    if (!ready || kept) return undefined;
    let live = true;
    const me = currentUserId;
    // (Asked for already as the pull, the load or the return that this deal follows set off: that answer is this deal's.)
    void Promise.all([loadSeen(me), Promise.race([loadFeedScores({ userId: me, force: deal > 0, within: DEAL_SCORES_MS }), new Promise((resolve) => setTimeout(resolve, SEEN_WAIT_MS))])])
      .then(() => { if (live) setDealtAt((was) => ({ n: (was?.n ?? 0) + 1, user: me })); });
    return () => { live = false; };
  }, [ready, deal, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Dealt once (and again on a pull), as For you is: a like or a page arriving never reshuffles what is on screen.
  // (rankFeed puts people you follow first: closeness +6, and +3 when they follow you back, so friends' photos are
  // lifted here too. What you have seen, this visit or before, on this phone or another, goes below what you have not:
  // seenOnPhone, which the gallery marks as rows are looked at, and the server's scores.) Keyed on the deal only, on purpose.
  const order = useMemo(() => {
    if (kept) return kept;
    if (!(ready && dealtAt && dealtAt.user === currentUserId)) return null;
    const phoneSeen = seenOnPhone(currentUserId);
    const ranked = rankFeed(shown, [], comments, currentUserId, [], { followingIds, followEdges, users, seen: new Set(), seenOnPhone: phoneSeen, scores: feedScores(), demoted: demotedPosts() })
      .flatMap((i) => (i.type === 'post' ? [i.post] : []));
    // New first (Dec 19, owner: "if someone post I should be able to refresh my screen in that post will probably be
    // shown"): someone else's post from the last FRESH_MS that this phone has not shown you yet leads, newest first, and the
    // ranked order follows. One an admin pushed down is never lifted.
    const since = Date.now() - FRESH_MS;
    const down = demotedPosts();
    const fresh = (p: Post) => p.authorId !== currentUserId && Date.parse(p.createdAt) >= since && !phoneSeen.has(`p:${p.id}`) && !down.has(p.id);
    const lead = ranked.filter(fresh).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return [...lead, ...ranked.filter((p) => !fresh(p))].map((p) => p.id);
  }, [ready, dealtAt, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => {
    const byId = new Map(shown.map((p) => [p.id, p]));
    const dealt = order ?? [];
    const inDeal = new Set(dealt);
    // Posts that reach the phone after the deal: your own just posted at the top, newest first (as the Feed lands you
    // on yours), everyone else's at the end, so nothing above the reader's thumb moves.
    const later = shown.filter((p) => !inDeal.has(p.id)).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const mineLater = later.filter((p) => p.authorId === currentUserId);
    const theirsLater = later.filter((p) => p.authorId !== currentUserId);
    // A post brought up by "Posted — tap to see it" (lifted): first of all.
    const top = lifted.flatMap((id) => byId.get(id) ?? []);
    const up = new Set(top.map((p) => p.id));
    return [...top, ...[...mineLater, ...dealt.flatMap((id) => byId.get(id) ?? []), ...theirsLater].filter((p) => !up.has(p.id))];
  }, [shown, order, lifted, currentUserId]);
  // The order on show, kept for a picture of the tab (the website's only: the iPhone draws no picture of Posts).
  useEffect(() => { if (WEB_DISCOVER && !picture && order) lastDealt = { user: currentUserId, ids: list.map((p) => p.id) }; }, [picture, order, list, currentUserId]);
  return { list, ready: order !== null };
}

/**
 * Discover's Posts section: a PaneScroller (its own place, pull to refresh) whose rows are the posts, and, for someone in
 * a group, one quiet "Your groups" row at its top that opens their groups (Nov 28, owner: "maybe take out groups for
 * now": groups are not in Discover's row). `preview`: a picture of the tab (a thread's swipe back): nothing in it.
 */
export function DiscoverPosts({ paused, preview, picture = false, onRefresh, ...pane }: Omit<PaneScrollerProps, 'list' | 'children'> & { paused: boolean; preview: boolean;
  /**
   * A picture of the tab in a browser (WEB_DISCOVER: the Feed sliding in under a finger, or the tutorial's slide): the
   * cards as last dealt, drawn but never alive (no reveal, no redeal, no pull, no viewer).
   */
  picture?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { feedGroups, posts, currentUserId, actions, ready: appReady, snapshotShown, remoteLoaded, freshShown } = useApp();
  // Your groups, for the row at the top (the Feed's row asked for them; Discover does now).
  useEffect(() => { if (currentUserId && !preview && !picture) void actions.loadFeedGroups({ within: 10_000 }); }, [currentUserId, preview, picture]); // eslint-disable-line react-hooks/exhaustive-deps
  const [deal, setDeal] = useState(0);
  const [lifted, setLifted] = useState<string[]>([]);
  const { list, ready } = useDiscoverPosts(deal, lifted, picture);
  const { width: screenW } = useWindowDimensions();
  // For you's tip ask and this week's challenge, which the Feed dealt at fixed places (the tip after its third post, the
  // challenge after its sixth: its seventh page, counting the tip) and which Discover, in the Feed's place on the iPhone,
  // keeps at the same places: the same pages, unchanged, each as tall as a post's picture with its words in its middle,
  // as For you's filled the screen, and edge to edge under the band (the row's own padding given back). The challenge
  // page is the iPhone's only way to /challenge. Never in an empty feed (as For you).
  const challenge = useChallenge();
  // (On a computer, the website's: as tall as a card's picture there, in the gallery's column.)
  const pageH = Platform.OS === 'web' && screenW >= GALLERY.phoneUnder ? pictureSize(GALLERY.column, true).height : pictureHeight(screenW);
  const { submitTip } = actions;
  // (With the posts parted, postGapLook: each as tall as its words, even air above and below, so the blank left round them
  // never stands beside the separation as a second one.)
  const tall = postGapOn ? null : { minHeight: pageH };
  // Players to follow for someone following few (DiscoverPeopleStrip), once, after the ninth post: only with that many
  // posts, and only with somebody on it (no row at all otherwise). Not in a picture of the tab.
  const peopleStrip = useDiscoverPeopleStrip(!preview && !picture);
  const peopleHere = !!peopleStrip && !preview && !picture && list.length >= PEOPLE_AFTER;
  const forYouPages = useMemo<FeedSlot[]>(() => [
    { key: 'tip', after: TIP_AFTER, node: <View style={[styles.forYouPage, tall]}><TipPage onSubmit={submitTip} snug={postGapOn} /></View> },
    { key: 'challenge', after: CHALLENGE_AFTER, node: <View style={[styles.forYouPage, tall]}><ChallengePage challenge={challenge} snug={postGapOn} /></View> },
    ...(peopleHere ? [{ key: 'people', after: PEOPLE_AFTER, node: peopleStrip }] : []),
  ], [styles, pageH, submitTip, challenge, peopleHere, peopleStrip]); // eslint-disable-line react-hooks/exhaustive-deps
  const feed = useGalleryInPage({ posts: list, rollup: false, nearCount: 0, paused: paused || preview || picture, postsIn: ready, start: null, slots: list.length ? forYouPages : NO_SLOTS, everything: true, sim: 'dclip' });
  const { reopen } = feed;
  // (What you have seen is asked for alongside the posts, not after them: the deal that follows has it at once.)
  const pull = useMemo(() => (onRefresh ? async () => { void loadFeedScores({ force: true, userId: currentUserId }); try { return await onRefresh(); } finally { setLifted([]); setDeal((n) => n + 1); reopen(); } } : undefined), [onRefresh, reopen, currentUserId]);
  // Opened on the saved copy from last time (the app shows it at once, the server's fresh posts a moment later): when
  // the fresh load lands, Posts is dealt again, as For you is, so today's posts are not left under every post of
  // yesterday's. Unless the reader is already down the list: then what is new waits at its end until the next pull, so
  // nothing above the thumb moves. (Usually long before anyone looks: the app opens on Community.)
  const { offsetY, scrollRef } = pane;
  // A reel moved in from one of Posts' cards (features/motion/moveIn) shrinks back into that very card: a deal while it
  // covers Posts would take the card away under it. So, with moving in on, a deal that comes then waits until Posts is
  // back and the shrink has landed (HELD_DEAL_MS). Only while a moved-in reel is up: under any other page (or a sheet),
  // or on another tab, it deals as before, unseen, never a reshuffle a moment after you come back.
  const heldDeal = useRef<(() => void) | null>(null);
  const whenShown = useCallback((work: () => void) => {
    if (clipZoomOn() && reelOpenNow()) { heldDeal.current = work; return; }
    work();
  }, []);
  useFocusEffect(useCallback(() => {
    if (!heldDeal.current) return undefined;
    const t = setTimeout(() => { const work = heldDeal.current; heldDeal.current = null; work?.(); }, HELD_DEAL_MS);
    return () => clearTimeout(t);
  }, []));
  const dealtFromCopy = useRef(false);
  // (The fresh posts can come before the rest of the load, freshShown: then they are what is dealt, and nothing is dealt again for the rest.)
  useEffect(() => { if (!preview && !picture && snapshotShown && !remoteLoaded && !freshShown && ready) dealtFromCopy.current = true; }, [preview, picture, snapshotShown, remoteLoaded, freshShown, ready]);
  const freshIn = remoteLoaded || freshShown;
  useEffect(() => {
    if (!freshIn || !dealtFromCopy.current) return;
    dealtFromCopy.current = false;
    whenShown(() => {
      if ((offsetY?.value ?? 0) > 4) return;
      setDeal((n) => n + 1);
    });
  }, [freshIn]); // eslint-disable-line react-hooks/exhaustive-deps
  // Coming back to the app after a while (AWAY_REDEAL_MS) is a new visit, as For you's is: the posts fetched again, the
  // server asked afresh what you have seen (on any phone), and Posts dealt again from its top. A shorter trip away
  // leaves every post exactly where it was.
  const latest = useRef({ ready: appReady, currentUserId, remoteLoaded, actions });
  latest.current = { ready: appReady, currentUserId, remoteLoaded, actions };
  const awaySince = useRef<number | null>(null);
  useEffect(() => {
    if (preview || picture) return undefined;
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') { if (awaySince.current === null) awaySince.current = Date.now(); return; }
      const since = awaySince.current;
      awaySince.current = null;
      const data = latest.current;
      if (since === null || Date.now() - since < AWAY_REDEAL_MS || !data.ready) return;
      const me = data.currentUserId;
      void (async () => {
        // An open on the saved copy is already fetching again as the app comes back: not asked twice.
        await Promise.all([
          data.remoteLoaded || !isSupabaseConfigured ? data.actions.refresh({ quiet: true }) : undefined,
          loadFeedScores({ force: true, userId: me }),
        ]);
        if (latest.current.currentUserId !== me) return;
        whenShown(() => {
          if (latest.current.currentUserId !== me) return;
          setLifted([]);
          setDeal((n) => n + 1);
          reopen();
          scrollRef?.current?.scrollTo({ y: 0, animated: false });
        });
      })();
    });
    return () => sub.remove();
  }, [preview, picture, reopen, scrollRef, whenShown]);
  // "Posted — tap to see it" (the posting strip, which has already brought Discover up): your post at the very top and
  // Posts taken there. Kept until the post is on this phone; one that Posts never shows goes where it does show: a
  // group's to that group's feed, a session without a photo to Community's activity (the page scrolled to it), on the
  // website to the Feed's own Activities.
  const [reveal, setReveal] = useState<string | null>(null);
  useEffect(() => (preview || picture ? undefined : subscribeReveal((id) => { requestSection('/', 'posts'); setReveal(id); })), [preview, picture]);
  useEffect(() => {
    // Only once Posts is the section on show: asked from another tab with Discussions (or Activities) left on, Posts comes
    // in a moment after this (background work, the quicker press feel), and only the section on show is taken to its top.
    if (!reveal || !pane.active) return;
    const post = posts.find((p) => p.id === reveal);
    if (!post) return;
    setReveal(null);
    if (forDiscover(post)) {
      setLifted((was) => [post.id, ...was.filter((x) => x !== post.id)]);
      requestScrollToTop('/');
      return;
    }
    if (post.groupId) { openGroupFeed(post.groupId); return; }
    if (post.authorId === currentUserId && WEB_DISCOVER) { requestSection('/', 'activities'); requestScrollToTop('/'); return; }
    if (post.authorId === currentUserId) { askActivity(); goToTab('/discuss'); }
  }, [reveal, pane.active, posts, currentUserId]);
  const rows: PaneList<InPageRow> = { data: ready && !preview ? feed.data : NO_ROWS, renderItem: feed.renderItem, keyExtractor: feed.keyExtractor, onEndReached: picture ? undefined : feed.onEndReached, onViewableItemsChanged: feed.onViewableItemsChanged, viewabilityConfig: feed.viewabilityConfig, viewabilityPairs: feed.viewabilityPairs, onMoving: feed.onMoving, motionReports: feed.motionReports };
  const openGroups = useCallback(() => router.push('/groups'), []);
  // The section's own top: your groups (only when you are in one), else nothing: the first card brings its own air.
  // Read out as the row shows them: the first three by name, then how many more.
  const groupsSaid = feedGroups.length > 3 ? `${feedGroups.slice(0, 3).map((g) => g.name).join(', ')} and ${feedGroups.length - 3} more` : feedGroups.map((g) => g.name).join(', ');
  // Each tile's ring follows the tile's own corner (GroupTile: 30% of its size, in the theme's corner look), 2 out.
  const ringCorner = lookCorner(Math.round(GROUP_TILE * 0.3)) + 2;
  const groupsRow = feedGroups.length && !preview ? (
    <Press accessibilityRole="link" accessibilityLabel={`Your groups: ${groupsSaid}`} accessibilityHint="Opens your groups" onPress={openGroups} style={styles.groups}>
      <View style={styles.groupTiles}>
        {feedGroups.slice(0, 3).map((g, i) => <View key={g.id} style={[styles.groupTile, { borderRadius: ringCorner }, i > 0 && styles.groupTileOver]}><GroupTile name={g.name} look={g.look} size={GROUP_TILE} /></View>)}
      </View>
      <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.groupsText}>Your groups</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
    </Press>
  ) : null;
  // While the first deal waits (up to SEEN_WAIT_MS, or the app's first load), the cards in outline rather than a blank
  // page under the row, as Discussions shows its threads in outline (QuestionListSkeleton).
  const head = groupsRow || (!ready && !preview) ? <View>{groupsRow}{!ready && !preview ? <PostsSkeleton width={screenW} /> : null}</View> : <View />;
  return <><PaneScroller {...pane} onRefresh={picture ? undefined : pull} list={rows}>{head}</PaneScroller>{picture ? null : feed.viewerNode}</>;
}

const styleDefinitions = StyleSheet.create({
  // One quiet row, a finger's height: the first groups' small tiles overlapping, the words, a chevron. No box.
  groups: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  groupTiles: { flexDirection: 'row', alignItems: 'center' },
  groupTile: { borderWidth: 2, borderColor: colors.bg },
  groupTileOver: { marginLeft: -10 },
  groupsText: { ...typography.bodyStrong, color: colors.text, flex: 1, minWidth: 0 },
  // For you's tip and challenge pages in the list: over the row's own padding (useGalleryInPage's slot), so each page's
  // wash runs to the row's edges under its band rather than sitting in an inset box.
  forYouPage: { margin: -spacing.lg },
});
