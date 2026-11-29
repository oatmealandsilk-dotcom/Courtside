import { tapFastOn } from '@/features/navigation/pressV2';
import { useSimTrace } from '@/lib/simTrace';
import { asTabRoute } from '@/features/navigation/tabFocus';
import { COUNT_EDGE, FoldedWords, InstantMeta, RailShade, ReelCaption, ReelScrim, ReelWho, SwipeHint, swipedPastHint } from '@/components/ReelCaption';
import { useSuggestedPlayers } from '@/features/people/suggestions';
import { ThreadReplies } from '@/components/ThreadReplies';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { cropLayer } from '@/lib/crop';
import { router, useIsFocused as useRouteFocused, useNavigation } from 'expo-router';
// The navigation library's own focus hook, as the router's is underneath: the router's waits a draw for the
// navigation to load (for a redirect before it exists), so every screen using it drew itself a second time as
// it opened, before it could slide in. A screen always has its navigation.
import { useFocusEffect } from 'expo-router/build/react-navigation/core/useFocusEffect';
import { onOpenGroupFeed, tookGroupFeed } from '@/features/groups/openGroupFeed';
import { GroupTile } from '@/features/groups/GroupTile';
import { inGroupFeed } from '@/features/groups/groupFeed';
import { TOP_BAND_DROP, TOP_BAND_HEIGHT, TOP_BAND_TOP, TopBandContext } from '@/features/feed/topBand';
import { showRow } from '@/features/feed/topRowScroll';
import { GlassFadeScope, GlassFill, liquidGlass } from '@/components/ui/Glass';
import { TipBubble } from '@/components/TipBubble';
import { useTip } from '@/features/tips/tips';
import { useIsFocused } from '@/lib/useIsFocused';
import { useArrived } from '@/lib/useArrived';
import { useTourOpen } from '@/features/tour/tourStore';
import { goBack, onPageChange, sheetOnTop } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ShadeGradient } from '@/components/ui/ShadeGradient';
import { StatusBar } from 'expo-status-bar';
import { PinchZone } from '@/components/PinchZone';
import Reanimated, { Easing, cancelAnimation, FadeOut, ReduceMotion, runOnJS, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import * as haptics from '@/lib/haptics';

import { Avatar, Button, EmptyState } from '@/components/ui';
import { LevelPill } from '@/components/LevelPill';
import { ActivitiesStart, NearYouTag } from '@/components/ActivitiesStart';
import { FIND_PLAYERS_ROOM, FeedFindPlayers, useFindPlayersShown } from '@/components/FeedFindPlayers';
import { FollowPill } from '@/components/FollowPill';
import { START_UNDER, useNearYouAuthors } from '@/features/activity/nearYou';
import { useConnectRow } from '@/features/activity/autoLog';
import { QuestionCard } from '@/components/QuestionCard';
import { PostCard } from '@/components/PostCard';
import { BrandMark } from '@/components/BrandMark';
import { MarkDraw } from '@/components/MarkDraw';
import { Wash } from '@/components/Wash';
import { Heart } from '@/components/Heart';
import { MediaPostPage } from '@/components/MediaPostPage';
import { VerticalPager, type VerticalPagerHandle } from '@/components/VerticalPager';
import { subscribeReveal, subscribeScrollToTop } from '@/features/navigation/scrollToTop';
import { LikeButton } from '@/components/LikeButton';
import { RailSave, RailTap } from '@/components/RailButton';
import { RailGlyph } from '@/components/RailGlyph';
import { wantsOn } from '@/lib/useOptimisticToggle';
import { setFeedWarm, useCurtainDown } from '@/features/feed/warmup';
import { PRIME_CLIPS, PRIME_LOOK, useClipPrimer, usePreloadMore, type PrimeTarget } from '@/features/feed/preloadMore';
import { POSTERS_AHEAD, POSTERS_AHEAD_SLOW, usePostersAhead } from '@/features/feed/postersAhead';
import { REACH_BUILT_MAX, useFeedReach } from '@/features/feed/feedReach';
import { connectionIsQuick } from '@/lib/netSpeed';
import { subscribeFeedRefresh } from '@/features/feed/feedBus';
import { markFeedSwiped } from '@/features/feed/firstSwipe';
import { BAR_TUCK, barCompact, setBarCompact } from '@/features/navigation/barShrink';
import { BAR_OVERLAY_PX, useBarInset } from '@/features/navigation/barInset';
import { setFeedOnPicture } from '@/features/navigation/barOverMedia';
import { hasSessionStats, sessionOnly } from '@/features/activity/format';
import { MediaPlaceholder } from '@/components/MediaPlaceholder';
import { TipPage } from '@/components/TipPage';
import { isLive } from '@/features/stories/stories';
import { useInstantsOn } from '@/features/stories/instantsSwitch';
import { RemovedActions, RemovedNote } from '@/features/moderation/RemovedNote';
import { show as showToast } from '@/lib/toast';
import { ClipPlayback } from '@/components/ClipPlayback';
import { makeHeadStore, useSwipeFollow } from '@/features/feed/swipeFollow';
import { FollowClock } from '@/features/feed/FollowClock';
import { CAUGHT_UP, NEWEST_FIRST, rankFeed, sinkDemoted, type FeedItem, type RankContext } from '@/features/feed/rankFeed';
import { demotedPosts, onDemotedChange } from '@/features/feed/demoted';
import { feedScores, loadFeedScores } from '@/features/feed/feedScores';
import { loadSeen, markSeen, seenOnPhone } from '@/features/feed/seenPosts';
import { challengeFor, entriesFor } from '@/features/challenge/weekly';
import { ChallengePage } from '@/components/ChallengePage';
import { lockPageSwipe } from '@/features/navigation/swipeLock';
import { ACTIVITIES_KEY, FOR_YOU, closeFeedWindows, noteFeedPressIn, noteFeedReady, noteFeedShown, noteFeedSpot, noteFeedWhole, noteRowSwitch, requestFeedWindows, spotOf, spotOfPost, useFeedWindowsOn, useWindowsLeaving, useWindowsRising, windowsState, type Spot } from '@/features/feed/feedWindows';
import { FeedWindows, SnapFrame, WindowsClosedOnly, WindowsGround, WindowsLayer, WindowsRow, type WindowMeta } from '@/features/feed/FeedWindowsView';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '@/store/AppContext';
import { warmOpenOutside } from '@/features/share/openOutside';
import { shareLabel, sharePost } from '@/features/share/sharePost';
import type { Post } from '@/data/types';
import { confirmUnfollow } from '@/lib/confirm';
import { isSupabaseConfigured } from '@/lib/supabase';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { useSidePanel } from '@/features/feed/sidePanel';
import { CLOSE_MS, PAUSE_AT_FULL, SIDE_MIN_WINDOW, STAGE_EASING, STAGE_ON_ANDROID, begin as beginStage, clear as clearStage, currentY, getStage, markEnding, markLost, place as placeStage, stageGeometry, stageKeyOf, stageTop, useStageSelect, type StageSubject } from '@/features/feed/commentStage';
import { StageChromeContext, useStageMotion, useStageOwnerChrome, useStagePageChrome } from '@/features/feed/useStageMotion';
import { colors, radius, typography, spacing, font, lift, wordmarkFont } from '@/theme';
import { isTaggedIn } from '@/features/activity/sessionTags';
import { useAndroidBack } from '@/lib/androidBack';
import { TextScale } from '@/theme/textScale';
import { corner } from '@/theme/look';
import { ACTIVITIES_LOOK, isGalleryLook } from '@/features/activity/feedLooks/activitiesLook';
import { simAction } from '@/lib/simDriver';
import { ActivitiesList, hasPicture } from '@/features/activity/feedLooks/ActivitiesList';
import { InkButton, PLAIN_ABOVE, PLAIN_BELOW, PLAIN_MEASURE, PlainActions, PlainPage, TextAction, plainText } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { forced } from '@/features/noBoxes/demoForce';

/** No boxes (features/noBoxes): For you's last pages (#4) and an empty group (#5) as plain words, no card, wash or tile. */
const PLAIN = noBoxes(4);
const PLAIN_GROUP = noBoxes(5);

/**
 * The heart that blooms when you double tap a clip.
 *
 * Keyed on a counter rather than a boolean so tapping twice in a row replays
 * it — a boolean would already be true and the second tap would show nothing.
 */
/**
 * Something that can be tapped away: it shrinks and fades in one short move,
 * then tells its page it is gone. The page decides how long to remember that.
 */
/** Media the internet can reach: a file:// link only ever worked on the phone that made it. Every photo of a carousel too. */
const reachable = (p: { imageUrl?: string; videoUrl?: string; imageUrls?: string[] }) => [p.imageUrl, p.videoUrl, ...(p.imageUrls ?? [])].every((u) => !u || /^(https?:|data:|blob:)/.test(u));
/**
 * One for Activities: a session with its numbers, yours or by someone you follow, out on the feed (not archived, taken down or group-only).
 * For a new player (following fewer than five), also one by a player near them (`near`, features/activity/nearYou), marked "Near you".
 */
const isActivity = (p: Post, me: string | null | undefined, follows: Set<string>, near: Set<string>) =>
  !p.archived && !p.removed && !p.groupId && reachable(p) && !!p.session && hasSessionStats(p.session) && (p.authorId === me || follows.has(p.authorId) || near.has(p.authorId));

/**
 * One for Activities as a gallery (ACTIVITIES_LOOK 'gallery' or 'gallery-rollup', Nov 28): sessions only (Nov 28, owner: "why are non
 * activity stuff showing up on activity"; Apple Health and WHOOP auto-logs are sessions), from the same people isActivity draws from (you,
 * who you follow, and a new player's players near them), on the same rules (not archived, taken down or group-only, media the internet can
 * reach). A plain photo, video or text post is not one: it stays in For you, groups and profiles. A session by someone else shows only
 * with a photo or clip; your own sessions without one stay (the list shows them to you alone, as a row). In 'gallery-rollup' a session
 * without one by someone you follow stays too, exactly those isActivity takes (its numbers), for the day's "who played" row; a near
 * player's (not followed) never does.
 */
const inActivitiesGallery = (p: Post, me: string | null | undefined, follows: Set<string>, near: Set<string>): boolean =>
  !p.archived && !p.removed && !p.groupId && reachable(p) && !!p.session && (p.authorId === me || follows.has(p.authorId) || near.has(p.authorId))
  && (p.authorId === me || hasPicture(p) || (ACTIVITIES_LOOK === 'gallery-rollup' && follows.has(p.authorId) && hasSessionStats(p.session)));

/**
 * In the clip reel a clip in Activities opens (app/reel.tsx), a video posted as a post rather than as a clip (compose's "New post" with a
 * video, or a session's video: kind 'note' with a videoUrl) plays as a clip too: full screen and at once. As a post it would be a post's
 * page, its video waiting behind a play button: a second screen and a second tap (Nov 28, owner: "it should not take me to another screen
 * when then i have to tap again to watch the video"). For you, profiles and groups show it as a post, as before.
 */
const asReelClip = (p: Post): Post => (p.videoUrl && p.kind !== 'clip' ? { ...p, kind: 'clip' } : p);

/** When each page's post, thread or Instant was made, for putting new ones newest first. */
/**
 * What the ranking may know: who you follow, who follows you, profiles, what
 * you have seen (this visit, on this phone before, and on any phone as the
 * server says), how posts have been watched, and which an admin pushed to the
 * bottom (never your own).
 */
function rankContext(data: Pick<RankContext, 'users'> & { currentUserId: string | null; followingIds: string[]; followEdges: { followerId: string; followingId: string }[] }, seen: Set<string>): RankContext {
  // How posts have been watched, as last loaded; asked again (once a minute old) for the next deal.
  void loadFeedScores({ userId: data.currentUserId });
  return { followingIds: data.followingIds, followEdges: data.followEdges, users: data.users, seen, seenOnPhone: seenOnPhone(data.currentUserId), scores: feedScores(), demoted: demotedPosts() };
}

/** For you comes back dealt afresh, from the top, after the app has been away this long (Instagram does the same). */
const AWAY_REDEAL_MS = 10 * 60_000;
/** How long the first deal waits for the server to say what you have seen on other phones, at most. */
const SEEN_WAIT_MS = 1500;
/** A page on screen at least this long has been seen; less is a page flown past in the middle of a fling. */
const GLANCE_MS = 300;
/** How many older pages "You're all caught up" asks for by itself each time For you is dealt (40 posts a page). */
const LINE_PAGES = 3;

/** "the past 3 days": how far back the posts "You're all caught up" speaks for go. */
function pastDays(days: number) {
  if (days <= 1) return 'the past day';
  if (days < 14) return `the past ${days} days`;
  if (days < 60) return `the past ${Math.round(days / 7)} weeks`;
  return 'the past few months';
}

function madeAt(data: { posts: { id: string; createdAt: string }[]; questions: { id: string; createdAt: string }[]; stories: { id: string; createdAt: string }[] }) {
  const at = new Map<string, number>();
  for (const p of data.posts) at.set(`p:${p.id}`, Date.parse(p.createdAt));
  for (const q of data.questions) at.set(`q:${q.id}`, Date.parse(q.createdAt));
  for (const st of data.stories) at.set(`h:${st.id}`, Date.parse(st.createdAt));
  return (key: string) => at.get(key) ?? 0;
}

function TapAway({ onHidden, label, children, style }: { onHidden: () => void; label: string; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const gone = useSharedValue(0);
  const press = useSharedValue(0);
  const pop = useSharedValue(0);
  const hover = useSharedValue(0);
  // Touch down: it gives a hair, like a button. Release: a small lift, then
  // gone in one short fade-and-shrink — between a plain snap and a bounce.
  const anim = useAnimatedStyle(() => ({
    opacity: 1 - gone.value,
    transform: [{ scale: (1 - 0.04 * press.value + 0.02 * pop.value + 0.04 * hover.value) * (1 - 0.2 * gone.value) }, { translateY: -3 * gone.value }],
  }));
  return (
    <Reanimated.View style={anim}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={6}
        style={style}
        onHoverIn={() => { hover.value = withTiming(1, { duration: 120 }); }}
        onHoverOut={() => { hover.value = withTiming(0, { duration: 120 }); }}
        onPressIn={() => { haptics.untap(); press.value = withTiming(1, { duration: 50 }); }}
        onPressOut={() => { press.value = withTiming(0, { duration: 80 }); }}
        onPress={() => {
          pop.value = withSequence(withTiming(1, { duration: 60 }), withTiming(0, { duration: 80 }));
          gone.value = withDelay(50, withTiming(1, { duration: 220 }, (finished) => { if (finished) runOnJS(onHidden)(); }));
        }}
      >{children}</Pressable>
    </Reanimated.View>
  );
}


/**
 * `played` is the feed's own record of the last burst shown: a page rebuilt
 * later (scrolled out of the window and back, or the feed re-dealt) mounts
 * with the same token and stays still instead of hearting again untapped.
 */
function LikeBurst({ token, played }: { token: number; played: { current: number } }) {
  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!token || token <= played.current) return;
    played.current = token;
    scale.setValue(0.5);
    opacity.setValue(1);
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 60, bounciness: 12 }),
      Animated.sequence([
        Animated.delay(220),
        Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: true }),
      ]),
    ]).start();
  }, [token, played, scale, opacity]);

  if (!token) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', opacity }]}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <Ionicons name="heart" size={112} color="rgba(255,255,255,0.94)" />
      </Animated.View>
    </Animated.View>
  );
}

/**
 * Show one player's things as a feed of their own (clips, posts or tagged
 * posts; or, for yourself, the posts you archived), or a given list of posts
 * in that order (a court's).
 */
export type FeedScope =
  | { userId: string; set: 'own' | 'clips' | 'activity' | 'tagged' | 'archived'; start?: string; ids?: undefined; groupId?: undefined; activities?: undefined; reel?: undefined }
  // `reel`: the clip reel a clip in Activities opens (app/reel.tsx): every video in it plays as a clip (asReelClip).
  | { ids: string[]; start?: string; reel?: boolean; userId?: undefined; set?: undefined; groupId?: undefined; activities?: undefined }
  // Activities (Oct 4): posts with a session's stats on them, yours and the people you follow, newest first, as Strava's feed.
  | { activities: true; start?: undefined; ids?: undefined; userId?: undefined; set?: undefined; groupId?: undefined; reel?: undefined }
  // A group's own feed (migrations 67 and 74): everything its members post, and what was shared to it only, newest first, under the Feed's top row.
  | { groupId: string; start?: undefined; ids?: undefined; userId?: undefined; set?: undefined; activities?: undefined; reel?: undefined };

/**
 * One person's posts (a profile's grid: own, clips, activity, tagged, your archive) or a court's (ids), in the grid's
 * own order, and where the tapped one sits: the deal Home makes for such a feed (rerank, below), as a plain function so
 * the feed can also start on it (Home's first draw). Not for a group's feed or Activities, which are dealt as they arrive.
 */
function dealScoped(data: { posts: Post[]; currentUserId: string | null }, scope: FeedScope): { order: string[]; active: number } {
  const { ids, userId, set } = scope;
  const byId = ids ? new Map(data.posts.map((p) => [p.id, p])) : null;
  const mine = ids && byId
    ? ids.flatMap((id) => { const p = byId.get(id); return p && !p.archived && !p.removed ? [p] : []; })
    : data.posts
      // Archived posts only ever in your own archive's set, opened from the Archive page.
      .filter((p) => (set === 'archived'
        ? p.archived && p.authorId === userId && userId === data.currentUserId
        // A group-only post is let in only when it is the one that was tapped (a notification, Saved, a link), so it opens in place.
        : !p.archived && (!p.groupId || p.id === scope.start) && (set === 'tagged' ? isTaggedIn(p, userId!) : p.authorId === userId && (set === 'clips' ? p.kind === 'clip' : set === 'activity' ? !!p.session && hasSessionStats(p.session) : !sessionOnly(p) || p.id === scope.start))))
      // In the grid's own order: pinned first, then newest (the archive's set is newest first only),
      // so a pinned post opens where its tile sits and a swipe goes on in the grid's order.
      .sort((a, b) => (set === 'archived' ? 0 : Number(!!b.pinned) - Number(!!a.pinned)) || Date.parse(b.createdAt) - Date.parse(a.createdAt));
  // One person's posts (a profile's grid, a court's) stay exactly in the grid's order: that is what makes it a push, not a take-down.
  const order = mine.map((p) => `p:${p.id}`);
  return { order, active: Math.max(0, scope.start ? order.indexOf(`p:${scope.start}`) : 0) };
}

/** What a deal was made from (Home's dealOnce): the same feed is not dealt twice. */
const dealStamp = (ready: boolean, me: string | null, scope?: FeedScope) =>
  `${ready}:${me}:${scope?.userId ?? ''}:${scope?.set ?? ''}:${scope?.ids?.join(',') ?? ''}:${scope?.groupId ?? ''}:${scope?.activities ? 'a' : ''}`;

/** What the Feed's top row needs to know from the feed under it: whether a picture fills the top, and whether the chrome is put away. */
export interface FeedChrome { picture: boolean; hidden: boolean; /** Pinched in: the words are put away (the comments stage fades the row by itself). */ pinched: boolean }

/**
 * Only a post shared with everyone is dealt into For you; one shared to a
 * group only stays in that group's feed. One an admin took down (migration
 * 108) is in no feed: its author and admins see it only on its author's
 * own pages, marked.
 */
/**
 * A clip whose video never finished uploading (no video, no picture): to
 * anyone but its author it would only be a grey box, so only its author sees
 * it. The demo's stand-in clips are drawn as court cards on purpose and stay.
 */
const unfinishedClip = (p: Post, me: string | null | undefined) =>
  isSupabaseConfigured && p.kind === 'clip' && !p.videoUrl && !p.imageUrl && !p.imageUrls?.length && p.authorId !== me;
/**
 * A page that fills the top of the screen with a real picture (a clip or an Instant with its media):
 * the Feed's top row reads white over it, and the bar turns dark. The demo's court cards are the
 * page's own light ground. The same rule as Home's `topOnPicture` (keep the two alike), for every page
 * of the feed at once (the swipe followed: features/feed/swipeFollow).
 */
const onPictureLook = (item: FeedItem | undefined) => (item?.type === 'hit'
  ? !!(item.story.imageUrl || item.story.videoUrl)
  : item?.type === 'post' && item.post.kind === 'clip' && !!(item.post.videoUrl || item.post.thumbnailUrl || item.post.imageUrl));
const forYou = (p: { imageUrl?: string; videoUrl?: string; imageUrls?: string[]; groupId?: string; removed?: unknown; session?: unknown; kind?: string; mediaLabel?: string }) => reachable(p) && !p.groupId && !p.removed && !sessionOnly(p);

// On a phone — the app or a phone's browser — a vertical clip fills the whole
// page, edge to edge. The tall 9:16 box in the middle is for computer windows.
const phone = Platform.OS !== 'web' || !isDesktopBrowser();
/** How many pages either side of the one open get their stand-in with the feed itself, on a phone (see the pages below). */
const STAND_IN_REACH = 4;

/**
 * The rail's icons and their sizes, matched by eye rather than by number: a
 * heart, a bubble, an arrow, a bookmark and three dots each read as about
 * 26pt of glyph at these sizes, where equal sizes made the heart look biggest.
 * Drawn by RailGlyph, every outline the same weight (RAIL_STROKE).
 */
const RAIL_ICONS = [['heart', 31], ['bubble', 29], ['share', 30], ['bookmark', 28], ['dots', 26]] as const;
/**
 * The rail stands a little above the words' bottom line (Oct 4, owner: the dots sat too low,
 * crowding the tab bar; Oct 24 again: "a bit too low"), and every item takes the same slot (Oct 24,
 * owner: "Buttons aren't spaced well": a count under one and none under the next made the gaps
 * uneven). Each slot is a glyph box, then room for a count whether or not one shows, so the icons
 * fall one every RAIL_SLOT + the rail's gap, the way TikTok's rail does.
 */
const RAIL_DROP = 16;
const RAIL_GLYPH = 32;
const RAIL_SLOT = RAIL_GLYPH + 2 + 16;
/**
 * Something of yours taken down: the pill in the top row with "Why? See the
 * rules · Ask for a review" under it. Your page starts below the two, by
 * their measured height (this guess until they are drawn: a two-line pill
 * and a one-line card).
 */
const REMOVED_GUESS = 92;

/**
 * A post's page bottom on a computer, where no tab bar floats over it: the
 * same for a written post and a photo post, so "Add a comment…" sits on one
 * line on both (on a phone both keep clear of the bar instead).
 */
const POST_BOTTOM = 32;

/**
 * A hit's photo at its own shape. A tall one fills the page; a wide one (a
 * computer's camera, say) sits in a wide box across the middle rather than
 * being cropped down to a strip of it. `onShape` tells the page which, so the
 * comments stage shrinks the box rather than the whole page.
 */
function HitPicture({ uri, onShape }: { uri: string; onShape?: (wide: boolean) => void }) {
  const [wide, setWide] = useState<boolean | null>(null);
  const latestShape = useRef(onShape);
  latestShape.current = onShape;
  useEffect(() => {
    let live = true;
    const known = (isWide: boolean) => { if (!live) return; setWide(isWide); latestShape.current?.(isWide); };
    Image.getSize(uri, (w, h) => known(w > h), () => known(false));
    return () => { live = false; };
  }, [uri]);
  if (wide) {
    return (
      <View style={[StyleSheet.absoluteFill, { justifyContent: 'center', backgroundColor: '#000' }]}>
        <ExpoImage accessibilityIgnoresInvertColors source={{ uri }} style={{ width: '100%', aspectRatio: 4 / 3 }} contentFit="contain" cachePolicy="memory-disk" />
      </View>
    );
  }
  return <ExpoImage accessibilityIgnoresInvertColors source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />;
}

/** A feed page's key: "p:<id>", "h:<id>", "q:<id>", or the page's kind ("tip", "challenge"). */
const keyOf = (i: FeedItem) => (i.type === 'post' ? `p:${i.post.id}` : i.type === 'hit' ? `h:${i.story.id}` : i.type === 'question' ? `q:${i.question.id}` : i.type);

/** Where a view sits in the window right now, read straight from it (no wait); null if it can't say. */
function readRect(node: unknown): { x: number; y: number; width: number; height: number } | null {
  const box = (node as { getBoundingClientRect?: () => { x?: number; left?: number; y?: number; top?: number; width: number; height: number } } | null)?.getBoundingClientRect?.();
  if (!box || !(box.width > 0) || !(box.height > 0)) return null;
  return { x: box.x ?? box.left ?? 0, y: box.y ?? box.top ?? 0, width: box.width, height: box.height };
}

/**
 * In a browser, the words that opened the comments get the focus back after
 * only if they had it from the keyboard: given back after a click, the focus
 * would sit on them and the space bar would open the comments again instead
 * of pausing the clip.
 */
function keyboardFocus(node: unknown): unknown {
  const el = node as { matches?: (selector: string) => boolean } | null;
  try { return el?.matches?.(':focus-visible') ? el : null; } catch { return null; }
}

/** A page's cover (its skeleton or poster) leaving once the picture is in. */
const COVER_OUT = FadeOut.duration(180);

/** The words, buttons and mark over a clip fade as it goes onto the comments stage; a browser finds them by this mark, inside the page on the stage only (useStageMotion.web). */
const STAGE_CHROME = (Platform.OS === 'web' ? { dataSet: { stageChrome: '1' } } : {}) as object;

/**
 * Every clip, photo and Instant page that is built (the one on screen and
 * those either side) sits in one of these, always (adding or taking away a
 * parent around a player rebuilds it, and the video with it). On the comments
 * stage the page shrinks into the room above the sheet, all of it as one
 * picture, with black behind it: the same black in every theme, a video
 * frame's own (DESIGN.md). The black is there from the tap, on the animation
 * thread, before Home has redrawn; the page covers it until it moves. Never
 * clipped or rounded: a clipped box around a moving native video froze its
 * picture (see VerticalPager).
 *
 * It also works out, once for the page, how faded the words, buttons, mark
 * and sound disc over it are (StageChromeContext): only the page on the
 * stage, and only this Home's, ever fades.
 */
function StagePage({ owner, stageKey, staged, onNode, children }: { owner: string; stageKey: string; staged: boolean; onNode: (key: string, node: unknown) => void; children: React.ReactNode }) {
  const motion = useStageMotion('page', { owner, stageKey });
  const black = useStageMotion('black', { owner, stageKey });
  const chrome = useStagePageChrome(owner, stageKey);
  const motionRef = motion.ref;
  const setNode = useCallback((node: unknown) => { motionRef?.(node); onNode(stageKey, node); }, [motionRef, onNode, stageKey]);
  return (
    <StageChromeContext.Provider value={chrome}>
      <Reanimated.View ref={black.ref as never} pointerEvents="none" style={[stageStyles.blackStage, black.style]} />
      <Reanimated.View ref={setNode as never} style={[stageStyles.page, staged && Platform.OS === 'web' ? (stageStyles.moving as object) : null, motion.style]}>
        {children}
      </Reanimated.View>
    </StageChromeContext.Provider>
  );
}

/**
 * The words and buttons over a page, or its mark: they fade as their own page
 * goes onto the comments stage (see StagePage), and the words and buttons go
 * with a pinch-out too (`immersion`).
 */
function ChromeLayer({ immersion, style, pointerEvents, children }: { immersion?: SharedValue<number>; style?: StyleProp<ViewStyle>; pointerEvents?: 'box-none' | 'none'; children: React.ReactNode }) {
  const chrome = useContext(StageChromeContext);
  const fade = useAnimatedStyle(() => {
    const gone = immersion ? immersion.value : 0;
    return { opacity: (1 - gone) * (chrome ? chrome.value : 1), transform: [{ translateY: 14 * gone }] };
  });
  // The glass in it (the level pill, See stats) stands down for a plain fill while it fades (Oct 22 sweep, item 5).
  const shown = useDerivedValue(() => (1 - (immersion ? immersion.value : 0)) * (chrome ? chrome.value : 1));
  return <Reanimated.View {...STAGE_CHROME} pointerEvents={pointerEvents} style={[style, fade]}><GlassFadeScope value={shown}>{children}</GlassFadeScope></Reanimated.View>;
}

const stageStyles = StyleSheet.create({
  page: { flex: 1 },
  // Only while it moves: a browser keeps the moving page on its own layer.
  moving: { willChange: 'transform' } as object,
  // Unseen until the page on top of it is on the stage.
  blackStage: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000', opacity: 0 },
});

// Only a browser builds the Feed out of sight before it is first shown (see `warming`), so only a browser asks the
// router here. On the phone the answer was never used, yet asking it redrew the whole Feed each time a page opened or
// closed over the tabs, before that page could slide in (Oct 10, owner: "the buttons like the settings. msg notifications, etc respond too slow").
/** Which Feed on show last set the bottom bar's tuck, so only it gives the bar back its words on leaving. */
let barHolder: string | null = null;
/**
 * The Feed the holder took the tuck from while that one had not yet heard it was covered (taps answering sooner tell
 * the tab on show as background work: a post opened from For you puts its own feed on show first), so that one still
 * gives the bar its words back when it hears, as it did when it heard first.
 */
let barTakenFrom: string | null = null;

const useRouteFocusedInBrowser: () => boolean = Platform.OS === 'web' ? useRouteFocused : () => true;

/** A first answer still on its way as Activities comes on show is waited for this long before its start page is left out for the visit. */
const ACTS_GRACE_MS = 250;

function Home({ scope, topRow, paused, onChrome, onSwipe, row }: {
  previewSection?: string;
  /** Told when a finger's own swipe lands on a new page: given only on the Feed tab itself (For you and its group feeds), never on a one-person or one-court feed (post/[id] and the like). */
  onSwipe?: () => void;
  scope?: FeedScope;
  /** The For you / groups row sits over the top: the per-page mark gives it the room. */
  topRow?: boolean;
  /** Another feed (a group's) is over this one: nothing plays. */
  paused?: boolean;
  onChrome?: (chrome: FeedChrome) => void;
  /** How far the Feed's top row is away (0 shown, 1 gone): this feed's scroll moves it while it is the one on show (features/feed/topRowScroll). */
  row?: SharedValue<number>;
} = {}) {
  const styles = useThemedStyles(styleDefinitions);
  // The US Open ground is navy; the green wordmark sinks into it, white does not.
  const { theme } = useTheme();
  const app = useApp();
  const { posts, questions, comments, stories, users, currentUserId, saved, actions, ready: appReady, followingIds, mutedIds, blockedIds, conversations } = app;
  // Whether this feed's page has slid in (a profile's grid, a court's clips) or a moment has passed (the tab): see the stand-ins below.
  const arrived = useArrived();
  // A guest's Feed (guest mode, Oct 17) is dealt once guest mode's posts are in, not from the empty list before them.
  const ready = appReady && (!app.isGuest || app.guestLoaded);
  // Instants are held back (features/stories/instantsSwitch, owner Oct 8): none dealt in and none
  // shown until the server's switch says so. Read by the deals through a ref, as `latest` is.
  const instantsOn = useInstantsOn() === true;
  const instantsRef = useRef(instantsOn);
  instantsRef.current = instantsOn;
  // Activities for a new player: sessions posted by players near them too (features/activity/nearYou),
  // and a first page with the ways in (ActivitiesStart). Read by rerank through a ref, as `latest` is.
  const nearAuthors = useNearYouAuthors(!!scope?.activities);
  const nearRef = useRef(nearAuthors);
  nearRef.current = nearAuthors;
  const currentUser = users.find((u) => u.id === currentUserId);
  // Everyone by id, so each page finds its author in one step rather than scanning every player.
  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  // Taps answering sooner (pressV2's TAP_FAST: admins first): one person's or a court's feed (a profile's grid
  // tile, a post opened from anywhere) is dealt in its very first draw, so the page slides in already on the post
  // tapped. Before, it was first drawn empty ("Nothing here yet") and dealt two draws later, once the router's
  // focus hook had caught up: the whole feed drawn three times before the post showed (Nov 4, owner: "profile grid
  // video ... EVERY FUCKING THING TAKES WAY TOO LONG TO RESPOND").
  const [firstDeal] = useState(() => (scope && !scope.groupId && !scope.activities && ready && tapFastOn() ? dealScoped(app, scope) : null));
  const [active, setActive] = useState(firstDeal?.active ?? 0);
  const orderRef = useRef<string[]>([]);
  // The words over a clip end 16pt above the floating tab bar on every phone:
  // the bar stands on the home-indicator inset, which differs phone to phone,
  // so the words (and the rail beside them) are placed from the same number.
  // A computer has no bar there and keeps the phone's usual spot.
  const barInset = useBarInset();
  const wordsBottom = (barInset || BAR_OVERLAY_PX) + 6;
  // A swipe on to the next clip tucks the bar down a little (labels fade); the
  // words and the rail go down with it, so the gap stays 16 rather than
  // growing to 28 and lifting the words into the picture. Phones only.
  const follow = barInset > 0 ? BAR_TUCK : 0;
  const tuckStyle = useAnimatedStyle(() => ({ transform: [{ translateY: follow * barCompact.value }] }));

  // Pinch out on a clip or hit and everything but the picture goes away —
  // caption, buttons, wordmark, sound disc; pinch in brings it all back.
  const [immersive, setImmersive] = useState(false);
  const pager = useRef<VerticalPagerHandle>(null);
  // Comments docked on the right of a computer screen: the viewer gives up
  // their width on its right, so the clip sits centred in the space that is
  // left, the words on the left stay where they were (sliding the whole viewer
  // left put them under the sidebar, cut mid-word) and the buttons on the right
  // sit just beside the panel instead of under it.
  const viewer = useRef<View>(null);
  const sidePanel = useSidePanel();
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = viewer.current as unknown as HTMLElement | null;
    if (!node?.style) return;
    node.style.transition = 'padding-right 300ms cubic-bezier(.22,.61,.36,1)';
    node.style.paddingRight = sidePanel ? `${sidePanel}px` : '';
  }, [sidePanel]);
  useEffect(() => subscribeScrollToTop((tab) => { if (tab === '/') pager.current?.scrollToTop(); }), []);
  // Locking in has a feel to it: the picture gives a small push and settles
  // with a spring while the overlays sink away; locking out is the reverse.
  const immersion = useSharedValue(0);
  const punch = useSharedValue(1);
  const lock = (on: boolean) => {
    if (on === immersive) return;
    setImmersive(on);
    haptics.tap();
    if (on) setBarCompact(true);
    // One quick snap: the overlays go, the picture gives a short push and settles — no bounce.
    immersion.value = withTiming(on ? 1 : 0, { duration: 180 });
    punch.value = withSequence(withTiming(on ? 1.03 : 0.97, { duration: 80 }), withTiming(1, { duration: 110 }));
  };
  // Android's Back while pinched in brings the words and buttons back first (the feed in front only).
  useAndroidBack(() => { if (!immersive || paused) return false; lock(false); return true; });
  // The wordmark and the thread logo can be tapped away, page by page: the
  // one you tapped goes; the next page still has its own.
  const [hiddenMarks, setHiddenMarks] = useState<Set<string>>(() => new Set());
  const hideMark = (key: string) => setHiddenMarks((prev) => new Set(prev).add(key));
  const pictureStyle = useAnimatedStyle(() => ({ transform: [{ scale: punch.value }] }));
  // A swipe on after a pinch: the next page's words and buttons ease back over
  // the pinch's own 180 ms rather than popping in all at once (Oct 22 sweep, item 25).
  useEffect(() => {
    setImmersive(false);
    if (immersion.value > 0) immersion.value = withTiming(0, { duration: 180, easing: Easing.out(Easing.quad) });
    punch.value = 1;
  }, [active, immersion, punch]);
  const [visit, setVisit] = useState(firstDeal ? 1 : 0);
  const focused = useIsFocused();
  // A finger's own swipe to another clip: the first-clip hint goes for good (Nov 27), then the Feed's own note of it.
  const onSwiped = useCallback(() => { swipedPastHint(); onSwipe?.(); }, [onSwipe]);
  // Also, however many you follow, while the "Connect your watch" card has something to offer (owner, Oct 6). The
  // watch tip never opens Activities on this page by itself (owner, Oct 29, "2-4" / "Ship", without that change):
  // it shows when you are on this page. Once there, it stays: following your tenth player, or connecting, from it never pulls it out from under you.
  // Those two are only final once heard (switches, connections, this phone's Not now and Got it): decided as
  // Activities comes on show, with a short grace for a first answer on its way; one heard after the feed is up
  // waits until it is out of sight at its top, so no page is ever slipped in over the one being read (review, Oct 28).
  const connectRow = useConnectRow();
  const actsShown = !!scope?.activities && !paused && focused;
  const actsCameAt = useRef<number | null>(null);
  if (!actsShown) actsCameAt.current = null;
  else if (actsCameAt.current === null) actsCameAt.current = Date.now();
  const actsStartKept = useRef(false);
  if (!actsStartKept.current && !!scope?.activities && ready) {
    if (followingIds.length < START_UNDER) actsStartKept.current = true;
    else if (connectRow.known && connectRow.offer
      && (actsShown ? Date.now() - (actsCameAt.current ?? 0) < ACTS_GRACE_MS : active === 0)) actsStartKept.current = true;
  }
  const actsStart = !!scope?.activities && actsStartKept.current;
  // Their sessions are asked for once a visit, as Activities opens (the feed's own load holds only the newest few posts).
  const askedNear = useRef(false);
  useEffect(() => {
    if (!actsStart || askedNear.current) return;
    askedNear.current = true;
    void actions.loadRecentSessionPosts();
  }, [actsStart, actions]);
  // The top row follows this feed's scroll while it is the feed on show, the way Instagram's
  // header does (Oct 22, owner): forward takes it out with the finger, back brings it in. A hold,
  // a tap to pause, a pull to refresh, the first page, coming back to the Feed or switching its
  // words bring it back. See features/feed/topRowScroll.
  const liveRow = paused ? undefined : row;
  const liveRowRef = useRef(liveRow);
  liveRowRef.current = liveRow;
  const rowBackOnPause = useCallback((p: boolean) => { if (p) showRow(liveRowRef.current); }, []);
  useEffect(() => { if (focused) showRow(liveRow); }, [focused, liveRow]);
  // The comments stage (see commentStage): which page, if any, is on it.
  // `owner` tells this Home from another one under or over it (a scoped feed).
  const owner = useRef(`home:${Math.random().toString(36).slice(2)}`).current;
  // Read as one short line of what Home acts on, so it redraws only when one of those changes.
  const stageLine = useStageSelect((s) => (s && s.owner === owner ? `${s.key}|${s.mode}|${s.covered}|${s.lost}|${PAUSE_AT_FULL && s.full}` : ''));
  const myStage = useMemo(() => (stageLine ? getStage() : null), [stageLine]);
  // A scoped feed's back tile fades with the words when this feed's page goes onto the stage.
  const scopeBackFade = useStageMotion('chrome', { owner });
  // The same fade as a value, so the tile's glass is a plain fill while it fades (Oct 22 sweep, item 5).
  const scopeBackShown = useStageOwnerChrome(owner);
  // Whether this Home is the page on show, for a stage's checks that run later (a timer).
  const focusedNow = useRef(focused);
  focusedNow.current = focused;
  // The bottom bar's tuck (words hidden) belongs to the Feed: leaving it for
  // another tab or a page on top gives the bar back its words, and coming
  // back puts the Feed's tuck back as it was. Switching between For you and a
  // group inside the Feed leaves the bar alone, and so does a see-through
  // sheet over the Feed (a clip's comments, Share, the post menu, Likes…):
  // the Feed is still the page you are on, so the bar stays exactly as it
  // was. Only if that sheet gives way to a real page does the bar get its words.
  // Either way it changes with the page, never as a move of its own after it (setBarCompact's
  // withPage, Oct 25 audit: the bar rose and sank on every tap off and back onto the Feed).
  const keptDuck = useRef<number | null>(null);
  const stopWaiting = useRef<(() => void) | null>(null);
  useEffect(() => {
    stopWaiting.current?.();
    stopWaiting.current = null;
    if (!focused || paused) return;
    const from = barHolder;
    barHolder = owner;
    barTakenFrom = from !== owner ? from : null;
    if (keptDuck.current !== null) { setBarCompact(keptDuck.current > 0.5, { withPage: true }); keptDuck.current = null; barTakenFrom = null; }
    const giveBack = () => {
      keptDuck.current = barCompact.value;
      if (barHolder !== owner) {
        if (barTakenFrom === owner) { barTakenFrom = null; setBarCompact(false, { withPage: true }); }
        return;
      }
      barHolder = null;
      setBarCompact(false, { withPage: true });
    };
    return () => {
      if (focusedNow.current) return;
      if (!sheetOnTop()) { giveBack(); return; }
      const stop = onPageChange(() => {
        if (focusedNow.current || sheetOnTop()) return;
        stop();
        if (stopWaiting.current === stop) stopWaiting.current = null;
        giveBack();
      });
      stopWaiting.current = stop;
    };
  }, [focused, paused, owner]);
  useEffect(() => () => { stopWaiting.current?.(); }, []);
  const navigation = useNavigation();
  // Gone (a scoped feed closed with pages over it, say): a stage it put up goes with it, so no other feed is left faded or unable to open comments.
  useEffect(() => () => { if (getStage()?.owner === owner) clearStage(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // While the tutorial's tips sit over the Feed, its clips hold still and
  // silent under the dim, and their clock doesn't count that time as watched.
  // The clip starts once the dim lifts.
  const touring = useTourOpen();
  // Whether Home has been the tab on screen at all yet this time round.
  const shownOnce = useRef(false);
  if (focused) shownOnce.current = true;
  // In a browser the Feed is built out of sight shortly after the app opens
  // (see the tabs' web layout). Until you first come to it, only the first
  // clip fetches, and only its opening: enough to start at once, without
  // spending anyone's data on clips they may never open. A picture of the
  // Feed sliding in under a finger is not this (its route is the one on screen).
  const routeFocused = useRouteFocusedInBrowser();
  const warming = Platform.OS === 'web' && !scope && !routeFocused && !shownOnce.current;
  const latest = useRef(app);
  latest.current = app;
  const [order, setOrder] = useState<string[]>(() => firstDeal?.order ?? []);
  orderRef.current = order;
  // Every page you have seen this session (on screen a moment, see GLANCE_MS); the next deal puts these at the very end.
  const seenNow = useRef(new Set<string>());
  // Feed signals, for a smarter feed later: how long each page is on your
  // screen while the feed is in front and the app is open, and whether you
  // swiped past it within a second and a half. Sent when you move on.
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useEffect(() => { const sub = AppState.addEventListener('change', (next) => setAppActive(next === 'active')); return () => sub.remove(); }, []);
  const viewing = useRef<{ key: string; since: number } | null>(null);
  const signalKind = (key: string) => (key.startsWith('p:') ? 'post' : key.startsWith('h:') ? 'hit' : key.startsWith('q:') ? 'question' : null);
  const endViewing = useRef(() => undefined as void);
  endViewing.current = () => {
    const view = viewing.current;
    viewing.current = null;
    if (!view) return;
    const kind = signalKind(view.key);
    if (!kind) return;
    const seconds = (Date.now() - view.since) / 1000;
    // A page flown past in the middle of a fling was never really looked at: not a look, nor a skip.
    if (seconds * 1000 < GLANCE_MS) return;
    actions.noteFeedSignal({ kind, id: view.key.slice(2), seen: true, watched: seconds, skipped: seconds < 1.5 });
  };
  const tappedAuthor = (key: string) => {
    const kind = signalKind(key);
    if (kind) actions.noteFeedSignal({ kind, id: key.slice(2), profileTap: true });
  };
  useEffect(() => () => endViewing.current(), []);

  // Re-rank when the session itself changes, not every time this screen regains
  // focus — otherwise stepping into a thread and back would reshuffle the feed
  // and throw you to the top.
  const rankedFor = useRef<string | null>(firstDeal ? dealStamp(ready, currentUserId, scope) : null);
  // Which session posts Activities was last dealt from (ids, sorted), so a new one is noticed.
  const actsDealt = useRef<string | null>(null);
  // When the main feed was last dealt, so a pull knows what is new since.
  const dealtAt = useRef<number | null>(null);
  // Counts For you's deals, so the tip and the challenge are placed afresh with each one and stay put in between (see `feed`).
  const dealCount = useRef(0);
  // The newest post you have not seen put in under "You're all caught up" since the last deal (placeArrivals), in ms.
  const unseenBelow = useRef<number | null>(null);
  // Builds the page order from whatever is loaded; a pull-to-refresh asks for it again.
  const seen = seenNow;
  const rerank = useCallback((remount = true, fresh = false) => {
      const data = latest.current;
      if (scope) {
        // One person's things, newest first, opened on the one that was tapped;
        // or a court's posts, in exactly the order its grid shows them.
        const { groupId } = scope;
        if (scope.activities) {
          const follows = new Set(data.followingIds);
          const acts = data.posts
            .filter((p) => isActivity(p, data.currentUserId, follows, nearRef.current))
            .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
          actsDealt.current = acts.map((p) => p.id).sort().join(',');
          // Newest first; anything an admin pushed to the bottom after all of it.
          setOrder(sinkDemoted(acts.map((p) => `p:${p.id}`), demotedPosts()));
          setActive(0);
          setVisit((v) => v + 1);
          return;
        }
        if (!groupId) {
          // One person's posts or a court's (dealScoped, as the first draw deals them).
          const one = dealScoped(data, scope);
          setOrder(one.order);
          setActive(one.active);
          setVisit((v) => v + 1);
          return;
        }
        const group = data.feedGroups.find((g) => g.id === groupId);
        const mine = data.posts.filter((p) => inGroupFeed(p, groupId, group) && reachable(p)).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        // A group's feed: anything an admin pushed to the bottom goes after all of it.
        const dealt = sinkDemoted(mine.map((p) => `p:${p.id}`), demotedPosts());
        setOrder(dealt);
        // A group's feed opens on its newest (it has no tapped post to start on).
        setActive(0);
        setVisit((v) => v + 1);
        return;
      }
      // A post whose picture or video is a link only its author's phone could
      // open (an upload that never finished) is left out of the deal.
      const ranked = rankFeed(data.posts.filter(forYou), data.questions.filter((q) => !q.source && !q.removed), data.comments, data.currentUserId, instantsRef.current ? data.stories.filter((st) => isLive(st)) : [], rankContext(data, seen.current)).flatMap((i) =>
        i.type === 'post' ? [`p:${i.post.id}`] : i.type === 'question' ? [`q:${i.question.id}`] : i.type === 'hit' ? [`h:${i.story.id}`] : i.type === 'caught-up' ? [CAUGHT_UP] : [],
      );
      // Two parts (rankFeed): what you have not seen yet, "You're all caught
      // up", then what you have. Everything below only ever moves pages within
      // the first part: nothing you have seen is lifted above something new.
      const line = ranked.indexOf(CAUGHT_UP);
      const fresh1 = line < 0 ? ranked : ranked.slice(0, line);
      const earlier = line < 0 ? [] : ranked.slice(line);
      const notSeen = new Set(fresh1);
      // Something of yours from the last few minutes, not seen yet, goes first,
      // so a fresh post is right there. Newest first there is no such hold: what
      // you post goes to the top the moment it has landed (liftToTop, below),
      // and from then on it sits by its time like everyone else's. Holding your
      // own day's posts above everything put other people's newer posts pages
      // down after a pull. Once you have seen it, it is one of the posts you have seen.
      const justMine: string[] = NEWEST_FIRST ? [] : data.posts
        .filter((p) => p.authorId === data.currentUserId && !p.archived && !p.removed && !p.groupId && Date.now() - Date.parse(p.createdAt) < 5 * 60_000 && notSeen.has(`p:${p.id}`))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .map((p) => `p:${p.id}`);
      const top = [...justMine, ...fresh1.filter((k) => !justMine.includes(k))];
      // The feed always opens on a clip (unless something of yours just
      // landed): the first clip you have not seen is brought to the front.
      // With none left to see, it opens on "You're all caught up".
      // Newest first, the newest post leads whatever it is.
      if (!justMine.length && !NEWEST_FIRST) {
        const postKind = new Map(data.posts.map((p) => [`p:${p.id}`, p.kind]));
        const storyVideo = new Set(data.stories.filter((st) => st.videoUrl).map((st) => `h:${st.id}`));
        const isClip = (k: string) => postKind.get(k) === 'clip' || storyVideo.has(k);
        // A refresh opens on a different clip from the one just watched (that
        // one has been seen, so it is below the line already).
        const previous = fresh ? orderRef.current[0] : undefined;
        const first = top.findIndex((k) => isClip(k) && k !== previous && !seen.current.has(k));
        if (first > 0) top.unshift(...top.splice(first, 1));
      }
      // After a pull, everything made since the feed was last dealt leads,
      // newest first — a new thread or Instant too, not left in its usual slot
      // a few pages down. Something older that has only just reached this
      // phone (a profile or a search brought it in) keeps its place by date.
      if (fresh && dealtAt.current !== null) {
        const had = new Set(orderRef.current);
        const made = madeAt(data);
        const since = dealtAt.current - 30 * 60_000;
        const lead = top.filter((k) => !had.has(k) && made(k) > since).sort((a, b) => made(b) - made(a));
        if (lead.length) { const rest = top.filter((k) => !lead.includes(k)); top.splice(0, top.length, ...lead, ...rest); }
      }
      const final = [...top, ...earlier];
      dealtAt.current = Date.now();
      dealCount.current += 1;
      unseenBelow.current = null;
      setOrder(final);
      setActive(0);
      if (remount) setVisit((v) => v + 1);
  }, [scope?.userId, scope?.set, scope?.start, scope?.ids?.join(','), scope?.groupId, scope?.activities]); // eslint-disable-line react-hooks/exhaustive-deps
  // Something of yours has just landed (saved, its picture or video hosted),
  // or "Posted — tap to see it" on the strip: its page goes to the very top
  // and the feed is taken there. Only that page moves; nothing else is dealt
  // again. A post still going up is never in the feed: it plays from the
  // internet once it is there, never from the file still being shrunk and
  // sent on this phone (two readers of one big video at once is how a phone
  // runs out of memory). The strip across the top shows how it is going.
  const liftToTop = useCallback((key: string) => {
    setOrder((prev) => [key, ...prev.filter((k) => k !== key)]);
    setActive(0);
    setVisit((v) => v + 1);
  }, []);
  useEffect(() => subscribeReveal((id) => {
    if (scope) return;
    const data = latest.current;
    // A post shared to a group never goes into For you (the row switches to its group instead).
    if (data.posts.some((p) => p.id === id && p.groupId)) return;
    const key = data.posts.some((p) => p.id === id) ? `p:${id}` : data.stories.some((st) => st.id === id) ? `h:${id}` : null;
    offStage(() => { if (key) liftToTop(key); else rerank(); });
  }), [scope, rerank, liftToTop]); // eslint-disable-line react-hooks/exhaustive-deps
  // For you's first deal waits (briefly) to know what you have already seen: the "Loading" page meanwhile, not "quiet".
  const [awaitingSeen, setAwaitingSeen] = useState(false);
  const dealOnce = useCallback(() => {
    const stamp = dealStamp(ready, currentUserId, scope);
    if (rankedFor.current === stamp) return;
    rankedFor.current = stamp;
    // For you is dealt from what you have seen: this phone's own list (read
    // from the phone in a moment) and the server's, for other phones and
    // earlier visits (asked alongside the opening load). Both are waited for,
    // the server at most a second and a half; without it, this phone's list.
    if (!scope && ready && currentUserId) {
      const me = currentUserId;
      setAwaitingSeen(true);
      void Promise.all([loadSeen(me), Promise.race([loadFeedScores({ userId: me }), new Promise((resolve) => setTimeout(resolve, SEEN_WAIT_MS))])]).then(() => {
        // Overtaken by a later deal (another account, the load finishing): that one says when it is done.
        if (rankedFor.current !== stamp) return;
        setAwaitingSeen(false);
        rerank();
      });
      return;
    }
    setAwaitingSeen(false);
    rerank();
  }, [ready, currentUserId, scope?.userId, scope?.set, scope?.ids?.join(','), scope?.groupId, scope?.activities, rerank]);
  // A group's feed takes its posts as they arrive: the first page from the
  // server deals it; after that, an older page goes on the end and anything
  // newer goes in just after the page on screen, so nothing moves under you.
  const groupOf = scope?.groupId ? app.feedGroups.find((g) => g.id === scope.groupId) : undefined;
  const groupKeys = useMemo(() => {
    const g = scope?.groupId;
    if (!g) return '';
    return posts.filter((p) => inGroupFeed(p, g, groupOf) && reachable(p)).map((p) => p.id).sort().join(',');
  }, [posts, scope?.groupId, groupOf]);
  useEffect(() => {
    if (!scope?.groupId || !groupKeys) return;
    if (!orderRef.current.length || activeRef.current === 0) { rerank(); return; }
    const data = latest.current;
    const byId = new Map(data.posts.map((p) => [p.id, p]));
    const made = (k: string) => Date.parse(byId.get(k.slice(2))?.createdAt ?? '') || 0;
    setOrder((prev) => {
      const have = new Set(prev);
      const add = groupKeys.split(',').map((id) => `p:${id}`).filter((k) => !have.has(k)).sort((a, b) => made(b) - made(a));
      if (!add.length) return prev;
      // The last page by time (one pushed to the bottom is last whatever its time).
      const down = demotedPosts();
      const timed = prev.filter((k) => !down.has(k.slice(2)));
      const last = made(timed[timed.length - 1] ?? prev[prev.length - 1]);
      const older = add.filter((k) => made(k) <= last);
      const newer = add.filter((k) => made(k) > last);
      // Just after the page on screen, found by its key: `active` counts `feed`, which leaves out hidden players.
      const on = prev.indexOf(activeKeyRef.current ?? '');
      const at = on >= 0 ? on + 1 : Math.min(prev.length, activeRef.current + 1);
      return sinkDemoted([...prev.slice(0, at), ...newer, ...prev.slice(at), ...older], down, at);
    });
  }, [groupKeys]); // eslint-disable-line react-hooks/exhaustive-deps
  // Activities take a session post as it arrives (yours just shared, or one
  // from someone you follow), the way a group's feed does: dealt again while
  // you are on its first page (so "No activities yet" gives way to your
  // first), otherwise put in just after the page on screen, newest first,
  // so nothing moves under you. Before, it was dealt once and never again.
  const actKeys = useMemo(() => {
    if (!scope?.activities) return '';
    const follows = new Set(followingIds);
    return posts.filter((p) => isActivity(p, currentUserId, follows, nearAuthors)).map((p) => p.id).sort().join(',');
  }, [posts, followingIds, currentUserId, scope?.activities, nearAuthors]);
  useEffect(() => {
    // Not until the first deal, and not when nothing changed since the last.
    if (!scope?.activities || actsDealt.current === null || actKeys === actsDealt.current) return;
    if (!orderRef.current.length || activeRef.current === 0) { rerank(); return; }
    actsDealt.current = actKeys;
    const data = latest.current;
    const byId = new Map(data.posts.map((p) => [p.id, p]));
    const made = (k: string) => Date.parse(byId.get(k.slice(2))?.createdAt ?? '') || 0;
    setOrder((prev) => {
      const have = new Set(prev);
      const add = (actKeys ? actKeys.split(',') : []).map((id) => `p:${id}`).filter((k) => !have.has(k)).sort((a, b) => made(b) - made(a));
      if (!add.length) return prev;
      const on = prev.indexOf(activeKeyRef.current ?? '');
      const at = on >= 0 ? on + 1 : Math.min(prev.length, activeRef.current + 1);
      return sinkDemoted([...prev.slice(0, at), ...add, ...prev.slice(at)], demotedPosts(), at);
    });
  }, [actKeys]); // eslint-disable-line react-hooks/exhaustive-deps
  // Opening a group's feed asks the server for its newest page; nearing the
  // end of what is loaded asks for the next, older one, until there is no more.
  const groupNext = useRef<string | null | undefined>(undefined);
  const groupAsking = useRef(false);
  const askGroupPage = useCallback((before?: string) => {
    const g = scope?.groupId;
    if (!g || groupAsking.current) return;
    groupAsking.current = true;
    void latest.current.actions.loadFeedGroupPosts(g, before)
      .then((next) => { groupNext.current = next; })
      .finally(() => { groupAsking.current = false; });
  }, [scope?.groupId]);
  useEffect(() => { if (scope?.groupId) askGroupPage(); }, [scope?.groupId, askGroupPage]);
  useEffect(() => {
    if (!scope?.groupId || !ready) return;
    const next = groupNext.current;
    if (!next || active < order.length - 5) return;
    askGroupPage(next);
  }, [active, order.length, scope?.groupId, ready, askGroupPage]);
  useFocusEffect(dealOnce);
  // In a browser the Feed is built out of sight a moment after the app opens
  // (see the tabs' web layout), before you have been to it. It is dealt then
  // too, as it is on the phone, so its first clip loads before you arrive;
  // only from the account's own posts, never the stand-in demo ones, which
  // are dropped once the real ones are in and would leave the Feed empty.
  const dataIn = !isSupabaseConfigured || app.remoteLoaded || app.snapshotShown;
  useEffect(() => { if (Platform.OS === 'web' && !scope && !routeFocused && dataIn) dealOnce(); }, [dealOnce, routeFocused, scope, dataIn]);
  /**
   * Pages that reach this phone after For you was dealt (an older page as you
   * near the end, the fresh load after an open on the saved copy), put in
   * without moving anything above the page on screen. `dealt` is rankFeed's
   * order, "You're all caught up" in it. The ones you have not seen go above
   * "You're all caught up" while that is still below you (`soon`: within the
   * next two pages; otherwise just above it), or, once you are on it or past
   * it, just after the page on screen; the ones you have seen go on the end.
   */
  const placeArrivals = (prev: string[], dealt: string[], soon: boolean) => {
    const have = new Set(prev);
    const cut = dealt.indexOf(CAUGHT_UP);
    const add = (cut < 0 ? dealt : dealt.slice(0, cut)).filter((k) => !have.has(k));
    const tail = (cut < 0 ? [] : dealt.slice(cut + 1)).filter((k) => !have.has(k));
    if (!add.length && !tail.length) return prev;
    // Where you are, by the page on screen's key (`active` counts `feed`, which has the tip and challenge pages in it):
    // the nearest page at or above it that is in the order.
    let here = -1;
    for (let i = Math.min(activeRef.current, feedRef.current.length - 1); i >= 0 && here < 0; i -= 1) here = prev.indexOf(keyOf(feedRef.current[i]));
    const line = prev.indexOf(CAUGHT_UP);
    const at = line < 0 ? (soon ? Math.min(prev.length, here + 2) : prev.length)
      : line > here ? (soon ? Math.min(line, here + 2) : line)
      : here + 1;
    // Ones you have not seen going in under "You're all caught up" (you were on it or past it): the
    // newest of them is where "You've seen all new posts from …" has to stop (caughtUpDays).
    if (line >= 0 && line <= here && add.length) {
      const ids = new Set(add.filter((k) => k.startsWith('p:')).map((k) => k.slice(2)));
      for (const p of latest.current.posts) {
        if (!ids.has(p.id)) continue;
        const made = Date.parse(p.createdAt);
        if (Number.isFinite(made) && made > (unseenBelow.current ?? -Infinity)) unseenBelow.current = made;
      }
    }
    // Anything an admin pushed to the bottom stays the very last, below what you have seen that came in now.
    return sinkDemoted([...prev.slice(0, at), ...add, ...prev.slice(at), ...tail], demotedPosts(), here + 1);
  };
  /**
   * Nearing "You're all caught up", or the end of what is loaded: the next
   * page of older posts is asked for, so anything in it you have not seen
   * comes before the line (or, once you are on the line, straight after it).
   * From the line, a few pages at most each time the feed is dealt
   * (LINE_PAGES): someone who has seen everything sits on it every time they
   * open the app, and asking again with every page that lands would fetch
   * the whole history. Past the line, only near the end, never on every
   * swipe through Earlier posts. The pages already in front of you are left
   * exactly as they are — re-ranking here would throw you back to the top.
   */
  const lineAt = order.indexOf(CAUGHT_UP);
  const lineAsks = useRef<{ deal: number; cursors: Set<string> }>({ deal: -1, cursors: new Set() });
  useEffect(() => {
    if (scope || !ready || !order.length) return;
    // Where the line is in `feed` (what `active` counts: the tip and the challenge are in it, too).
    const card = lineAt < 0 ? -1 : feedRef.current.findIndex((i) => i.type === 'caught-up');
    const nearEnd = active >= feedRef.current.length - 5;
    const nearLine = card >= 0 && active >= card - 5 && active <= card + 1;
    if (!nearEnd && !nearLine) return;
    if (!nearEnd) {
      // One count per page asked for: swipes while a page is on its way ask for that same page.
      if (lineAsks.current.deal !== dealCount.current) lineAsks.current = { deal: dealCount.current, cursors: new Set() };
      const cursor = latest.current.feed.cursor ?? '';
      if (!lineAsks.current.cursors.has(cursor)) {
        if (lineAsks.current.cursors.size >= LINE_PAGES) return;
        lineAsks.current.cursors.add(cursor);
      }
    }
    // Kept even when you swipe on (or back up) meanwhile: the store has moved
    // past this page, so dropping it would skip it. Asks while it loads get
    // the same page, and what is already in the feed is not added twice.
    // Only another account signed in meanwhile lets it go.
    const asker = latest.current.currentUserId;
    void latest.current.actions.loadMorePosts().then((fresh) => {
      if (latest.current.currentUserId !== asker || !fresh.length) return;
      const hidden = new Set([...latest.current.blockedIds, ...latest.current.mutedIds]);
      // The new page is ranked on its own and put in (placeArrivals);
      // nothing already in the feed moves.
      const data = latest.current;
      const dealt = rankFeed(fresh.filter((p) => !p.archived && !hidden.has(p.authorId) && forYou(p)), [], data.comments, data.currentUserId, [], rankContext(data, seenNow.current))
        .flatMap((i) => (i.type === 'post' ? [`p:${i.post.id}`] : i.type === 'caught-up' ? [CAUGHT_UP] : []));
      setOrder((prev) => placeArrivals(prev, dealt, false));
    });
    // The feed's own actions never change; asking for them by name here would
    // re-run this on every render for nothing.
  }, [active, order.length, lineAt, scope, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opened on the saved copy from last time: when the fresh load lands, what
  // is new is dealt in just ahead of where you are. The page in front of you
  // and the ones you have seen stay exactly where they were.
  const dealtFromCopy = useRef(false);
  useEffect(() => { if (app.snapshotShown && !app.remoteLoaded && order.length) dealtFromCopy.current = true; }, [app.snapshotShown, app.remoteLoaded, order.length]);
  useEffect(() => {
    if (!app.remoteLoaded || !dealtFromCopy.current || scope) return;
    dealtFromCopy.current = false;
    offStage(dealFresh);
  }, [app.remoteLoaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const dealFresh = () => {
    const data = latest.current;
    const hidden = new Set([...data.blockedIds, ...data.mutedIds]);
    const have = new Set(orderRef.current);
    // The same threads as a full deal (rerank): never one pulled in from another community.
    const ranked = rankFeed(data.posts.filter((p) => forYou(p) && !p.archived && !hidden.has(p.authorId)), data.questions.filter((q) => !q.source && !q.removed), data.comments, data.currentUserId, instantsRef.current ? data.stories.filter((st) => isLive(st)) : [], rankContext(data, seenNow.current))
      .flatMap((i) => (i.type === 'post' ? [`p:${i.post.id}`] : i.type === 'question' ? [`q:${i.question.id}`] : i.type === 'hit' ? [`h:${i.story.id}`] : i.type === 'caught-up' ? [CAUGHT_UP] : []));
    const fresh = ranked.filter((k) => !have.has(k));
    if (!fresh.length) return;
    // With nothing shown yet (Home has not been on screen, or, newest first,
    // its first clip has not started): the feed is simply dealt again, so
    // the best of what is new (newest first: the newest) is the first thing
    // you see. The app opens on Community, so the feed can be loaded and
    // ready long before anyone has looked at it. Otherwise the new pages go
    // in just after the one on screen (placeArrivals), and nothing you have
    // seen is put above anything you have not.
    if (activeRef.current === 0 && (!shownOnce.current || (NEWEST_FIRST && !playable))) { rerank(); return; }
    if (!NEWEST_FIRST) { setOrder((prev) => placeArrivals(prev, ranked, true)); return; }
    const made = madeAt(data);
    const dealt = [...fresh].sort((a, b) => made(b) - made(a));
    setOrder((prev) => {
      // Placed from the page on screen's key: `active` counts `feed`, which has the tip and challenge pages in it and hidden players out.
      const on = prev.indexOf(activeKeyRef.current ?? '');
      const at = Math.min(prev.length, (on >= 0 ? on : activeRef.current) + (NEWEST_FIRST ? 1 : 2));
      // Anything an admin pushed to the bottom stays the very last.
      return sinkDemoted([...prev.slice(0, at), ...dealt.filter((k) => !prev.includes(k)), ...prev.slice(at)], demotedPosts(), at);
    });
  };

  // Something of yours just landed: straight to the top (see liftToTop). With
  // no page named, the feed is dealt again.
  // The lift waits for the page to be here. Under Create the feed reads the app a moment late
  // (AppStateLater), so a lift could come before the post itself: the feed went to its top while
  // the old first page was still there, and the new post then landed above it, out of view (the
  // website's scroller keeps the page on screen where it is).
  const pendingLift = useRef<string | null>(null);
  const isHere = (key: string) => {
    const data = latest.current;
    const id = key.slice(2);
    return key.startsWith('p:') ? data.posts.some((p) => p.id === id) : key.startsWith('h:') ? data.stories.some((st) => st.id === id) : true;
  };
  useEffect(() => subscribeFeedRefresh((key) => {
    if (scope) return;
    pendingLift.current = null;
    if (key?.startsWith('p:') && latest.current.posts.some((p) => p.id === key.slice(2) && p.groupId)) return;
    if (key && !isHere(key)) { pendingLift.current = key; return; }
    offStage(() => { if (key) liftToTop(key); else rerank(); });
  }), [scope, rerank, liftToTop]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const key = pendingLift.current;
    if (!key || scope || !isHere(key)) return;
    pendingLift.current = null;
    // A post shared to a group never goes into For you (as above).
    if (key.startsWith('p:') && posts.some((p) => p.id === key.slice(2) && p.groupId)) return;
    offStage(() => liftToTop(key));
  }, [posts, stories]); // eslint-disable-line react-hooks/exhaustive-deps
  // Pulling down on the first page fetches what is new and starts the feed over from the top.
  // Pull-to-refresh: fetch what is new, rank the pages again in place (the
  // pager is holding the feed down and brings it back itself), and give the
  // new first pages a short beat to draw before the feed comes back up.
  // The shape of a page before it is in: a round stand-in where the picture
  // will be, the name beside it, and the column of buttons down the right.
  // No brand on any of them (Oct 28, owner: "Also rn scrolling fast on the feed I almost immediatly
  // get hit with loading screen"): the big CourtSide name and mark a stand-in used to carry read as
  // the app's own loading screen. A clip's stand-in now shows the clip's cover instead (holdCover,
  // in the pages below), and a post's only quiet grey shapes. Built once each, so the dozens of
  // held pages cost nothing when the feed re-renders on a tap.
  const insets = useSafeAreaInsets();
  // How tall the removed notice over each post of yours is, once drawn, so the post starts under it.
  const [removedTall, setRemovedTall] = useState<Record<string, number>>({});
  const noteRemovedTall = useCallback((id: string, h: number) => {
    setRemovedTall((m) => (Math.abs((m[id] ?? -1) - h) < 1 ? m : { ...m, [id]: h }));
  }, []);
  // A photo or video post's shape: who at the top, the picture's frame (its cover in it, when
  // there is one), the words, and the row of buttons under them. A written post's: who, then lines
  // of words, then the buttons (it has no picture, so no frame).
  const postBones = useCallback((frame: 'none' | 'empty' | string) => (
    <View style={[styles.holdPost, { paddingTop: insets.top + 66 }]}>
      <View style={[styles.author, { alignSelf: 'stretch', marginBottom: 10 }]}>
        <View style={[styles.boneAvatar, { width: 40, height: 40, borderRadius: 20 }]} />
        <View style={{ gap: 6 }}><View style={[styles.bone, { width: 130 }]} /><View style={[styles.bone, { width: 90, height: 10 }]} /></View>
      </View>
      {frame === 'none' ? (
        <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 6 }}>
          <View style={[styles.bone, { width: '92%' }]} /><View style={[styles.bone, { width: '86%' }]} /><View style={[styles.bone, { width: '74%' }]} /><View style={[styles.bone, { width: '48%' }]} />
        </View>
      ) : (
        <View style={styles.boneFrame}>
          {frame === 'empty' ? null : <ExpoImage accessibilityIgnoresInvertColors source={{ uri: frame }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={0} />}
        </View>
      )}
      {frame === 'none' ? null : <View style={{ alignSelf: 'stretch', gap: 8, marginTop: 12 }}><View style={[styles.bone, { width: '80%' }]} /><View style={[styles.bone, { width: '55%' }]} /></View>}
      <View style={styles.boneRow}>
        <Ionicons name="heart-outline" size={32} color={colors.textMuted} />
        <Ionicons name="chatbubble-outline" size={29} color={colors.textMuted} />
        <Ionicons name="arrow-redo-outline" size={29} color={colors.textMuted} />
        <Ionicons name="bookmark-outline" size={28} color={colors.textMuted} />
        <Ionicons name="ellipsis-horizontal" size={28} color={colors.textMuted} />
      </View>
    </View>
  ), [styles, insets.top]);
  const skeletonPost = useMemo(() => postBones('empty'), [postBones]);
  const skeletonWritten = useMemo(() => postBones('none'), [postBones]);
  // A clip's or hit's shape: who at the bottom left, the words, the buttons down the right (over its cover, when it has one).
  const skeletonClip = useMemo(() => (
    <>
      {/* The same boxes the live page uses, so every stand-in sits exactly where the real thing lands (tucked with the bar, too). */}
      <Reanimated.View style={[styles.caption, { bottom: wordsBottom }, tuckStyle]}>
        <View style={styles.author}>
          <View style={styles.boneAvatar} />
          <View style={[styles.bone, { width: 110, height: 14 }]} />
        </View>
        <View style={{ gap: 6 }}><View style={[styles.bone, { width: '85%' }]} /><View style={[styles.bone, { width: '55%' }]} /></View>
        <View style={[styles.bone, { width: 90, height: 10 }]} />
      </Reanimated.View>
      <Reanimated.View style={[styles.actions, { bottom: wordsBottom + RAIL_DROP }, tuckStyle]}>
        {RAIL_ICONS.map(([name, size]) => (
          <View key={name} style={styles.action}>
            {/* No shadow here: the shadow lifts white glyphs off a video, and on the plain page it only reads as a smudge. */}
            <View style={styles.glyphBox}><RailGlyph name={name} size={size} color={colors.textFaint} edge={false} /></View>
          </View>
        ))}
      </Reanimated.View>
    </>
  ), [styles, wordsBottom, tuckStyle]);
  const warmWaiters = useRef<(() => void)[]>([]);
  const firstReadyRef = useRef(false);
  const activeRef = useRef(active);
  activeRef.current = active;
  const refreshFeed = useCallback(async () => {
    showRow(liveRowRef.current);
    // This resolves only once the fresh load has been drawn (the store waits
    // for that itself), so the ranking below reads the new posts. Waiting here
    // for "any change at all" used to give up early — a message or a like
    // arriving mid-fetch counted — and ranked the old list.
    // What you have seen on other phones (and on this one) is asked afresh too, so the new deal puts it below the line.
    await Promise.all([actions.refresh(), loadFeedScores({ force: true, userId: latest.current.currentUserId })]);
    // How to wait is chosen once, here, from how quickly clips have been
    // loading: on a quick connection the feed holds until the new first clip
    // is ready (about a second at most) and lands on it playing; on a slow one
    // it comes straight back and waits on the new first clip's cover. Either
    // way there is one waiting screen, never two.
    const quickNow = connectionIsQuick();
    rerank(false, true);
    // In a browser the scroller snaps back to the page it was resting on —
    // the old first page, now further down below the new ones — so the feed
    // is taken back up to the newest. A phone's own scroller never does this.
    if (Platform.OS === 'web') setTimeout(() => { if (activeRef.current !== 0) pager.current?.scrollToTop(); }, 150);
    await new Promise<void>((resolve) => {
      const done = () => { clearTimeout(t); resolve(); };
      // A pull that holds longer than a beat feels stuck: about a second at most, then the feed comes back.
      const t = setTimeout(done, quickNow ? 1200 : 400);
      setTimeout(() => { if (firstReadyRef.current) done(); else warmWaiters.current.push(done); }, 80);
    });
    await new Promise<void>((resolve) => setTimeout(resolve, 120));
  }, [actions, rerank]);

  // Coming back to the app after a while (AWAY_REDEAL_MS) is a new visit: For
  // you is fetched and dealt again from the top, the server asked afresh what
  // you have seen (on any phone), so what you watched before you left, or
  // since on another phone, is below the line. A shorter trip away leaves
  // every page exactly where it was.
  const awaySince = useRef<number | null>(null);
  useEffect(() => {
    if (scope) return undefined;
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') { if (awaySince.current === null) awaySince.current = Date.now(); return; }
      const since = awaySince.current;
      awaySince.current = null;
      const data = latest.current;
      if (since === null || Date.now() - since < AWAY_REDEAL_MS || !data.ready || !orderRef.current.length) return;
      const me = data.currentUserId;
      void (async () => {
        // An open on the saved copy is already fetching again as the app comes back: not asked twice.
        await Promise.all([
          data.remoteLoaded || !isSupabaseConfigured ? data.actions.refresh({ quiet: true }) : undefined,
          loadFeedScores({ force: true, userId: me }),
        ]);
        if (latest.current.currentUserId !== me) return;
        offStage(() => rerank(true, true));
      })();
    });
    return () => sub.remove();
  }, [scope, rerank]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * People worth following, best first: anyone who has interacted with you
   * (liked or commented on your posts, or messaged you), then coaches, then
   * players from your city. Never anyone you already follow or have blocked.
   */
  // Someone you follow from the strip stays on it, now saying Following, the
  // way Instagram does — vanishing the moment you tap read as the tap failing.
  // The strip forgets them when the feed is dealt again.
  const [followedHere, setFollowedHere] = useState<string[]>([]);
  useEffect(() => { setFollowedHere([]); }, [visit]);
  const suggestions = useSuggestedPlayers({ keep: followedHere });

  // Blocked and muted players disappear from the feed entirely. A muted
  // player's own posts, opened from their profile, still show: mute only
  // keeps them out of the feeds you scroll (a court's reel is one of those).
  const keepMuted = scope?.userId;
  const feedItems = useMemo<FeedItem[]>(() => {
    const hidden = new Set([...blockedIds, ...mutedIds.filter((id) => id !== keepMuted)]);
    const following = new Set(followingIds);
    // A private account is only in your feed once they have let you follow.
    // In a group's feed the server has already decided (migration 74): a private member's posts come only to members who follow them, or shared to the group only.
    const unfollowedPrivate = new Set<string>();
    if (!scope?.groupId) for (const u of users) if (u.isPrivate && u.id !== currentUserId && !following.has(u.id)) unfollowedPrivate.add(u.id);
    // The group-only post that was tapped (Saved, search, a message) still opens: the server sent it because you are in that group.
    const away = (authorId: string, post?: { id: string; groupId?: string | null }) => hidden.has(authorId) || (unfollowedPrivate.has(authorId) && !(post?.groupId && post.id === scope?.start));
    // Found by id in one step each, not by scanning every post for every page.
    const postById = new Map(posts.map((p) => [p.id, p]));
    const storyById = new Map(stories.map((st) => [st.id, st]));
    const questionById = new Map(questions.map((q) => [q.id, q]));
    return order.flatMap<FeedItem>((key) => {
      if (key === CAUGHT_UP) return [{ type: 'caught-up' as const }];
      const id = key.slice(2);
      if (key.startsWith('p:')) {
        const post = postById.get(id);
        // In your archive's own set an archived post is the point, and one you
        // unarchive from there stays on screen rather than vanishing under you.
        // A post shared to a group only is only ever in that group's feed,
        // whatever else asked for it; a group's feed also holds its members'
        // posts to everyone.
        if (post && post.groupId && post.groupId !== scope?.groupId && !scope?.userId && !scope?.ids) return [];
        // Taken down by an admin (migration 108): only on its author's own pages (which its author and admins alone can open), marked.
        if (post?.removed && !scope?.userId) return [];
        // A clip still without its video: only its author sees it (or the one tapped open, so a link never lands on nothing).
        if (post && unfinishedClip(post, currentUserId) && post.id !== scope?.start) return [];
        return post && !away(post.authorId, post) && (!post.archived || scope?.set === 'archived') ? [{ type: 'post' as const, post: scope?.reel ? asReelClip(post) : post }] : [];
      }
      if (key.startsWith('h:')) {
        // A hit leaves the feed the moment it expires or is put away, and every one while Instants are hidden.
        if (!instantsOn) return [];
        const story = storyById.get(id);
        return story && !away(story.authorId) && isLive(story) ? [{ type: 'hit' as const, story }] : [];
      }
      const question = questionById.get(id);
      return question && !away(question.authorId) && !question.removed ? [{ type: 'question' as const, question }] : [];
    });
  }, [order, posts, questions, stories, blockedIds, mutedIds, users, currentUserId, followingIds, scope?.set, scope?.groupId, scope?.start, scope?.reel, keepMuted, instantsOn]);
  // This week's challenge, and its top clips so far. They are settled once
  // per visit: a like arriving mid-scroll must not reshuffle the pages.
  const challenge = useMemo(() => challengeFor(), []);
  const featured = useRef<string[] | null>(null);
  if (featured.current === null && feedItems.length) {
    // Never one an admin pushed to the bottom: it is not lifted to the challenge.
    const down = demotedPosts();
    featured.current = entriesFor(challenge, feedItems.flatMap((i) => (i.type === 'post' && !down.has(i.post.id) ? [i.post] : [])), down).slice(0, 3).map((p) => p.id);
  }
  // Where For you's tip and challenge pages sit, for the deal they were placed in (dealCount): just after
  // the page each first followed. Pages that come in later (an older page, the fresh load) go in around
  // them, so neither moves, and nothing at or above the page on screen changes under a thumb.
  const slots = useRef<{ deal: number; tip: string | null; challenge: string | null } | null>(null);
  // While the app is young, a page a few swipes in asks early users for a
  // tip; a few more in, the challenge, with its top clips straight after it.
  const feed = useMemo<FeedItem[]>(() => {
    // Activities for a new player opens on its first page (ActivitiesStart), sessions under it.
    if (scope?.activities && actsStart) return [{ type: 'act-start' as const }, ...feedItems];
    if (scope || !feedItems.length) return feedItems;
    // Only the ones above "You're all caught up" are lifted to it: one you have seen stays below the line.
    const line = feedItems.findIndex((i) => i.type === 'caught-up');
    const above = line < 0 ? feedItems : feedItems.slice(0, line);
    const top = (featured.current ?? []).filter((id) => above.some((i) => i.type === 'post' && i.post.id === id));
    const lead = top.flatMap((id) => feedItems.filter((i) => i.type === 'post' && i.post.id === id));
    const rest = feedItems.filter((i) => !(i.type === 'post' && top.includes(i.post.id)));
    const real = (i: FeedItem) => i.type === 'post' || i.type === 'question' || i.type === 'hit';
    // With nothing you have seen under "You're all caught up", it is the very last page: a short feed puts
    // the tip and the challenge above it, not after it.
    const notPastLastLine = (list: FeedItem[], at: number) => {
      const c = list.findIndex((i) => i.type === 'caught-up');
      return c >= 0 && at > c && !list.slice(c + 1).some(real) ? c : at;
    };
    const fixed = slots.current && slots.current.deal === dealCount.current ? slots.current : null;
    const place = (list: FeedItem[], after: string | null | undefined, rule: number) => {
      if (after === null) return 0;
      if (after !== undefined) { const i = list.findIndex((x) => keyOf(x) === after); if (i >= 0) return i + 1; }
      return rule;
    };
    const tipAt = place(rest, fixed?.tip, notPastLastLine(rest, Math.min(3, rest.length)));
    const withTip: FeedItem[] = [...rest.slice(0, tipAt), { type: 'tip' as const }, ...rest.slice(tipAt)];
    // The challenge with clips you have not seen after it stays above the line, however short the part above it is.
    const lineInTip = withTip.findIndex((i) => i.type === 'caught-up');
    const at = place(withTip, fixed?.challenge, lead.length && lineInTip >= 0 ? Math.min(7, lineInTip) : notPastLastLine(withTip, Math.min(7, withTip.length)));
    slots.current = { deal: dealCount.current, tip: tipAt ? keyOf(rest[tipAt - 1]) : null, challenge: at ? keyOf(withTip[at - 1]) : null };
    return [...withTip.slice(0, at), { type: 'challenge' as const }, ...lead, ...withTip.slice(at)];
  }, [feedItems, scope, actsStart]);

  // The page on the comments stage keeps playing while the comments are up
  // (the stage is this Home's, it is the page on screen, and nothing has been
  // opened over the comments). Read by the page's key in `feed`, which is
  // what `active` counts: `order` has no tip or challenge page.
  const feedRef = useRef(feed);
  feedRef.current = feed;
  const activeKey = feed[active] ? keyOf(feed[active]) : undefined;
  const activeKeyRef = useRef(activeKey);
  activeKeyRef.current = activeKey;
  // The Feed's windows (features/feed/feedWindows): which page this feed is on, for its card.
  const windowKey = topRow ? FOR_YOU : scope?.activities ? ACTIVITIES_KEY : scope?.groupId ?? null;
  useEffect(() => { if (windowKey) noteFeedSpot(windowKey, spotOf(feed[active], activeKey, (id) => usersById.get(id)?.name)); }, [windowKey, activeKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (windowKey) noteFeedSpot(windowKey, null); }, [windowKey]);
  // On show and drawn (two frames after it was un-paused, built, or moved on): a picked card's cover may go.
  useEffect(() => {
    if (!windowKey || paused) return undefined;
    let id = requestAnimationFrame(() => { id = requestAnimationFrame(() => noteFeedReady(windowKey)); });
    return () => cancelAnimationFrame(id);
  }, [windowKey, paused, activeKey]);
  // The posts an admin pushed to the bottom, arriving (or changing) after this feed was dealt: any of them
  // below the page on screen go to the very end. Nothing at or above the page on screen moves. For you, a
  // group's feed and Activities only; one person's posts keep the grid's order.
  const sinks = !scope || !!scope.groupId || !!scope.activities;
  useEffect(() => {
    if (!sinks) return undefined;
    return onDemotedChange(() => {
      // For you's tip and challenge pages stay where they are on screen. Each sits just after a page; if that
      // page is a post now going to the end (below the page on screen), it follows the nearest page above it
      // that stays instead. Otherwise the tip, the challenge and its top clips would all go to the end with it.
      const s = slots.current;
      if (!scope && s && s.deal === dealCount.current) {
        const list = feedRef.current;
        const down = demotedPosts();
        const at = Math.min(activeRef.current, list.length - 1);
        const lifted = new Set(featured.current ?? []);
        const sinking = (i: number) => { const x = list[i]; return i > at && x?.type === 'post' && down.has(x.post.id); };
        const isLead = (x: FeedItem) => x.type === 'post' && lifted.has(x.post.id);
        const anchor = (key: string | null, skip: (x: FeedItem) => boolean) => {
          if (!key) return key;
          let i = list.findIndex((x) => keyOf(x) === key);
          if (i < 0 || !sinking(i)) return key;
          while (i >= 0 && (sinking(i) || skip(list[i]))) i -= 1;
          return i >= 0 ? keyOf(list[i]) : key;
        };
        slots.current = {
          ...s,
          tip: anchor(s.tip, (x) => x.type === 'tip' || x.type === 'challenge' || isLead(x)),
          challenge: anchor(s.challenge, (x) => x.type === 'challenge' || isLead(x)),
        };
      }
      setOrder((prev) => {
        // The page on screen in `order`: the nearest page at or above it that is there (the tip and challenge pages are not).
        let here = -1;
        for (let i = Math.min(activeRef.current, feedRef.current.length - 1); i >= 0 && here < 0; i -= 1) here = prev.indexOf(keyOf(feedRef.current[i]));
        return sinkDemoted(prev, demotedPosts(), here + 1);
      });
    });
  }, [sinks]);
  // The post, Instant or question on screen; the tip and challenge pages are none of them.
  const realKey = activeKey && signalKind(activeKey) ? activeKey : undefined;
  const held = !!myStage && myStage.key === activeKey && !myStage.covered && !(PAUSE_AT_FULL && myStage.full);
  const playing = (focused || held) && !touring && !paused;
  // A new page on screen (or the feed coming back to the front): the last one
  // is closed off and the new one's clock starts. Reading the comments under
  // a clip that is still playing counts as watching it.
  const viewedKey = playing && appActive ? realKey : undefined;
  useEffect(() => {
    endViewing.current();
    if (!viewedKey) return undefined;
    viewing.current = { key: viewedKey, since: Date.now() };
    // Seen, once it has been on screen a moment (Oct 7, owner: "don't keep seeing the same videos"):
    // in this visit's set, and in this phone's own list (features/feed/seenPosts), so the next deal,
    // an open after a reload, or one with no connection, puts it below everything you have not seen.
    // Only a page really in front of you counts: not one built out of sight, under the tutorial, with
    // the app away, or flown past mid-fling (GLANCE_MS) — the server is told the same (endViewing).
    const key = viewedKey;
    const glance = setTimeout(() => { seenNow.current.add(key); markSeen(latest.current.currentUserId, key); }, GLANCE_MS);
    return () => clearTimeout(glance);
  }, [viewedKey]);

  /*
   * The comments stage. A tap on a clip's or an Instant's words, or on its
   * speech bubble, opens the comments with the clip still playing above them,
   * shrunk into the room the sheet leaves (on a phone; a wide computer window
   * docks the comments beside the clip instead, still playing; a narrower one
   * keeps the centred box, the clip paused under it).
   *
   * The order matters: the stage is noted before the comments page is pushed,
   * in the same tap, so there is never a frame where Home is neither on top
   * nor holding its clip (that would be a blink of pause). It is cleared only
   * once Home is back on top, for the same reason on the way out.
   */
  const { width: winW, height: winH } = useWindowDimensions();
  // Each page's stage box, to measure at the tap; and each wide Instant photo's shape.
  const pageNodes = useRef(new Map<string, unknown>());
  const notePageNode = useCallback((key: string, node: unknown) => { if (node) pageNodes.current.set(key, node); else pageNodes.current.delete(key); }, []);
  const hitShapes = useRef(new Map<string, boolean>());
  // The same stage for a clip's comments and for its session stats (See stats): only the page pushed differs.
  const openStage = (route: '/comments' | '/session-stats', kind: 'post' | 'hit', id: string, subject: StageSubject, from?: unknown) => {
    const params = { kind, id };
    const now = getStage();
    // A second tap while this feed's comments are opening, open or closing does nothing.
    if (now && now.owner === owner) return;
    // Another feed's stage is still up under the pages opened over it (its
    // comments, a profile, then this feed): these comments open as the plain sheet.
    if (now) { router.push({ pathname: route, params }); return; }
    const key = stageKeyOf(kind, id);
    const ownerOnTop = () => focusedNow.current;
    if (Platform.OS === 'web' && isDesktopBrowser() && typeof window !== 'undefined' && window.innerWidth >= 700) {
      // A computer: the docked panel keeps the clip playing beside it; the centred box does not.
      if (window.innerWidth >= SIDE_MIN_WINDOW) beginStage({ owner, key, mode: 'side', focusBack: keyboardFocus(from), ownerOnTop });
      router.push({ pathname: route, params });
      return;
    }
    const rect = readRect(pageNodes.current.get(key)) ?? { x: 0, y: 0, width: winW, height: winH };
    const geo = phone && (Platform.OS !== 'android' || STAGE_ON_ANDROID) ? stageGeometry(winW, winH, insets.top, rect, subject, owner, key) : null;
    if (!geo) { router.push({ pathname: route, params }); return; }
    beginStage({ owner, key, mode: 'stage', geo, focusBack: Platform.OS === 'web' ? keyboardFocus(from) : from, ownerOnTop });
    // Everything on the stage reads the sheet's top: at the bottom edge, the
    // page exactly as it is. The sheet starts the rise itself once it has
    // drawn, so the clip and the sheet move as one.
    if (Platform.OS !== 'web') stageTop.value = geo.H;
    router.push({ pathname: route, params: { ...params, stage: '1' } });
    // The comments never came: the push went nowhere and this feed is still
    // the page in front. The page goes back as it was. (A push that landed
    // but is slow to draw is left to finish: the feed is no longer in front.)
    setTimeout(() => {
      const still = getStage();
      if (still && still.owner === owner && still.key === key && !still.mounted && navigation.isFocused()) endStage();
    }, 600);
  };
  const openComments = (kind: 'post' | 'hit', id: string, subject: StageSubject, from?: unknown) => openStage('/comments', kind, id, subject, from);
  // The stage is over (or never got going): the page grows back to full size
  // if it is not there already (the comments went without their own close: a
  // browser's Back, a tab tapped from a page on top), then it is cleared.
  // Marked as ending first, so comments arriving now open plain, not onto it.
  const endStage = () => {
    const now = getStage();
    if (!now || now.owner !== owner) return;
    const G = now.geo;
    const finish = () => { if (getStage()?.id === now.id) clearStage(); };
    if (now.mode !== 'stage' || !G) { clearStage(); return; }
    if (Platform.OS === 'web') {
      const y = currentY();
      if (y >= G.H - 0.5) { clearStage(); return; }
      markEnding();
      placeStage({ fromY: y, toY: G.H, ms: CLOSE_MS });
      setTimeout(finish, CLOSE_MS + 20);
      return;
    }
    if (stageTop.value >= G.H - 0.5) { clearStage(); return; }
    markEnding();
    // Cleared however the move ends (cut short too), never left half done.
    stageTop.value = withTiming(G.H, { duration: CLOSE_MS, easing: STAGE_EASING, reduceMotion: ReduceMotion.Never }, () => { runOnJS(finish)(); });
  };
  // Back on top: the stage is over. The words that opened it get the screen reader's focus back.
  const wasFocused = useRef(focused);
  useEffect(() => {
    const cameBack = focused && !wasFocused.current;
    wasFocused.current = focused;
    const now = getStage();
    if (!cameBack || !now || now.owner !== owner) return;
    const back = now.focusBack as { focus?: (o?: { preventScroll?: boolean }) => void } | null;
    if (back) {
      if (Platform.OS === 'web') back.focus?.({ preventScroll: true });
      else AccessibilityInfo.sendAccessibilityEvent(back as never, 'focus');
    }
    endStage();
  }, [focused]); // eslint-disable-line react-hooks/exhaustive-deps
  // The page on the stage went away under it (an Instant ran out, its author
  // was blocked): the comments close the normal way.
  useEffect(() => {
    if (myStage && !myStage.lost && !feed.some((item) => keyOf(item) === myStage.key)) markLost();
  }, [feed, myStage]);
  // While a page is on the stage the feed is not dealt again under it (that
  // would rebuild the page and its player); the last such request waits and
  // runs once the stage is over. Pages added at the end are no trouble.
  const heldDeal = useRef<(() => void) | null>(null);
  const offStage = (deal: () => void) => {
    const now = getStage();
    if (now && now.owner === owner) { heldDeal.current = deal; return; }
    deal();
  };
  useEffect(() => {
    if (myStage || !heldDeal.current) return;
    const deal = heldDeal.current;
    heldDeal.current = null;
    deal();
  }, [myStage]);
  // A page above the one you are on went away (an upload that failed, an
  // Instant that expired): a phone's scroller keeps its place in points, so
  // every page below would move up one and the next clip would play instead
  // of yours. The feed is taken back to the page you were on. Arrivals (a
  // pull, more loaded, a post going to the top) are left alone: those move
  // the feed on purpose. A browser keeps the page in view by itself.
  const drawnPages = useRef<{ keys: string[]; visit: number }>({ keys: [], visit: -1 });
  useLayoutEffect(() => {
    const keyOf = (i: FeedItem) => (i.type === 'post' ? `p:${i.post.id}` : i.type === 'hit' ? `h:${i.story.id}` : i.type === 'question' ? `q:${i.question.id}` : i.type);
    const before = drawnPages.current;
    const keys = feed.map(keyOf);
    drawnPages.current = { keys, visit };
    if (scope || Platform.OS === 'web' || before.visit !== visit) return;
    const had = new Set(before.keys);
    if (keys.some((k) => !had.has(k))) return;
    const now = keys.indexOf(before.keys[active] ?? '');
    if (now >= 0 && now < active) { setActive(now); setVisit((v) => v + 1); }
  }, [feed]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Which page carries the who-to-follow strip: the first thread or written
   * post past the opening clip, and only that one. It sits at the top of the
   * page, under the eyebrow, rather than riding along the bottom.
   */
  const suggestHost = useMemo(
    () => (scope ? -1 : feed.findIndex((item, index) => index >= 1 && (item.type === 'question' || (item.type === 'post' && item.post.kind !== 'clip')))),
    [feed, scope],
  );

  const suggestStrip = suggestions.length ? (
    <View style={styles.strip}>
      <View style={styles.stripHead}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.stripTitle}>Players you might know</Text>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.stripSub}>Based on who you talk to and where you play.</Text>
      </View>
      {/* Its own sideways bar: nativeID keeps the page swipe off it. */}
      <ScrollView
        horizontal
        nativeID="who-to-follow"
        onTouchStart={() => lockPageSwipe(true)}
        onTouchEnd={() => lockPageSwipe(false)}
        onTouchCancel={() => lockPageSwipe(false)}
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, marginHorizontal: -20 }}
        contentContainerStyle={styles.stripRow}
      >
        {suggestions.slice(0, 6).map(({ user, reason }) => (
          <View key={user.id} style={styles.stripCard}>
            <Pressable accessibilityRole="link" onPress={() => router.push(`/user/${user.id}`)} style={styles.stripBody}>
              <Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={44} ring={user.isCoach} />
              <View style={styles.stripWords}>
                <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.stripName} numberOfLines={1}>{user.name}</Text>
                <Text style={styles.stripReason} numberOfLines={1}>{reason}</Text>
              </View>
              <LevelPill profile={user.profile} userId={user.id} small />
            </Pressable>
            <FollowPill following={followingIds.includes(user.id)} userId={user.id} onPress={() => { setFollowedHere((h) => (h.includes(user.id) ? h : [...h, user.id])); if (followingIds.includes(user.id)) confirmUnfollow(user, () => actions.toggleFollow(user.id)); else actions.toggleFollow(user.id); }} small name={user.name} />
          </View>
        ))}
      </ScrollView>
    </View>
  ) : null;

  const [burst, setBurst] = useState({ id: '', n: 0 });
  const burstPlayed = useRef(0);

  /**
   * Double tap only ever likes, the way every app that does this behaves —
   * tapping twice on something you already liked should not take it away.
   */
  // Whether it is liked is read at the moment of the tap, not from the
  // handler's closure: the players keep the first handler they were given,
  // and a second double tap through a stale one took the like away again.
  const likedNow = useRef({ posts, stories: app.stories, me: currentUserId });
  likedNow.current = { posts, stories: app.stories, me: currentUserId };
  const likeByTap = (postId: string, _alreadyLiked?: boolean) => {
    const { posts: all, me } = likedNow.current;
    const post = all.find((p) => p.id === postId);
    if (post && me && !(wantsOn(`p:${postId}`) ?? post.likedBy.includes(me))) actions.toggleLike(postId, true);
    setBurst((b) => ({ id: postId, n: b.n + 1 }));
  };
  const likeHitByTap = (storyId: string, _alreadyLiked?: boolean) => {
    const { stories, me } = likedNow.current;
    const story = stories.find((s) => s.id === storyId);
    if (story && me && !(wantsOn(`h:${storyId}`) ?? story.likedBy.includes(me))) actions.toggleLikeStory(storyId);
    setBurst((b) => ({ id: storyId, n: b.n + 1 }));
  };
  const lastHitTap = useRef(0);

  // Pressable has no double tap, so count taps inside a short window.
  const lastTap = useRef({ id: '', at: 0 });
  const doubleTapFor = (postId: string, alreadyLiked: boolean) => () => {
    const now = Date.now();
    const quick = lastTap.current.id === postId && now - lastTap.current.at < 280;
    lastTap.current = quick ? { id: '', at: 0 } : { id: postId, at: now };
    if (quick) likeByTap(postId, alreadyLiked);
  };

  const share = (kind: 'post' | 'question', id: string) => {
    // Something taken down can't be sent on: nobody else could open it.
    if (kind === 'post' ? posts.some((p) => p.id === id && p.removed) : questions.some((q) => q.id === id && q.removed)) {
      showToast({ title: 'This was taken down', body: 'Only whoever posted it and CourtSide’s admins can see it, so it can’t be shared.', icon: 'eye-off-outline' });
      return;
    }
    // Your own post with a session opens the Share session screen, Strava's way (sharePost.ts); Send is on it.
    const post = kind === 'post' ? posts.find((p) => p.id === id) : undefined;
    if (post) sharePost(post, currentUserId);
    else router.push(`/share?kind=${kind}&id=${id}`);
  };

  /**
   * How many items either side of the current one stay mounted.
   *
   * Everything outside this becomes an empty page of the same height, so the
   * scrollbar and snap points are unchanged but the work per swipe stops
   * growing with the length of the feed. Two is enough that you never catch a
   * page mid-build, even swiping fast.
   */
  const WINDOW = 1;
  /** How many pages ahead stay mounted and buffering, so the feed is never caught out. */
  const AHEAD = 2;
  /** One page further still, built only when the link is free for it (see `lookahead` below). */
  const EXTRA = 3;
  /** How many of those the first clip (and a pull-to-refresh) waits for; the rest load in behind the feed. */
  const FIRST = 1;

  // The warm-up: the first seven pages load (a video's first seconds, a
  // photo, a thread's words) before the first clip plays — or for six
  // seconds at most, whichever is first. The app opens on Community, so this
  // usually happens out of sight. Only the main feed waits.
  const [readyIds, setReadyIds] = useState<Set<string>>(() => new Set());
  // Clips whose player has been freed since they were ready (the page went
  // out of reach): a rebuilt page fetches from nothing, so its cover comes
  // back and a refresh landing on it waits for it again. readyIds itself only
  // grows; it is what the opening warm-up waits on.
  const [goneIds, setGoneIds] = useState<Set<string>>(() => new Set());
  // `ok` true: the page's picture is in (a picture that failed counts as done
  // too: nothing waits on it, and its cover lifts). False: its video player was freed.
  // Pages shown by the six-second fallback below rather than by their picture arriving: they are
  // on show, but the lookahead (further down) waits for the real thing before it fetches further.
  const [forcedIds, setForcedIds] = useState<ReadonlySet<string>>(() => new Set());
  const markReady = useCallback((id: string, ok: boolean, forced = false) => {
    if (ok) {
      setForcedIds((prev) => {
        if (forced) return prev.has(id) ? prev : new Set(prev).add(id);
        if (!prev.has(id)) return prev;
        const next = new Set(prev); next.delete(id); return next;
      });
      setReadyIds((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
      setGoneIds((prev) => { if (!prev.has(id)) return prev; const next = new Set(prev); next.delete(id); return next; });
    } else {
      setGoneIds((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
    }
  }, []);
  // A browser's clips with three seconds in hand (their `ready` is only the first frame): the one
  // on screen, playing with that much ahead of it, and those waiting off screen with that much in.
  const [steadyId, setSteadyId] = useState<string | null>(null);
  const [steadyIds, setSteadyIds] = useState<ReadonlySet<string>>(() => new Set());
  const markSteady = useCallback((id: string, onScreen: boolean) => {
    if (onScreen) setSteadyId(id);
    else setSteadyIds((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);
  /** The page's picture is in right now, in the player that is actually built. */
  const inNow = (id: string) => readyIds.has(id) && !goneIds.has(id);
  // Whatever is on screen is shown within a few seconds, ready or not: a
  // picture that never arrives is the page's problem to explain, not a
  // reason to hold the reader on a placeholder.
  useEffect(() => {
    const item = feed[active];
    if (!item) return undefined;
    const id = item.type === 'post' ? item.post.id : item.type === 'question' ? item.question.id : item.type === 'hit' ? item.story.id : null;
    if (!id || readyIds.has(id)) return undefined;
    const timer = setTimeout(() => markReady(id, true, true), 6000);
    return () => clearTimeout(timer);
  }, [active, feed, readyIds, markReady]);
  // A post whose video only ever existed on the phone that made it will never
  // report ready: its page is shown at once so it can at least be opened and
  // deleted, rather than sitting behind the placeholder for good.
  useEffect(() => {
    for (const item of feed) {
      if (item.type === 'post' && !reachable(item.post) && !readyIds.has(item.post.id)) markReady(item.post.id, true);
    }
  }, [feed, readyIds, markReady]);
  const [warmTimedOut, setWarmTimedOut] = useState(false);
  useEffect(() => {
    if (!ready || !feed.length || !(!isSupabaseConfigured || app.remoteLoaded || app.snapshotShown)) return;
    // On the saved copy the pictures are already on the phone: a clip still
    // buffering shows its cover rather than holding the logo up for long.
    const t = setTimeout(() => setWarmTimedOut(true), app.snapshotShown && !app.remoteLoaded ? 1500 : 6000);
    return () => clearTimeout(t);
  }, [ready, feed.length, app.remoteLoaded, app.snapshotShown]);
  const warmTargets = useMemo(() => feed.slice(0, FIRST).flatMap((item) => {
    if (item.type === 'hit') return item.story.videoUrl || item.story.imageUrl ? [item.story.id] : [];
    if (item.type === 'post') return item.post.videoUrl || item.post.imageUrl || item.post.thumbnailUrl ? [item.post.id] : [];
    return [];
  }), [feed]); // eslint-disable-line react-hooks/exhaustive-deps
  const warmDone = warmTargets.filter((id) => readyIds.has(id)).length;
  // A refresh waits for the new first page as it is now: one that was ready
  // earlier but whose player has since been freed is fetching again.
  const firstReady = warmTargets.every(inNow);
  firstReadyRef.current = firstReady;
  // A pull-to-refresh holding the feed down is let go once the new first pages are in.
  useEffect(() => { if (firstReady && warmWaiters.current.length) { const w = warmWaiters.current; warmWaiters.current = []; w.forEach((fn) => fn()); } }, [firstReady]);
  const warmed = !!scope || warmTimedOut || (ready && dataIn && feed.length > 0 && warmDone >= warmTargets.length);
  // When the app opens on the feed, the shell keeps the splash curtain up
  // until this says the first pages are in.
  useEffect(() => { if (warmed && !scope) setFeedWarm(true); }, [warmed, scope]);
  // Playback starts only once the splash curtain has actually left the
  // screen (it says so itself), a beat after — never while it is still
  // fading over the player. The app opens on Community: the curtain there
  // lifts once Community has drawn (see warmup), not when the feed is in.
  const curtainDown = useCurtainDown();
  const [playable, setPlayable] = useState(!!scope);
  useEffect(() => {
    if (scope) { setPlayable(true); return; }
    if (!warmed) { setPlayable(false); return; }
    // The curtain says when it is gone; if it went up but never got to lift
    // (an alert's page opened over the launch, say), playback starts after a short wait instead.
    const t = setTimeout(() => setPlayable(true), curtainDown ? 120 : 1500);
    return () => clearTimeout(t);
  }, [warmed, curtainDown, scope]);
  // Short posts in For you (owner, Oct 6: "for short post we put the find
  // players near you thing there"): Community's map card fills the room the
  // first one of a visit leaves, if it fits there and has players near you to
  // show; every other short post just has its comment line pulled up (PostCard).
  // Each written post's page says how much room it leaves; the card goes on the
  // first one, from the page on screen on, with room enough. Once there it stays
  // for the visit, and never moves on to another page. Not until Home has been
  // on screen and the curtain is gone: a map drawing out of sight would hold the
  // opening curtain (warmup).
  const findShown = useFindPlayersShown();
  const findCard = useCallback((room: number) => <FeedFindPlayers room={room} />, []);
  const [roomy, setRoomy] = useState<ReadonlySet<string>>(() => new Set());
  const noteRoom = useCallback((postId: string, room: number) => {
    const fits = room >= FIND_PLAYERS_ROOM;
    setRoomy((prev) => {
      if (prev.has(postId) === fits) return prev;
      const next = new Set(prev);
      if (fits) next.add(postId); else next.delete(postId);
      return next;
    });
  }, []);
  const findHost = useRef<{ visit: number; id: string }>({ visit: -1, id: '' });
  if (!scope && findShown && playable && shownOnce.current && findHost.current.visit !== visit) {
    const at = feed.findIndex((item, index) => index >= active && item.type === 'post' && roomy.has(item.post.id));
    const host = at >= 0 ? feed[at] : undefined;
    if (host?.type === 'post') findHost.current = { visit, id: host.post.id };
  }
  const findHostId = !scope && findShown && findHost.current.visit === visit && roomy.has(findHost.current.id) ? findHost.current.id : null;
  // Where the pages built and the covers drawn are counted from: the page on screen, or, building
  // ahead (features/feed/feedReach, admins first), the page a swipe is heading for once that is
  // further on (Oct 28, owner: "Also rn scrolling fast on the feed I almost immediatly get hit with
  // loading screen"). The pager says it as the finger lifts (onReach), so a run of quick flicks
  // builds each page it heads for in turn instead of reaching unbuilt pages and building several
  // at once when it comes to rest. Playback never follows it: only `active` plays. A reach counts
  // only while the page on screen is still the one it was said from (a refresh or a move made in
  // code starts over), and only once it is two or more pages on: a single swipe to the next page
  // (its own pages already built) works exactly as before, with no extra redraw as the finger lifts.
  const reachFirst = useFeedReach();
  // Each change of the page on screen starts a new count: a reach said before it never counts
  // again, so it is simply left as it is (no redraw to clear it as the next swipe lifts).
  const landSeq = useRef({ active, n: 0 });
  if (landSeq.current.active !== active) landSeq.current = { active, n: landSeq.current.n + 1 };
  const [reached, setReached] = useState<{ index: number; at: number; visit: number } | null>(null);
  const onReach = useCallback((index: number) => {
    const from = activeRef.current;
    const at = landSeq.current.n;
    setReached((prev) => {
      const live = prev !== null && prev.at === at && prev.visit === visit;
      if (index < from + 2) return live ? null : prev;
      return live && prev.index === index ? prev : { index, at, visit };
    });
  }, [visit]);
  const reachAhead = reachFirst && reached && reached.visit === visit && reached.at === landSeq.current.n && reached.index >= active + 2 && reached.index < feed.length ? reached.index : null;
  const base = reachAhead ?? active;
  // Built while a swipe heads ahead: the page on screen (still the active one, its clip already
  // stopped as the swipe left it), the page headed for, the one before it (passed on the way in)
  // and the one after it, REACH_BUILT_MAX of them, so no more players are alive than before.
  // The page behind the one on screen goes now rather than on landing.
  let reachBuilt: Set<number> | null = null;
  if (reachAhead !== null) {
    reachBuilt = new Set<number>();
    for (const i of [active, base, base - 1, base + 1, base + AHEAD]) if (i >= 0 && i < feed.length && reachBuilt.size < REACH_BUILT_MAX) reachBuilt.add(i);
  }
  // Photos and clip covers are fetched outright; a page reports itself ready when its picture lands.
  // From the page on screen (or, building ahead, the page a swipe heads for: `base`, below) to the
  // last one built ahead, into expo-image's own cache, the one every page draws from (Oct 28: this
  // used React Native's own Image.prefetch for the first two pages of the feed only, a cache the
  // pages never read on a phone, and nothing for any page after them). Each picture is asked for
  // once; covers further ahead come from postersAhead.
  const prefetched = useRef<Set<string>>(new Set());
  const prefetchFrom = base;
  const prefetchKey = feed.slice(Math.max(0, prefetchFrom - WINDOW), prefetchFrom + AHEAD + 1).map((item) => {
    if (item.type === 'post') {
      const uri = item.post.videoUrl ? (item.post.thumbnailUrl ?? item.post.imageUrl) : (item.post.imageUrl ?? item.post.thumbnailUrl);
      return uri ? `${item.post.videoUrl ? 'v' : 'p'}\t${item.post.id}\t${uri}\t${item.post.videoUrl ? '' : (item.post.imageUrls?.[1] ?? '')}` : '';
    }
    if (item.type === 'hit') {
      const uri = item.story.thumbnailUrl ?? item.story.imageUrl;
      return uri ? `${item.story.videoUrl ? 'v' : 'p'}\t${item.story.id}\t${uri}\t` : '';
    }
    return '';
  }).filter(Boolean).join('\n');
  useEffect(() => {
    if (!prefetchKey) return;
    for (const line of prefetchKey.split('\n')) {
      const [kind, id, uri, second] = line.split('\t');
      if (!prefetched.current.has(uri)) {
        prefetched.current.add(uri);
        const fetched = ExpoImage.prefetch(uri, 'memory-disk');
        // A photo's page is ready once its picture is in (one that failed counts as done too: nothing
        // waits on it). A clip's cover is only its stand-in: the clip is ready when its video is.
        if (kind === 'p') fetched.then(() => markReady(id, true), () => markReady(id, true));
        else fetched.catch(() => undefined);
      }
      // A carousel's second photo too, so the first swipe lands on a picture; the page never waits for it.
      if (second && !prefetched.current.has(second)) { prefetched.current.add(second); ExpoImage.prefetch(second, 'memory-disk').catch(() => undefined); }
    }
  }, [prefetchKey, markReady]);

  // Instagram-style lookahead (Oct 23, owner: "if I swipe fast through 3 reels it has to load
  // again"). What the feed built before stays exactly as it was and never waits on anything: the
  // page behind and the next two get their players the moment they come in reach. On top of
  // that, the third page ahead is built with its player (paused, silent, buffering at its start)
  // once the clip on screen is going and the next two are in, on a quick connection, with this
  // feed on show (a group tab behind For you never builds ahead). On a phone a clip is "in" when
  // its opening seconds are (the same point the clip on screen starts at), so the extra fetch
  // only ever uses a link the nearer clips are done with, and a slow link never sees it. In a
  // browser, where only the next clip fetched before, the second page ahead fetches too, and the
  // third, each on the same terms (see lookaheadOk). A page that got its fetch keeps it while it
  // stays in reach, so nothing is built twice.
  const lookaheadOk = (upTo: number) => {
    if (!playing || !warmed || !playable || warming || !connectionIsQuick()) return false;
    let clipOnScreen = false;
    for (let k = 0; k <= upTo; k += 1) {
      const item = feed[active + k];
      const id = item?.type === 'hit' ? (item.story.videoUrl || item.story.imageUrl ? item.story.id : null)
        : item?.type === 'post' && reachable(item.post) && (item.post.videoUrl || (item.post.kind !== 'clip' && item.post.imageUrl)) ? item.post.id : null;
      if (!id) continue;
      // Shown by the fallback only (still fetching its opening seconds): the link is not free yet.
      if (!inNow(id) || forcedIds.has(id)) return false;
      // In a browser "in" is only the first frame: there the clip on screen must also be playing
      // with three seconds in hand, as a phone's has when it starts (a link with nothing to spare
      // never gets there), and while it needs the link the ones ahead must have three seconds in
      // too. With no clip on screen (a written post, a tip), their first frames will do.
      const video = item?.type === 'hit' ? !!item.story.videoUrl : item?.type === 'post' && !!item.post.videoUrl;
      if (!video || Platform.OS !== 'web') continue;
      if (k === 0) { if (steadyId !== id) return false; clipOnScreen = true; }
      else if (clipOnScreen && steadyId !== id && !steadyIds.has(id)) return false;
    }
    return true;
  };
  const lookahead = useRef<ReadonlySet<string>>(new Set());
  {
    const keep = new Set<string>();
    // The third page ahead is kept only while this feed is on show: a Home that goes out of sight
    // (a group tab over For you, a screen pushed on top) frees that extra player and builds it
    // again from the gate below once it is back, so hidden feeds hold no more than before.
    const reach = playing ? EXTRA : AHEAD;
    for (let k = -WINDOW; k <= reach; k += 1) { const item = feed[active + k]; if (item && lookahead.current.has(keyOf(item))) keep.add(keyOf(item)); }
    // On a phone every built page has its player: one step back keeps the page that moves out
    // to third ahead as it is (it has its seconds in) instead of freeing it, while on show.
    if (Platform.OS !== 'web') for (let k = -WINDOW; k <= AHEAD; k += 1) { const item = feed[active + k]; if (item) keep.add(keyOf(item)); }
    const third = feed[active + EXTRA];
    if (third && !keep.has(keyOf(third)) && lookaheadOk(2)) keep.add(keyOf(third));
    const second = feed[active + 2];
    if (Platform.OS === 'web' && second && !keep.has(keyOf(second)) && lookaheadOk(1)) keep.add(keyOf(second));
    if (keep.size !== lookahead.current.size || [...keep].some((key) => !lookahead.current.has(key))) lookahead.current = keep;
  }
  /** Whether the page at `index` is built: the window, plus a third page ahead that got its lookahead. */
  const inReach = (index: number) => {
    if (reachBuilt) return reachBuilt.has(index);
    const ahead = index - active;
    if (ahead >= -WINDOW && ahead <= AHEAD) return true;
    const item = feed[index];
    return ahead === EXTRA && !!item && lookahead.current.has(keyOf(item));
  };
  // What a page that is not built yet shows (Oct 28, owner: "Also rn scrolling fast on the feed I
  // almost immediatly get hit with loading screen"). A clip or an Instant: its cover, full screen,
  // cut the way its player shows it (ClipPlayback: a wide clip whole on black, a tall one filling the
  // page, the author's crop), with grey shapes where its name, words and buttons will be, the way
  // Instagram shows a reel still loading. A photo or video post: its picture in the frame. A written
  // post or a thread: grey lines. Never the CourtSide name or mark, which read as the app's loading
  // screen. Covers only from two pages behind to five ahead (the rest keep the grey shapes), so a
  // long feed never holds dozens of full-screen pictures in memory; postersAhead has them on the
  // phone already, ten ahead.
  const COVERS_BEHIND = 2;
  const COVERS_AHEAD = 5;
  const holdFace = (item: FeedItem, index: number) => {
    const covered = index - base >= -COVERS_BEHIND && index - base <= COVERS_AHEAD;
    if (item.type === 'question') return skeletonWritten;
    if (item.type === 'post' && item.post.kind !== 'clip') {
      const post = item.post;
      if (!post.imageUrl && !post.videoUrl) return skeletonWritten;
      // The same picture the built page shows first (a video's poster is its thumbnail only), so nothing swaps as it is built.
      const uri = post.videoUrl ? post.thumbnailUrl : (post.imageUrl ?? post.thumbnailUrl);
      return covered && uri ? postBones(uri) : skeletonPost;
    }
    const uri = item.type === 'post' ? (item.post.videoUrl ? item.post.thumbnailUrl : (item.post.thumbnailUrl ?? item.post.imageUrl)) : item.type === 'hit' ? (item.story.videoUrl ? item.story.thumbnailUrl : item.story.imageUrl) : undefined;
    if (!covered || !uri) return skeletonClip;
    const wide = item.type === 'post' && item.post.orientation === 'landscape';
    return (
      <>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clipFrame, wide && { backgroundColor: '#000' }]}>
          <View style={wide || phone ? StyleSheet.absoluteFill : styles.clipPortrait}>
            <View style={cropLayer(item.type === 'post' ? item.post.crop : undefined)}>
              <ExpoImage accessibilityIgnoresInvertColors source={{ uri }} style={StyleSheet.absoluteFill} contentFit={wide ? 'contain' : 'cover'} cachePolicy="memory-disk" />
            </View>
          </View>
        </View>
        {skeletonClip}
      </>
    );
  };
  // Every reel's cover, there before you reach it (Oct 25, owner: "I'm scrolling on Instagram as
  // fast as I can and I don't ever hit a video that's not loaded"): the covers of the next ten pages
  // (three on a slow link) are fetched ahead, nearest first, while this Feed is on show, so a page
  // shows its cover the instant it arrives and keeps it until its video plays (ClipPlayback). For
  // everyone: pictures only (features/feed/postersAhead).
  const postersOn = playing && warmed && !warming && appActive;
  const posterUrls: string[] = [];
  if (postersOn) {
    const reach = connectionIsQuick() ? POSTERS_AHEAD : POSTERS_AHEAD_SLOW;
    for (let k = 1; k <= reach; k += 1) {
      const item = feed[base + k];
      const url = item?.type === 'post' ? (item.post.thumbnailUrl ?? item.post.imageUrl) : item?.type === 'hit' ? (item.story.thumbnailUrl ?? item.story.imageUrl) : undefined;
      if (url) posterUrls.push(url);
    }
  }
  usePostersAhead(posterUrls, postersOn);

  // More reels ahead, just their very beginning (Oct 25, owner: "Ok so we need to pre load more
  // maybe two more reels in advance. We can do only the very beginning too", then "I'm scrolling on
  // Instagram as fast as I can and I don't ever hit a video that's not loaded"): the next five clips
  // past the built pages get their first second or so fetched into the player's own cache, one at a
  // time, nearest first, once everything nearer is in (the lookahead's gate, one page further on)
  // and the app is in front. Their covers come with the ten above. Admins only for now
  // (features/feed/preloadMore); for everyone else nothing here runs.
  const preloadMore = usePreloadMore();
  const primeOn = preloadMore && appActive && lookaheadOk(EXTRA);
  const primeTargets: PrimeTarget[] = [];
  if (preloadMore) {
    for (let k = EXTRA + 1; k <= EXTRA + PRIME_LOOK && primeTargets.length < PRIME_CLIPS; k += 1) {
      const item = feed[active + k];
      if (!item || inReach(active + k)) continue;
      if (item.type === 'hit' && item.story.videoUrl) primeTargets.push({ uri: item.story.videoUrl, from: 0 });
      else if (item.type === 'post' && item.post.videoUrl && reachable(item.post)) primeTargets.push({ uri: item.post.videoUrl, from: item.post.trimStart ?? 0 });
    }
  }
  useClipPrimer(primeTargets, primeOn);

  // Whether someone else's post may leave CourtSide as a picture is asked as it
  // comes on screen, so its ••• menu opens already knowing (openOutside.ts).
  useEffect(() => {
    const item = feed[active];
    if (item?.type === 'post') warmOpenOutside(item.post, currentUserId);
  }, [active, feed, currentUserId]);

  // Whatever is settled on screen counts as watched, once per session.
  const showing = feed[active];
  // A clip or a picture from a player near you (Activities, a new player): "Near you" with Follow, under the top row,
  // for the page on screen. A written one carries it in its own flow (NearYouTag, below).
  const showingNear = scope?.activities && showing?.type === 'post' && (showing.post.kind === 'clip' || !!showing.post.imageUrl || !!showing.post.videoUrl)
    && nearAuthors.has(showing.post.authorId) && !followingIds.includes(showing.post.authorId) ? usersById.get(showing.post.authorId) : undefined;
  // A clip or a hit fills the page with a picture; a written post or thread does not.
  // Only clips and hits fill the screen with their picture; a photo or video post sits on the
  // page's own ground, so anything drawn at the top (the back arrow) stays dark there.
  const activeOnPicture = showing?.type === 'hit' || (showing?.type === 'post' && showing.post.kind === 'clip');
  // The top row reads white over a picture and in the theme's ink on a written page, and steps aside while pinched in.
  const chromeHidden = immersive || myStage?.mode === 'stage';
  // A real picture, that is: the demo's court cards are the page's own light ground.
  const topOnPicture = showing?.type === 'hit'
    ? !!(showing.story.imageUrl || showing.story.videoUrl)
    : showing?.type === 'post' && showing.post.kind === 'clip' && !!(showing.post.videoUrl || showing.post.thumbnailUrl || showing.post.imageUrl);
  useEffect(() => { onChrome?.({ picture: topOnPicture, hidden: chromeHidden, pinched: immersive }); }, [onChrome, topOnPicture, chromeHidden, immersive]);
  // The page on show is whole: the feed has been dealt (an empty one shows its empty page), and its page
  // has no stand-in of its own over it while its picture comes in (`cover`, below: a photo post's, or a
  // clip's or an Instant's with no cover picture). The Feed's windows give a picked card's picture way
  // only to a whole page (features/feed/FeedWindowsView).
  const showingCovered = showing?.type === 'post'
    ? !inNow(showing.post.id) && (showing.post.kind !== 'clip' ? !!(showing.post.imageUrl || showing.post.videoUrl) : !!showing.post.videoUrl && !showing.post.thumbnailUrl)
    : showing?.type === 'hit' ? !inNow(showing.story.id) && !!showing.story.videoUrl && !showing.story.thumbnailUrl : false;
  const showingWhole = ready && visit > 0 && (!feed.length || (!!activeKey && !showingCovered));
  // Whether the page on show had its placeholder up just now (it then takes a moment to fade).
  const hadPlaceholder = useRef(false);
  useEffect(() => {
    if (!windowKey) return;
    if (showingCovered) hadPlaceholder.current = true;
    noteFeedWhole(windowKey, showingWhole, hadPlaceholder.current);
    if (showingWhole) hadPlaceholder.current = false;
  }, [windowKey, showingWhole, showingCovered]);
  // A group's feed calls its posts after the group, where For you's say "For you".
  const groupName = scope?.groupId ? app.feedGroups.find((g) => g.id === scope.groupId)?.name : undefined;
  // A group's feed and Activities sit under the Feed's top row; any other scope has a back button.
  const rowed = !!scope?.groupId || !!scope?.activities;
  const scopedBack = !!scope && !rowed;
  // When the Feed last came on show (a tab tap, a swipe, a page closed over it): see the view count below.
  const shownAt = useRef(0);
  const focusedBefore = useRef(focused);
  if (focused && !focusedBefore.current) shownAt.current = Date.now();
  focusedBefore.current = focused;
  useEffect(() => {
    if (!focused || !showing) return;
    // An Instant seen here counts on its views, as in the full-screen viewer
    // (once per person; your own is left out of its count anyway).
    const count = () => {
      if (showing.type === 'hit') { if (showing.story.authorId !== currentUserId) actions.markStoryViewed(showing.story.id); return; }
      if (showing.type === 'tip' || showing.type === 'challenge' || showing.type === 'act-start' || showing.type === 'caught-up') return;
      actions.recordView(
        showing.type === 'post' ? 'post' : 'question',
        showing.type === 'post' ? showing.post.id : showing.question.id,
      );
    };
    // Just come on show (taps that answer sooner: pressV2's TAP_FAST, admins first): counted once the Feed has
    // slid in, not in the tap. Counted then, the other three tabs redrew for it in the same go, and the
    // Simulator showed the Feed's first slide wait 100-200 ms to start and then jump (Nov 3). Counted even if
    // you move on first, as before.
    const wait = tapFastOn() ? FEED_VIEW_AFTER_MS - (Date.now() - shownAt.current) : 0;
    if (wait > 0) { setTimeout(count, wait); return; }
    count();
  }, [focused, showing, actions, currentUserId]);

  // The last page of the main feed: a small congratulations for getting
  // there this early, a way to post, and a way back to the top.
  // Kept quiet on purpose: a dark page nobody is told about, found only by
  // scrolling all the way down.
  // Activities' own last page (Oct 4, owner): a soft card to land on rather than a hard stop.
  // No boxes: For you's last pages place their words as PlainPage does, in the height the top row and the bar leave.
  const plainEndRoom = { paddingTop: insets.top + TOP_BAND_TOP + TOP_BAND_HEIGHT, paddingBottom: barInset };
  const caughtUp = (
    <View key="caught-up" style={styles.endPage}>
      <View style={styles.endCard}>
        <Wash height={300} strength={0.65} fade={colors.surface} />
        <View style={styles.endTile}><MarkDraw size={30} /></View>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.endTitle}>You're all caught up.</Text>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.endBody}>That's every session from you and the people you follow. Log your next one after you play.</Text>
        {/* And the way to do it, right here (Oct 6, owner: "it should say log an activity … or it could say both"). */}
        <View style={styles.endActions}>
          <Button label="Log an activity" onPress={() => router.push('/log-session')} full />
        </View>
      </View>
    </View>
  );
  /*
   * For you's "You're all caught up" (Oct 7, owner: "don't keep seeing the
   * same videos"): between the posts you have not seen and the ones you have,
   * Instagram's way. How far back it speaks for is how far back the feed has
   * loaded (every page of it, once there are no more). With posts you have
   * seen under it, it says so ("Earlier posts"; only threads you have not
   * read yet under it, "More from the community"); as the very last page, it
   * is the way to post and back to the top instead.
   */
  const feedCursor = app.feed.more ? app.feed.cursor : null;
  const caughtUpDays = useMemo(() => {
    let oldest = feedCursor ? Date.parse(feedCursor) : Infinity;
    if (!feedCursor) for (const p of posts) if (forYou(p) && !p.archived) oldest = Math.min(oldest, Date.parse(p.createdAt));
    let days = Number.isFinite(oldest) ? Math.ceil((Date.now() - oldest) / 86_400_000) : 1;
    // An older post you have not seen came in under the line (you were already on it): only what is newer than it has all been seen.
    if (unseenBelow.current !== null) days = Math.min(days, Math.floor((Date.now() - unseenBelow.current) / 86_400_000));
    return Math.max(1, days);
  }, [posts, feedCursor, order]); // eslint-disable-line react-hooks/exhaustive-deps
  const caughtUpPage = (index: number) => {
    const below = feed.slice(index + 1);
    const last = !below.some((i) => i.type === 'post' || i.type === 'question' || i.type === 'hit');
    const label = below.some((i) => i.type === 'post') ? 'Earlier posts' : 'More from the community';
    return (
      <View key={CAUGHT_UP} style={[styles.endPage, PLAIN && [styles.plainEndPage, plainEndRoom]]}>
        {PLAIN ? <View style={styles.plainAbove} /> : null}
        <View style={PLAIN ? styles.plainEnd : styles.endCard}>
          {PLAIN ? null : <Wash height={300} strength={0.65} fade={colors.surface} />}
          {PLAIN ? null : <View style={styles.endTile}><Ionicons name="checkmark" size={30} color={colors.brand} /></View>}
          <View style={styles.caughtWords}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} accessibilityRole="header" style={[styles.endTitle, PLAIN && styles.plainEndTitle]}>You're all caught up</Text>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.endBody, PLAIN && styles.plainEndBody]}>{`You've seen all new posts from ${pastDays(caughtUpDays)}.`}</Text>
          </View>
          {last && PLAIN ? (
            <PlainActions align="start" style={styles.plainEndActions}>
              <InkButton label="Share something" onPress={() => router.push('/compose')} />
              <TextAction label="↑ Back to the top" tone="muted" onPress={() => pager.current?.scrollToTop()} />
            </PlainActions>
          ) : last ? (
            <View style={styles.endActions}>
              <Button label="Share something" onPress={() => router.push('/compose')} full />
              <Pressable accessibilityRole="button" onPress={() => pager.current?.scrollToTop()} hitSlop={8} style={styles.endBackWrap}>
                <Text style={styles.endBack}>↑ Back to the top</Text>
              </Pressable>
            </View>
          ) : (
            <View accessible accessibilityLabel={`${label}: swipe up to see them`} style={styles.earlierRow}>
              <View style={styles.earlierRule} />
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.earlierLabel}>{label}</Text>
              <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
              <View style={styles.earlierRule} />
            </View>
          )}
        </View>
        {PLAIN ? <View style={styles.plainBelow} /> : null}
      </View>
    );
  };
  // With nothing you have seen under "You're all caught up", it is the last page itself (no second card after it).
  const lineLast = !scope && feed.length > 0 && feed[feed.length - 1].type === 'caught-up';
  const endPage = (
    <View key="the-end" style={[styles.endPage, PLAIN && [styles.plainEndPage, plainEndRoom]]}>
      {PLAIN ? <View style={styles.plainAbove} /> : null}
      <View style={PLAIN ? styles.plainEnd : styles.endCard}>
        {PLAIN ? null : <Wash height={300} strength={0.65} fade={colors.surface} />}
        {PLAIN ? null : <View style={styles.endTile}><MarkDraw size={30} /></View>}
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.endTitle, PLAIN && styles.plainEndTitle]}>You found the bottom of CourtSide.</Text>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.endBody, PLAIN && styles.plainEndBody]}>Almost nobody scrolls this far. You are one of the first people ever on here — remember this page, it will mean something later.</Text>
        {PLAIN ? (
          <PlainActions align="start" style={styles.plainEndActions}>
            <InkButton label="Leave something here" onPress={() => router.push('/compose')} />
            <TextAction label="↑ Back to the top" tone="muted" onPress={() => pager.current?.scrollToTop()} />
          </PlainActions>
        ) : null}
        {PLAIN ? null : (
          <View style={styles.endActions}>
            <Button label="Leave something here" onPress={() => router.push('/compose')} full />
            <Pressable accessibilityRole="button" onPress={() => pager.current?.scrollToTop()} hitSlop={8} style={styles.endBackWrap}>
              <Text style={styles.endBack}>↑ Back to the top</Text>
            </Pressable>
          </View>
        )}
      </View>
      {PLAIN ? <View style={styles.plainBelow} /> : null}
    </View>
  );

  // A feed with the For you / groups row keeps its band clear; the empty page centres in what is left, above the floating bar.
  const banded = !!topRow || rowed;
  // The swipe followed (features/feed/swipeFollow, admins first): each page's look for the pager of
  // the feed on show (the bar and the top row follow it as it moves; the last page after the feed, the
  // end or "caught up" one, is a written one), the page a decided swipe heads for (its clip starts
  // then; the clock turns), and the clock's rule for any page. Off, none of it is used.
  const swipeFollow = useSwipeFollow();
  const followLive = swipeFollow && !!onChrome && !paused;
  const looksKey = followLive ? `${feed.map((item) => (onPictureLook(item) ? '1' : '0')).join('')}${scope?.activities || !(scope || lineLast) ? '0' : ''}` : '';
  const followLooks = useSharedValue<number[]>([]);
  useEffect(() => { if (looksKey) followLooks.value = Array.from(looksKey, Number); }, [looksKey, followLooks]);
  const [headStore] = useState(makeHeadStore);
  const clockLight = (index: number) => {
    const item = feed[index];
    return item?.type === 'hit' ? inNow(item.story.id) : item?.type === 'post' && item.post.kind === 'clip' && inNow(item.post.id);
  };

  return (
    <TopBandContext.Provider value={banded ? TOP_BAND_DROP : 0}>
    <View style={styles.root}>
      {!ready || !feed.length || (!!scope?.groupId && forced('group-empty')) ? (
        <View style={[styles.emptyWrap, PLAIN_GROUP && scope?.groupId && ready && styles.plainEndPage, { paddingTop: banded ? insets.top + TOP_BAND_TOP + TOP_BAND_HEIGHT : insets.top, paddingBottom: barInset }]}>
          {scope?.groupId && ready ? (
            // An empty group: its face, one line, and the two things to do about it.
            // Its feed is everything its members post, so more people is the way to fill it.
            PLAIN_GROUP ? (
              <PlainPage groupStyle={styles.plainGroupEmpty}>
                <Text maxFontSizeMultiplier={TextScale.TITLE} accessibilityRole="header" style={styles.plainEndTitle}>When members post, it shows up here</Text>
                <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.plainEndBody}>{`${groupName ?? 'A group'}’s feed shows everything its members post.`}</Text>
                <PlainActions align="start" style={styles.plainEndActions}>
                  <InkButton label="Invite people" onPress={() => router.push({ pathname: '/group-invite', params: { id: scope.groupId } })} />
                  <TextAction label="Post something" onPress={() => router.push('/compose')} />
                </PlainActions>
              </PlainPage>
            ) : (
            <View style={styles.groupEmpty}>
              <GroupTile name={groupName ?? 'Group'} look={app.feedGroups.find((g) => g.id === scope.groupId)?.look} size={72} />
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.groupEmptyTitle}>When members post, it shows up here</Text>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.groupEmptyBody}>{`${groupName ?? 'A group'}’s feed shows everything its members post.`}</Text>
              <View style={styles.groupEmptyActions}>
                <Button label="Invite people" onPress={() => router.push({ pathname: '/group-invite', params: { id: scope.groupId } })} full />
                <Button label="Post something" variant="secondary" onPress={() => router.push('/compose')} full />
              </View>
            </View>
            )
          ) : (
            <EmptyState
              inset
              title={scope?.groupId ? 'Loading the group' : scope?.activities ? (ready ? 'No activities yet' : 'Loading activities') : scope ? 'Nothing here yet' : ready && !awaitingSeen ? 'Your court is quiet' : 'Loading your clips'}
              body={scope?.activities ? 'Log a session after you play, or follow players, and their sessions show up here.' : scope || awaitingSeen ? undefined : instantsOn ? 'Be the first on it: a clip, a photo, or an Instant after you play.' : 'Be the first on it: a clip or a photo after you play.'}
              // "Log a session" opens the log sheet itself (Oct 5: it opened the + menu).
              action={(!scope || scope.activities) && ready && !awaitingSeen ? { label: scope?.activities ? 'Log a session' : 'Share something', onPress: () => router.push(scope?.activities ? '/log-session' : '/compose') } : undefined}
            />
          )}
        </View>
      ) : (
        // While a page is on the comments stage, TalkBack reads the comments only, not the feed behind them.
        <View ref={viewer} style={styles.viewer} importantForAccessibility={myStage?.mode === 'stage' ? 'no-hide-descendants' : 'auto'}>
          {/* Pull-to-refresh is for phones: the app and a phone's browser (`phone`, above). Asking
              isDesktopBrowser() alone took it off the iPhone app: the app has no browser to read,
              so the check answered "computer" there, and the pull strip was never built. */}
          <VerticalPager ref={pager} key={visit} initialIndex={!scope && forced('feed-end') ? feed.length : !scope && forced('feed-challenge') ? Math.max(0, feed.findIndex((i) => i.type === 'challenge')) : active} onIndex={setActive} onSwiped={onSwiped} onReach={reachFirst ? onReach : undefined} row={topRow || rowed ? liveRow : undefined} onRefresh={scope || !phone ? undefined : refreshFeed} pullTop={topRow ? TOP_BAND_TOP + (TOP_BAND_HEIGHT - 44) / 2 : 0} pullAlign={topRow ? 'left' : 'center'} pullHeader={scope ? undefined : <BrandMark size={topRow ? 22 : 40} />}
            looks={followLive ? followLooks : undefined} startEarly={swipeFollow} onHead={swipeFollow ? headStore.set : undefined}>
            {[...feed.map((item, index) => {
              const distance = Math.abs(index - active);
              const ahead = index - active;
              const pageKey = item.type === 'post' ? item.post.id : item.type === 'question' ? item.question.id : item.type === 'hit' ? item.story.id : item.type;
              // The page behind and the next two stay built (a third once it has its lookahead); the rest hold their slot.
              if (!inReach(index)) {
                // A page not built yet holds its slot with its stand-in (holdFace: a clip's cover,
                // a post's grey shapes), so a fast scroll lands on what is coming, never a blank.
                // On a phone, a page more than STAND_IN_REACH away holds it with the plain page
                // (same colour, same height) until the feed has arrived, then gets its stand-in
                // too, as background work: a swipe moves one page, so none of those can be on
                // screen before then. Building a stand-in for every post a player has held up a
                // tap on their grid (Oct 24, owner: "Buttons need to be way more responsive").
                // A browser lists every page at once: there they all keep it.
                if (Platform.OS !== 'web' && !arrived && distance > STAND_IN_REACH) return <View key={pageKey} style={styles.holdPage} />;
                return <View key={pageKey} style={styles.holdPage}>{holdFace(item, index)}</View>;
              }
              // The same over a built page whose picture has not landed yet. A reel with a cover needs
              // none: its cover is drawn under its caption and buttons until its video plays
              // (ClipPlayback), the way Instagram shows a reel still loading, so the page is whole the
              // moment it arrives (Oct 25, owner: "I don't ever hit a video that's not loaded").
              // A video post's player draws its own cover too now (PostVideo), so with one it needs none of these (Oct 28).
              const cover = (id: string, look: React.ReactNode, poster?: string) => {
                if (inNow(id) || poster) return null;
                // Once the picture is in, the cover fades away over 180 ms rather than being cut (Oct 22 sweep, item 15).
                return <Reanimated.View key="skeleton" exiting={COVER_OUT} pointerEvents="none" style={[StyleSheet.absoluteFill, styles.holdPage]}>{look}</Reanimated.View>;
              };
              // On a phone, the page behind and two ahead keep their video buffered.
              // In a browser (where every video decodes on the same machine as the
              // scroll) only the page on screen and the next one do: the first clip
              // buffers while the feed is still warming up instead of waiting for
              // it, the one you are most likely to land on starts instantly, and
              // scrolling stays smooth.
              // On top of that, a page that got its lookahead (above) fetches too, like the others: the
              // third page ahead, and in a browser the second.
              const extra = ahead >= 2 && lookahead.current.has(keyOf(item));
              // Building ahead (feedReach): the page a swipe heads for fetches too, and the next one (on a phone, the whole window round it).
              const nearReach = reachAhead !== null && (Platform.OS === 'web' ? index === base || index === base + 1 : index >= base - WINDOW && index <= base + AHEAD);
              const near = (Platform.OS === 'web' ? ((ahead === 0 || ahead === 1) && (!warming || ahead === 0)) || extra : distance <= 1 || (ahead > 0 && ahead <= AHEAD) || extra) || nearReach;
              const strip = index === suggestHost ? suggestStrip : null;
              // A session from a player near you, not followed yet: "Near you", with Follow.
              const nearUser = scope?.activities && item.type === 'post' && nearAuthors.has(item.post.authorId) && !followingIds.includes(item.post.authorId) ? usersById.get(item.post.authorId) : undefined;
              // Taken down (migration 108): the reason in a pill over the top of the page, and for
              // its author "Why? See the rules · Ask for a review" under it (Oct 5), the page's width.
              const removedOver = (post: Post) => {
                if (!post.removed) return null;
                const item = { kind: 'post' as const, id: post.id, authorId: post.authorId, clip: post.kind === 'clip' };
                const pill = <RemovedNote removed={post.removed} item={item} actions={false} />;
                if (post.authorId !== currentUserId) return <View pointerEvents="box-none" style={[styles.removedWrap, { top: insets.top + 12 }]}>{pill}</View>;
                return (
                  <View pointerEvents="box-none" style={[styles.removedStack, { top: insets.top + 12 }]} onLayout={(e) => noteRemovedTall(post.id, e.nativeEvent.layout.height)}>
                    <View pointerEvents="box-none" style={styles.removedPillRow}>{pill}</View>
                    <RemovedActions removed={post.removed} item={item} card align="center" />
                  </View>
                );
              };
              // Your own removed post starts under that notice; anyone else's page is as it was.
              const clearOfRemoved = (post: Post, top: number) => (post.removed && post.authorId === currentUserId
                ? Math.max(top, insets.top + 12 + (removedTall[post.id] ?? REMOVED_GUESS) + 16) : top);

              if (item.type === 'tip') return <TipPage key="tip" onSubmit={actions.submitTip} />;
              if (item.type === 'act-start') return <ActivitiesStart key="act-start" topInset={insets.top + 64} bottomInset={barInset > 0 ? barInset + 8 : POST_BOTTOM} nearCount={feedItems.filter((i) => i.type === 'post' && nearAuthors.has(i.post.authorId)).length} sessions={feedItems.length} shown={actsShown} onTop={active === 0} />;
              if (item.type === 'challenge') return <ChallengePage key="challenge" challenge={challenge} />;
              if (item.type === 'caught-up') return caughtUpPage(index);

              if (item.type === 'hit') {
                const story = item.story;
                const author = usersById.get(story.authorId);
                if (!author) return <View key={story.id} />;
                const hitLiked = !!currentUserId && story.likedBy.includes(currentUserId);
                const hitKey = `h:${story.id}`;
                // A video or a tall photo fills the page; a wide photo shrinks as its own box.
                const openHitComments = (from?: unknown) => openComments('hit', story.id, !story.videoUrl && story.imageUrl && hitShapes.current.get(story.id) ? 'wide-photo' : 'portrait', from);
                return (
                  <View key={story.id} style={styles.clip}>
                   <PinchZone onPinchOut={() => lock(true)} onPinchIn={() => lock(false)}><Reanimated.View style={[StyleSheet.absoluteFill, pictureStyle]}>
                    <View accessibilityLabel={`${author.name}'s Instant`} style={styles.clipFrame}>
                      <View style={phone ? StyleSheet.absoluteFill : styles.clipPortrait}>
                        {story.videoUrl ? (
                          <ClipPlayback uri={story.videoUrl} poster={story.thumbnailUrl} active={playing && active === index && warmed && playable} onDeck={swipeFollow && playing && warmed && playable} held={held && myStage?.key === hitKey} onStage={myStage?.key === hitKey} preload={near} next={Platform.OS === 'web' && playing && ahead === 1} warmOnly={warming} bare={immersive} onDoubleTap={() => likeHitByTap(story.id, hitLiked)} discInk={theme === 'us-open' ? '#FFFFFF' : colors.brand} discPinned={index === 0 && !scope} onReady={(ok) => markReady(story.id, ok)} onSteady={(onScreen) => markSteady(story.id, onScreen)} onPaused={rowBackOnPause} />
                        ) : (
                          // Two quick taps like a hit, the way they like a clip.
                          <Pressable accessibilityRole="image" accessibilityLabel={`${author.name}'s Instant`} onPress={() => { const now = Date.now(); if (now - lastHitTap.current < 280) { lastHitTap.current = 0; likeHitByTap(story.id, hitLiked); } else lastHitTap.current = now; }} style={StyleSheet.absoluteFill}>
                            {story.imageUrl ? (
                              <HitPicture uri={story.imageUrl} onShape={(wide) => hitShapes.current.set(story.id, wide)} />
                            ) : (
                              <MediaPlaceholder label={story.mediaLabel ?? 'Instant'} seed={story.id} portrait fill />
                            )}
                          </Pressable>
                        )}
                      </View>
                    </View>
                    {burst.id === story.id ? <LikeBurst token={burst.n} played={burstPlayed} /> : null}
                    <ChromeLayer immersion={immersion} style={StyleSheet.absoluteFill} pointerEvents={immersive ? 'none' : 'box-none'}>
                    {/* An Instant's words are set exactly like a clip's: the same shade, the same who-line, the same small line. */}
                    <ReelScrim bottom={wordsBottom} />
                    <Reanimated.View style={[styles.caption, { bottom: wordsBottom }, tuckStyle]}>
                      <View style={styles.words}>
                        <ReelWho author={author} onAuthor={() => { tappedAuthor(`h:${story.id}`); router.push(author.id === currentUserId ? '/profile' : `/user/${author.id}`); }} />
                        {/* The words and the small line open the comments, the whole caption at their top. */}
                        {story.caption ? <FoldedWords text={story.caption} onPress={openHitComments} /> : null}
                        <InstantMeta expiresAt={story.expiresAt} onPress={openHitComments} />
                      </View>
                      {/* Only while Home is the tab on show: on the phone it is built
                          beside Community at launch, and the hint's few showings
                          would run out off screen. */}
                      {index === 0 && !scope && focused ? <SwipeHint /> : null}
                    </Reanimated.View>
                    <Reanimated.View style={[styles.actions, { bottom: wordsBottom + RAIL_DROP }, tuckStyle]}>
                      <RailShade />
                      <LikeButton ledgerKey={`h:${story.id}`} liked={hitLiked} count={story.likedBy.length} onToggle={() => actions.toggleLikeStory(story.id)} likesRoute={{ pathname: '/likes', params: { id: story.id, kind: 'hit' } }} pop={burst.id === story.id ? burst.n : 0} what="Instant" size={RAIL_ICONS[0][1]} style={styles.action} glyphBox={styles.glyphBox} labelStyle={styles.actionLabel} />
                      <RailTap
                        accessibilityLabel={story.commentIds.length ? `Instant comments, ${story.commentIds.length}` : 'Instant comments'}
                        onPress={() => openHitComments()}
                        glyph={<RailGlyph name="bubble" size={RAIL_ICONS[1][1]} />}
                        count={story.commentIds.length}
                        style={styles.action}
                        glyphBox={styles.glyphBox}
                        labelStyle={styles.actionLabel}
                      />
                      <RailTap
                        accessibilityLabel="More options"
                        onPress={() => router.push({ pathname: '/post-menu', params: { id: story.id, kind: 'hit' } })}
                        glyph={<RailGlyph name="dots" size={RAIL_ICONS[4][1]} />}
                        style={styles.action}
                        glyphBox={styles.glyphBox}
                      />
                    </Reanimated.View>
                    </ChromeLayer>
                   </Reanimated.View></PinchZone>
                    {story.videoUrl ? cover(story.id, skeletonClip, story.thumbnailUrl) : null}
                  </View>
                );
              }

              if (item.type === 'question') {
                const isSaved = saved.questionIds.includes(item.question.id);
                return (
                  <View key={item.question.id} style={[styles.article, styles.threadArticle, scope && styles.articleScoped]}>
                    <Wash height={300} strength={0.6} />
                    <View style={styles.eyebrowRow}>
                      <View style={{ flex: 1 }} />
                      {hiddenMarks.has(item.question.id) ? <View style={{ width: 34, height: 34 }} /> : <TapAway label="Hide the CourtSide logo" onHidden={() => hideMark(item.question.id)} style={styles.threadMark}><BrandMark size={34} /></TapAway>}
                    </View>
                    {strip}
                    <View style={{ flex: 1, minHeight: 0, overflow: 'hidden', justifyContent: 'flex-start' }}>
                      <QuestionCard
                        showBody
                        brandCorner
                        question={item.question}
                        author={usersById.get(item.question.authorId)}
                        answered={Boolean(item.question.acceptedAnswerId)}
                        saved={isSaved}
                        onToggleSave={() => actions.toggleSaveQuestion(item.question.id)}
                        onShare={() => share('question', item.question.id)}
                        onPress={() => router.push(`/question/${item.question.id}`)}
                      />
                      <Pressable accessibilityRole="link" accessibilityLabel="Read full thread" onPress={() => router.push(`/question/${item.question.id}`)}>
                        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                          <ThreadReplies questionId={item.question.id} preview/>
                        </View>
                      </Pressable>
                      {/* The replies run on to the bottom and fade into the page: plainly more below, a tap away, without a line saying so. */}
                      <ShadeGradient pointerEvents="none" colors={[`${colors.bg}00`, colors.bg]} style={styles.threadFade} />
                    </View>
                  </View>
                );
              }

              const post = item.post;
              const author = usersById.get(post.authorId);
              if (!author) return <View key={post.id} />;
              const isSaved = saved.postIds.includes(post.id);

              if (post.kind !== 'clip' && (post.imageUrl || post.videoUrl)) {
                // A photo or video post: the picture up top, the words and
                // buttons below it in the app's own type, like every other page.
                const liked = !!currentUserId && post.likedBy.includes(currentUserId);
                return (
                  <View key={post.id} style={styles.clip}>
                    <MediaPostPage
                      post={post}
                      author={author}
                      liked={liked}
                      saved={isSaved}
                      active={playing && active === index && warmed && playable}
                      preload={near}
                      topInset={clearOfRemoved(post, insets.top + 66)}
                      // The same bottom edge as a written post's page (below), so every post's "Add a comment…" sits on one line.
                      bottomInset={barInset > 0 ? barInset + 8 : POST_BOTTOM}
                      onDoubleTap={() => likeByTap(post.id, liked)}
                      onToggleLike={() => actions.toggleLike(post.id)}
                      onToggleSave={() => actions.toggleSavePost(post.id)}
                      onComment={() => router.push({ pathname: '/comments', params: { kind: 'post', id: post.id } })}
                      onShare={() => share('post', post.id)}
                      onMore={() => router.push({ pathname: '/post-menu', params: { id: post.id } })}
                      discInk={theme === 'us-open' ? '#FFFFFF' : colors.brand}
                      burst={burst.id === post.id ? <LikeBurst token={burst.n} played={burstPlayed} /> : null}
                      pop={burst.id === post.id ? burst.n : 0}
                      onReady={(ok) => markReady(post.id, ok)}
                    />
                    {post.videoUrl ? cover(post.id, skeletonPost, post.thumbnailUrl) : cover(post.id, postBones(post.imageUrl ?? post.thumbnailUrl ?? 'empty'))}
                    {removedOver(post)}
                  </View>
                );
              }

              if (post.kind !== 'clip') {
                return (
                  // A written post (or a session posted with no photo, its card) fills its page down to its
                  // comments, kept clear of the floating tab bar so "Add a comment…" stays in view.
                  <View key={post.id} style={[styles.article, scopedBack && styles.articleScoped, !phone && styles.articleCentred, (topRow || rowed) && { paddingTop: insets.top + 64 }, barInset > 0 ? { paddingBottom: barInset + 8 } : null, post.removed && post.authorId === currentUserId ? { paddingTop: clearOfRemoved(post, topRow || rowed ? insets.top + 64 : scopedBack ? 116 : 64) } : null]}>
                    <Wash height={300} strength={0.6} />
                    {strip}
                    {nearUser ? <NearYouTag user={nearUser} /> : null}
                    <View style={{ flex: 1, minHeight: 0, overflow: 'hidden', justifyContent: 'flex-start' }}>
                      <PostCard
                        post={post}
                        author={author}
                        liked={!!currentUserId && post.likedBy.includes(currentUserId)}
                        onToggleLike={() => actions.toggleLike(post.id)}
                        saved={isSaved}
                        onToggleSave={() => actions.toggleSavePost(post.id)}
                        onShare={post.removed ? undefined : () => share('post', post.id)}
                        onComment={() => router.push({ pathname: '/comments', params: { kind: 'post', id: post.id } })}
                        onPress={() => router.push(`/post/${post.id}`)}
                        onPressAuthor={() => router.push(`/user/${author.id}`)}
                        onMore={() => router.push({ pathname: '/post-menu', params: { id: post.id } })}
                        clamp={8}
                        active={active === index && focused}
                        under={post.id === findHostId ? findCard : undefined}
                        onRoom={scope ? undefined : (room) => noteRoom(post.id, room)}
                      />
                    </View>
                    {removedOver(post)}
                  </View>
                );
              }

              const liked = !!currentUserId && post.likedBy.includes(currentUserId);
              // A landscape clip shrinks as its wide band; anything else, the whole page.
              const openClipComments = (from?: unknown) => openComments('post', post.id, post.orientation === 'landscape' ? 'landscape' : 'portrait', from);
              return (
                <View key={post.id} style={styles.clip}>
                 <PinchZone onPinchOut={() => lock(true)} onPinchIn={() => lock(false)}><Reanimated.View style={[StyleSheet.absoluteFill, pictureStyle]}>
                  {post.videoUrl ? (
                    // A clip keeps its own shape on every screen: a vertical clip is a
                    // tall box, a landscape one a wide box, centred, with the theme
                    // colour around it rather than black bars or a crop.
                    <View style={[styles.clipFrame, post.orientation === 'landscape' && { backgroundColor: '#000' }]}>
                      <View style={post.orientation === 'landscape' || phone ? StyleSheet.absoluteFill : styles.clipPortrait}>
                        <ClipPlayback
                          letterbox={post.orientation === 'landscape'}
                          uri={post.videoUrl}
                          poster={post.thumbnailUrl}
                          active={playing && active === index && warmed && playable}
                          onDeck={swipeFollow && playing && warmed && playable}
                          preload={near}
                          next={Platform.OS === 'web' && playing && ahead === 1}
                          warmOnly={warming}
                          onDoubleTap={() => likeByTap(post.id, liked)}
                          trimStart={post.trimStart}
                          trimEnd={post.trimEnd}
                          speed={post.speed}
                          volume={post.volume}
                          crop={post.crop}
                          silent={post.muted}
                          bare={immersive}
                          discInk={theme === 'us-open' ? '#FFFFFF' : colors.brand}
                          discPinned={index === 0 && !scope}
                          onReady={(ok) => markReady(post.id, ok)}
                          onSteady={(onScreen) => markSteady(post.id, onScreen)}
                          held={held && myStage?.key === `p:${post.id}`}
                          onStage={myStage?.key === `p:${post.id}`}
                          onPaused={rowBackOnPause}
                        />
                      </View>
                    </View>
                  ) : post.thumbnailUrl ? (
                    // A cover with no playable video: boxed the way its video would be (on a computer a
                    // vertical one is a tall box in the middle, not a 9:16 picture stretched across the window).
                    <View style={[styles.clipFrame, post.orientation === 'landscape' && { backgroundColor: '#000' }]}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Double tap to like"
                        onPress={doubleTapFor(post.id, liked)}
                        style={post.orientation === 'landscape' || phone ? StyleSheet.absoluteFill : styles.clipPortrait}
                      >
                        <ExpoImage
                          accessibilityIgnoresInvertColors
                          source={{ uri: post.thumbnailUrl }}
                          style={StyleSheet.absoluteFill}
                          contentFit="cover" cachePolicy="memory-disk"
                        />
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Double tap to like"
                      onPress={doubleTapFor(post.id, liked)}
                      style={styles.preview}
                    >
                      <View style={styles.court}>
                        <View style={styles.net} />
                        <View style={styles.service} />
                      </View>
                      {/* The demo's stand-in clips are court cards on purpose (see unfinishedClip): just the card and its label.
                          Live, only a clip's author ever sees this, and is told why. */}
                      {isSupabaseConfigured ? <Ionicons name="cloud-offline-outline" size={54} color={colors.court} /> : null}
                      <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.previewTitle}>{post.mediaLabel}</Text>
                      {isSupabaseConfigured ? (
                        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.previewNote}>
                          This clip didn’t finish uploading
                        </Text>
                      ) : null}
                    </Pressable>
                  )}

                  {burst.id === post.id ? <LikeBurst token={burst.n} played={burstPlayed} /> : null}

                  <ChromeLayer immersion={immersion} style={StyleSheet.absoluteFill} pointerEvents={immersive ? 'none' : 'box-none'}>

                  <ReelScrim bottom={wordsBottom} />

                  <Reanimated.View style={[styles.caption, { bottom: wordsBottom }, tuckStyle]}>
                    <ReelCaption post={post} author={author} onAuthor={() => { tappedAuthor(`p:${post.id}`); router.push(`/user/${author.id}`); }} onOpenComments={openClipComments} onOpenStats={() => openStage('/session-stats', 'post', post.id, post.orientation === 'landscape' ? 'landscape' : 'portrait')} active={active === index && focused} />
                    {/* Only while Home is on show (see the Instant's hint above). */}
                    {index === 0 && !scope && focused ? <SwipeHint /> : null}
                  </Reanimated.View>

                  {/* The rail stands on the words' bottom line, as on TikTok and Reels, so it rises only as high as it must. */}
                  <Reanimated.View style={[styles.actions, { bottom: wordsBottom + RAIL_DROP }, tuckStyle]}>
                    <RailShade />
                    <LikeButton ledgerKey={`p:${post.id}`} liked={liked} count={post.likedBy.length} onToggle={() => actions.toggleLike(post.id)} likesRoute={{ pathname: '/likes', params: { id: post.id } }} pop={burst.id === post.id ? burst.n : 0} what="clip" size={RAIL_ICONS[0][1]} style={styles.action} glyphBox={styles.glyphBox} labelStyle={styles.actionLabel} />
                    <RailTap
                      accessibilityLabel="Clip comments"
                      onPress={() => openClipComments()}
                      glyph={<RailGlyph name="bubble" size={RAIL_ICONS[1][1]} />}
                      count={post.commentIds.length}
                      style={styles.action}
                      glyphBox={styles.glyphBox}
                      labelStyle={styles.actionLabel}
                    />
                    {/* Taken down, nobody else could open it: nothing to send. */}
                    {post.removed ? null : (
                      <RailTap
                        accessibilityLabel={shareLabel(post, currentUserId, 'clip')}
                        onPress={() => share('post', post.id)}
                        glyph={<RailGlyph name="share" size={RAIL_ICONS[2][1]} />}
                        count={post.shares ?? 0}
                        style={styles.action}
                        glyphBox={styles.glyphBox}
                        labelStyle={styles.actionLabel}
                      />
                    )}
                    <RailSave
                      ledgerKey={`s:${post.id}`}
                      saved={isSaved}
                      count={post.savedBy?.length ?? 0}
                      onToggle={() => actions.toggleSavePost(post.id)}
                      size={RAIL_ICONS[3][1]}
                      style={styles.action}
                      glyphBox={styles.glyphBox}
                      labelStyle={styles.actionLabel}
                    />
                    <RailTap
                      accessibilityLabel="More options"
                      onPress={() => router.push({ pathname: '/post-menu', params: { id: post.id } })}
                      glyph={<RailGlyph name="dots" size={RAIL_ICONS[4][1]} />}
                      style={styles.action}
                      glyphBox={styles.glyphBox}
                    />
                  </Reanimated.View>
                  </ChromeLayer>
                 </Reanimated.View></PinchZone>
                  {post.videoUrl ? cover(post.id, skeletonClip, post.thumbnailUrl) : null}
                  {removedOver(post)}
                </View>
              );
            }).map((page, index) => {
              // The wordmark rides every full-screen moment — a clip or a hit —
              // inside its own page, so it leaves with that page as you swipe
              // instead of hanging in place and then vanishing. Written posts
              // and threads have their own eyebrow and go without.
              const item = feed[index];
              const media = item?.type === 'hit' || (item?.type === 'post' && (item.post.kind === 'clip' || !!item.post.imageUrl || !!item.post.videoUrl));
              // The fade only belongs on a real picture or video; the demo court cards do without.
              const picture = item?.type === 'hit'
                ? !!(item.story.imageUrl || item.story.videoUrl)
                : item?.type === 'post' && item.post.kind === 'clip' && !!(item.post.videoUrl || item.post.thumbnailUrl || item.post.imageUrl);
              if (!media && item) return page;
              const key = item?.type === 'post' ? item.post.id : item?.type === 'hit' ? item.story.id : 'first';
              const pageKey = item ? keyOf(item) : 'first';
              // Only a built page (the one on screen and those either side) can go onto the stage.
              const built = inReach(index);
              const markStyle = [styles.wordmarkOverlay, { top: insets.top + 24 }, media && picture && styles.clipMarkOverlay];
              /* A tap on the mark tucks it away for this page only. Over a clip or hit it is the
                 small mark at the top left, part of the picture; on a post, the wordmark. */
              const markTile = media && picture ? (
                <TapAway label="Hide the CourtSide mark" onHidden={() => hideMark(key)} style={styles.markPill}>
                  <BrandMark size={30} color={theme === 'us-open' ? '#FFFFFF' : colors.brand} />
                </TapAway>
              ) : (
                <TapAway label="Hide the CourtSide wordmark" onHidden={() => hideMark(key)}>
                  <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.wordmark, theme === 'us-open' && { color: '#FFFFFF' }]}>CourtSide</Text>
                </TapAway>
              );
              // Over a picture the wordmark sits in a small pill of the theme's own
              // background, so it reads on anything without touching the picture.
              const mark = scope || topRow || hiddenMarks.has(key) || (immersive && index === active) ? null
                : built ? <ChromeLayer pointerEvents="box-none" style={markStyle}>{markTile}</ChromeLayer>
                  : <View pointerEvents="box-none" style={markStyle}>{markTile}</View>;
              return (
                <React.Fragment key={key}>
                  {built ? (
                    <StagePage owner={owner} stageKey={pageKey} staged={myStage?.mode === 'stage' && myStage.key === pageKey} onNode={notePageNode}>
                      {page}
                      {mark}
                    </StagePage>
                  ) : (
                    <View style={stageStyles.page}>
                      {page}
                      {mark}
                    </View>
                  )}
                </React.Fragment>
              );
            }), ...(scope?.activities ? [caughtUp] : scope || lineLast ? [] : [endPage])]}
          </VerticalPager>

          {showingNear ? (
            <View pointerEvents="box-none" style={[styles.nearLayer, { top: insets.top + TOP_BAND_TOP + TOP_BAND_HEIGHT + 10 }]}>
              {/* A clip's caption has its own Follow beside the name (ReelCaption): the label alone there. */}
              <NearYouTag user={showingNear} over follow={!(showing?.type === 'post' && showing.post.kind === 'clip')} />
            </View>
          ) : null}
          {scopedBack ? (
            // The same plain chevron every other page has. Over a picture it sits on the mark's tile, in
            // the mark's ink: a bare white arrow vanished on a bright sky or a white ceiling.
            <Reanimated.View ref={scopeBackFade.ref as never} pointerEvents="box-none" style={[styles.scopeBackLayer, scopeBackFade.style]}>
              <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={10} onPress={() => goBack()} style={[styles.scopeBack, activeOnPicture && styles.scopeBackTile, activeOnPicture && liquidGlass && styles.scopeBackLiquid, { top: insets.top + (activeOnPicture ? 8 : 10) }]}>
                {activeOnPicture ? <GlassFill radius={19} tint={colors.brand} strength={0.22} fade={scopeBackShown} /> : null}
                <Ionicons name="chevron-back" size={21} color={activeOnPicture ? '#FFFFFF' : colors.text} />
              </Pressable>
            </Reanimated.View>
          ) : null}
          {/* Over a clip or an Instant the phone's clock and battery turn white, as on TikTok, Reels and Shorts:
              the theme's dark clock sank into a dark court, and the top shade keeps a white one clear of a bright sky.
              Only once the picture is in (the cover before it is the page's own ground), and only while this page is in front:
              For you held still under a group's feed keeps quiet, or its white clock vanished on the group's light page. */}
          {!swipeFollow && focused && !paused && activeOnPicture && showing && (showing.type === 'hit' ? inNow(showing.story.id) : showing.type === 'post' && inNow(showing.post.id)) ? <StatusBar style="light" animated /> : null}
          {/* The swipe followed: the same rule, turning once as a swipe is decided (FollowClock). */}
          {swipeFollow && focused && !paused ? <FollowClock rest={clockLight(active)} head={headStore} lightAt={clockLight} /> : null}
        </View>
      )}
    </View>
    </TopBandContext.Provider>
  );
}

/** "INSTANT · 22h left", ticking once a minute so it never reads stale. */
const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center' },
  // An empty feed: centred in the room between the top row's band and the floating bar, on the page's own ground.
  emptyWrap: { flex: 1, alignSelf: 'stretch', justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg },
  groupEmpty: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xl, width: '100%', maxWidth: 360 },
  groupEmptyTitle: { ...typography.title, color: colors.text, textAlign: 'center', marginTop: spacing.md },
  groupEmptyBody: { ...typography.small, color: colors.textMuted, textAlign: 'center', lineHeight: 19 },
  groupEmptyActions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.lg },
  scopeBack: { position: 'absolute', left: 16, padding: 6, zIndex: 6 },
  // Its own layer over the feed, so it can fade as a clip goes onto the comments stage.
  scopeBackLiquid: { backgroundColor: 'transparent' },
  scopeBackLayer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 6 },
  // Over a picture: the mark's tile, 40 square (the sound disc's size), the chevron nudged right of centre to sit centred by eye.
  // Over a picture: the sound button's frosted dark disc with a white chevron, no shadow (Oct 4), nudged right of centre to sit centred by eye.
  scopeBackTile: { width: 38, height: 38, padding: 0, paddingRight: 2, borderRadius: 19, backgroundColor: 'rgba(16,18,17,0.34)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.28)', alignItems: 'center', justifyContent: 'center' },
  wordmarkOverlay: {
    // top comes from the safe-area inset at render; a fixed value put the
    // wordmark under the Dynamic Island on a phone.
    position: 'absolute', width: '100%',
    paddingHorizontal: 20, zIndex: 5, alignItems: 'center',
  },
  pullGreeting: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // The mark sits at the far left of the gap, level with the greeting; the greeting and disc in the middle.
  pullGreetingText: { ...typography.bodyStrong, color: colors.text },
  wordmark: {
    color: colors.brand, ...typography.title, fontSize: 23, ...wordmarkFont('600'), letterSpacing: -0.6,
  },
  // Kept as a hook for anything the wordmark needs over video; the shadow that
  // used to live here was doing more harm than good.
  // Over a clip: the mark alone, top left, with the same soft shadow the caption wears.
  clipMarkOverlay: { alignItems: 'flex-start', paddingLeft: 34 },
  // The mark sits in the same pale tile the sound disc wears: nearly solid, so the green mark stays
  // crisp (fading the whole tile faded the mark too), with a hairline so it holds on a white sky.
  markPill: { width: 46, height: 46, borderRadius: 13, backgroundColor: `${colors.bg}E6`, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  viewer: { flex: 1, width: '100%', minHeight: 0 },
  clip: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  nearLayer: { position: 'absolute', left: 0, right: 0, zIndex: 30 },
  // "Removed: <reason>" across the top of a page an admin took down (only its author and admins ever see
  // one, and only in a scoped feed): level with the back button, clear of it on both sides.
  removedWrap: { position: 'absolute', left: 64, right: 64, alignItems: 'center', zIndex: 6 },
  // On your own: the pill in the same lane as everyone's (clear of the back button), its line under it at the page's width.
  removedStack: { position: 'absolute', left: 16, right: 16, alignItems: 'center', gap: 8, zIndex: 6 },
  removedPillRow: { alignSelf: 'stretch', paddingHorizontal: 48, alignItems: 'center' },
  holdPage: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  bone: { height: 12, borderRadius: 6, backgroundColor: colors.border },
  holdPost: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingBottom: 16 + BAR_OVERLAY_PX, alignItems: 'center' },
  boneFrame: { alignSelf: 'stretch', aspectRatio: 4 / 5, maxHeight: '58%', borderRadius: corner(16), backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  boneRow: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, marginTop: 14 },
  boneAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.border },
  clipFrame: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  clipPortrait: { height: '100%', aspectRatio: 9 / 16, maxWidth: '100%', overflow: 'hidden', backgroundColor: colors.bg },
  clipLandscape: { width: '100%', aspectRatio: 16 / 9, maxHeight: '100%', overflow: 'hidden', backgroundColor: '#000' },
  preview: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 14 },
  court: {
    position: 'absolute',
    top: '15%',
    bottom: '25%',
    left: '12%',
    right: '12%',
    borderWidth: 1,
    borderColor: colors.court,
  },
  net: { position: 'absolute', top: '50%', height: 1, width: '100%', backgroundColor: colors.court },
  service: { position: 'absolute', top: '20%', bottom: '20%', left: '50%', width: 1, backgroundColor: colors.court },
  // On the theme's own pale green (dark green at night), so the theme's text reads on it in every theme.
  previewTitle: {
    color: colors.text,
    fontSize: 16,
    ...font('600'),
    textAlign: 'center',
    backgroundColor: colors.brandDim,
    padding: 8,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  previewNote: {
    color: colors.textMuted,
    fontSize: 11,
    textAlign: 'center',
    maxWidth: 230,
    backgroundColor: colors.brandDim,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  // The words' column: 16 in from the left, as Reels and Shorts sit, and
  // stopping 72 from the right (the rail's 48, its 12 from the edge, 12 of
  // air), so a caption never runs under the rail. `bottom` is set per phone.
  caption: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingLeft: 16,
    paddingRight: 72,
    backgroundColor: 'transparent',
    gap: 8,
  },
  words: { gap: 6 },
  author: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  // The rail: 12 from the edge, one item every 64pt (TikTok's and Reels' rhythm). `bottom` is set per phone.
  // A number only where there is one, but every item the same slot (RAIL_SLOT), so the icons are evenly spaced.
  actions: { position: 'absolute', right: 12, gap: 14 },
  action: { alignItems: 'center', justifyContent: 'flex-start', gap: 2, minWidth: 48, height: RAIL_SLOT },
  // Each glyph centred in the same box, whatever its size (RAIL_ICONS are matched by eye).
  glyphBox: { height: RAIL_GLYPH, justifyContent: 'center', alignItems: 'center' },
  // Counts in the name's weight (TikTok's newest rail), figures all one width so "9" to "10" does not shift.
  // They sit high, where the words' shade is lightest (the rail's own shade is behind them), so they wear the darkest edge (COUNT_EDGE); the heart's count takes this too.
  actionLabel: { color: 'white', fontSize: 13, lineHeight: 16, ...font('600'), letterSpacing: 0.1, fontVariant: ['tabular-nums'], ...COUNT_EDGE },
  // The feed's pages hold their size while the bar ducks, so the bottom few
  // points can sit under a full-size bar: written pages keep that much clear.
  article: { flex: 1, backgroundColor: colors.bg, padding: 20, paddingTop: 64, paddingBottom: POST_BOTTOM, gap: 20 },
  // In a scoped feed the back chevron has its own line above the words.
  articleScoped: { paddingTop: 116 },
  // On a computer a written post is a centred column like a photo post, not
  // a card stretched across the whole window with its words at the far left.
  articleCentred: { width: '100%', maxWidth: 600, alignSelf: 'center' },
  strip: { gap: 8, paddingBottom: 2 },
  stripHead: { gap: 2 },
  stripTitle: { ...typography.heading, fontSize: 16, color: colors.text },
  stripSub: { ...typography.small, color: colors.textMuted },
  stripRow: { gap: 10, paddingHorizontal: 20, paddingVertical: 6 },
  // A card per player: the picture first, the name, the level in its colour, why they're here.
  stripCard: {
    width: 136,
    padding: 12,
    gap: 10,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  stripBody: { alignItems: 'center', gap: 6 },
  stripWords: { alignItems: 'center', gap: 2 },
  stripName: { ...typography.bodyStrong, fontSize: 14, color: colors.text, textAlign: 'center' },
  stripReason: { ...typography.small, fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  threadArticle: { gap: 8, paddingBottom: BAR_OVERLAY_PX + 12 },
  eyebrow: { ...typography.smallStrong, color: colors.textMuted },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  threadMark: { marginRight: 6, marginTop: 6 },
  threadFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 72 },
  // The theme's own colours, so the page belongs to whichever look is on.
  endPage: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  // Centred in its page on every screen size (it sat to the left on a wide computer window).
  endCard: { ...lift, alignSelf: 'center', maxWidth: 520, width: '100%', gap: spacing.lg, padding: spacing.xl, borderRadius: corner(20), backgroundColor: colors.surface, overflow: 'hidden' },
  // No boxes: a whole page of the feed states one thing, so it is placed as PlainPage places one (its top a third
  // of the way down the height the top row and the bar leave), on the page's own 16 margin, with a page's headline.
  plainEndPage: { alignItems: 'stretch', justifyContent: 'flex-start' },
  plainAbove: PLAIN_ABOVE,
  plainBelow: PLAIN_BELOW,
  plainEnd: { alignSelf: 'center', maxWidth: PLAIN_MEASURE, width: '100%' },
  plainEndTitle: { ...plainText.titleXl },
  plainEndBody: { ...plainText.bodyLg },
  plainEndActions: { marginTop: spacing.xl },
  plainGroupEmpty: { width: '100%', maxWidth: PLAIN_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.lg },
  endTile: { width: 56, height: 56, borderRadius: radius.lg, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  endTitle: { ...typography.title, color: colors.text },
  endBody: { ...typography.small, color: colors.textMuted, lineHeight: 19 },
  endActions: { gap: spacing.md, paddingTop: spacing.xs },
  endBackWrap: { alignSelf: 'center' },
  endBack: { ...typography.smallStrong, color: colors.textMuted },
  caughtWords: { gap: spacing.xs },
  // "Earlier posts", a hairline either side: the posts you have seen start on the next page.
  earlierRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: spacing.xs },
  earlierRule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  earlierLabel: { ...typography.smallStrong, color: colors.textMuted },
});

/**
 * The Feed tab: For you, and a feed for each group you are in (migration 67),
 * picked from the words across the top. For you stays built underneath a
 * group's feed (held still), so coming back finds it where you left it. One
 * person's or one court's feed (a scope) is the plain feed, with no row.
 */
/** How long after the Feed comes on show the page on show is counted as seen (taps that answer sooner only). */
const FEED_VIEW_AFTER_MS = 450;

function FeedTab({ scope, previewSection }: { previewSection?: string; scope?: FeedScope } = {}) {
  useSimTrace('Feed');
  if (scope) return <Home scope={scope} previewSection={previewSection} />;
  return <GroupedFeed />;
}

/**
 * One kept feed over For you: fades in when chosen, out (and untouchable) when not.
 * Whether it shows at rest is React's (the outer view's plain opacity); the
 * animated fade inside always rests at 1, so a settled value Reanimated drops
 * unsynced on a phone can never leave a chosen feed invisible (Oct 23).
 */
function FeedLayer({ feed, shown, cut = false, children }: { feed: string; shown: boolean; cut?: boolean; children: React.ReactNode }) {
  const [vis, setVis] = useState(0);
  const visRef = useRef(0);
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const o = useSharedValue(1);
  const visV = useSharedValue(0);
  // Picked in the Feed's windows: up at its own card while that grows back, before it is the one on show
  // (features/feed/FeedWindowsView), at once and whole, as a feed handed over from them is. Two frames on,
  // it counts as drawn there, and the card's picture starts giving way to it.
  const rising = useWindowsRising(feed);
  // The feed the windows opened on, once a pick has made another the one on show: still up at its own
  // card as that slides off, until the windows close (never cut out while part of it is on screen).
  const leaving = useWindowsLeaving(feed);
  const up = rising || leaving;
  useEffect(() => {
    if (!rising) return undefined;
    cancelAnimation(o);
    o.value = 1;
    let id = requestAnimationFrame(() => { id = requestAnimationFrame(() => noteFeedShown(feed)); });
    return () => {
      cancelAnimationFrame(id);
      // Down again without becoming the one on show (the windows were taken down on the way): hidden, as before.
      if (!shownRef.current) { visRef.current = 0; setVis(0); }
    };
  }, [rising, feed, o]);
  const hidden = useCallback(() => { if (!shownRef.current) { visRef.current = 0; setVis(0); } }, []);
  // React shows it only once the fade's 0 has landed on the animation thread: shown in the same
  // pass as a write from here, an iPhone could draw the whole feed at full strength for a frame
  // (the inner view's first-frame opacity is 1) before blanking it and fading it in.
  const reveal = useCallback(() => {
    if (!shownRef.current) return;
    visRef.current = 1;
    setVis(1);
    o.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) });
  }, [o]);
  useEffect(() => {
    const ease = { duration: 220, easing: Easing.out(Easing.quad) };
    // Handed over from the Feed's windows: shown or hidden at once, under the picked card (no cross-fade).
    if (cut) {
      cancelAnimation(o);
      o.value = 1;
      visRef.current = shown ? 1 : 0;
      setVis(shown ? 1 : 0);
      return;
    }
    if (shown) {
      if (visRef.current) { o.value = withTiming(1, ease); return; }
      // From hidden: the fade goes to 0 behind React's 0 first, then React shows it and it fades in.
      o.value = withTiming(0, { duration: 0 }, (done) => { 'worklet'; if (done) runOnJS(reveal)(); });
    } else {
      o.value = withTiming(0, ease, (done) => { 'worklet'; if (done) runOnJS(hidden)(); });
    }
  }, [shown, o, hidden, reveal]); // eslint-disable-line react-hooks/exhaustive-deps
  // Hidden by React now: the fade inside goes back to its rest (1) behind it (unless it has been
  // chosen again meanwhile, and is on its way in from 0).
  useEffect(() => {
    visV.value = vis || up ? 1 : 0;
    if (vis || up) return undefined;
    const id = requestAnimationFrame(() => { if (!visRef.current && !shownRef.current) o.value = 1; });
    return () => cancelAnimationFrame(id);
  }, [vis, up, visV, o]);
  const fade = useAnimatedStyle(() => ({ opacity: o.value }));
  const glassFade = useDerivedValue(() => visV.value * o.value);
  // Its clips' glass (the sound disc, the level pill, See stats) is a plain fill while it cross-fades (Oct 22 sweep, item 5).
  return (
    <View pointerEvents={shown ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { opacity: up ? 1 : cut ? (shown ? 1 : 0) : vis }]}>
      <Reanimated.View style={[StyleSheet.absoluteFill, fade]}><GlassFadeScope value={glassFade}>{children}</GlassFadeScope></Reanimated.View>
    </View>
  );
}

/** The top row's "Activities" word, held where a group's id would be. */
const ACTIVITIES = 'activities';

/**
 * For the Feed's windows: the posts a feed would show, newest first (For you: everything you can
 * reach; a group: its own; Activities: your friends' sessions). Activities without the players near a
 * new player (only the Activities feed itself knows them).
 */
function feedPostsOf(key: string, app: ReturnType<typeof useApp>): Post[] {
  const me = app.currentUserId;
  const hidden = new Set([...app.blockedIds, ...app.mutedIds]);
  const follows = new Set(app.followingIds);
  const none = new Set<string>();
  const group = key === ACTIVITIES || key === FOR_YOU ? undefined : app.feedGroups.find((g) => g.id === key);
  // The gallery leaves out someone else's photo-less session an admin pushed down (ActivitiesGallery): never counted
  // as new here either, as it is never on screen to be seen.
  const down = key === ACTIVITIES && isGalleryLook(ACTIVITIES_LOOK) ? demotedPosts() : null;
  const out: Post[] = [];
  for (const p of app.posts) {
    if (hidden.has(p.authorId) || unfinishedClip(p, me)) continue;
    if (key === ACTIVITIES ? !(isGalleryLook(ACTIVITIES_LOOK) ? inActivitiesGallery(p, me, follows, none) : isActivity(p, me, follows, none)) : key === FOR_YOU ? !reachable(p) : !(inGroupFeed(p, key, group) && reachable(p))) continue;
    if (down?.has(p.id) && !!p.session && p.authorId !== me && !hasPicture(p)) continue;
    out.push(p);
  }
  return out.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/**
 * Activities as a gallery (ACTIVITIES_LOOK 'gallery' or 'gallery-rollup', Nov 28): one continuous list rather than a
 * page per session. The same people and rules as Home's Activities (blocked, muted, unfollowed private, taken down,
 * group-only, archived and unfinished posts left out; newest first; an admin's pushed-down ones last) and the same
 * start for a new player (the follow suggestions, and the sessions near them asked for once). The list decides what
 * it draws of them. A session without a photo by someone else that an admin pushed down is left out altogether: in
 * 'gallery-rollup' it would otherwise join its day's "who played" row, up where that day is.
 */
function ActivitiesGallery({ paused, onChrome, row }: { paused: boolean; onChrome?: (c: FeedChrome) => void; row?: SharedValue<number> }) {
  const { ready, posts, users, followingIds, blockedIds, blockedMeIds, mutedIds, currentUserId, actions } = useApp();
  const nearAuthors = useNearYouAuthors(true);
  const connectRow = useConnectRow();
  // Decided once, as Home's Activities decides its start page: a new player, or a watch still to connect. Once
  // there it stays, so following your fifth player from it never pulls it out from under you.
  const startKept = useRef(false);
  if (!startKept.current && ready && (followingIds.length < START_UNDER || (connectRow.known && connectRow.offer))) startKept.current = true;
  const showStart = startKept.current;
  const askedNear = useRef(false);
  useEffect(() => {
    if (!showStart || askedNear.current) return;
    askedNear.current = true;
    void actions.loadRecentSessionPosts();
  }, [showStart, actions]);
  // The list is never a picture under the top row: its words stay dark, the bar its own.
  useEffect(() => { if (!paused) onChrome?.({ picture: false, hidden: false, pinched: false }); }, [paused, onChrome]);
  const [demotedTick, setDemotedTick] = useState(0);
  useEffect(() => onDemotedChange(() => setDemotedTick((n) => n + 1)), []);
  const list = useMemo(() => {
    const follows = new Set(followingIds);
    // Whoever blocked you too (the server keeps their posts from you already; this list never relies on it).
    const hidden = new Set([...blockedIds, ...blockedMeIds, ...mutedIds]);
    const unfollowedPrivate = new Set(users.filter((u) => u.isPrivate && u.id !== currentUserId && !follows.has(u.id)).map((u) => u.id));
    const down = demotedPosts();
    const acts = posts
      .filter((p) => inActivitiesGallery(p, currentUserId, follows, nearAuthors) && !hidden.has(p.authorId) && !unfollowedPrivate.has(p.authorId) && !unfinishedClip(p, currentUserId)
        && !(down.has(p.id) && !!p.session && p.authorId !== currentUserId && !hasPicture(p)))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const byKey = new Map(acts.map((p) => [`p:${p.id}`, p]));
    return sinkDemoted(acts.map((p) => `p:${p.id}`), down).flatMap((k) => byKey.get(k) ?? []);
  }, [posts, users, followingIds, blockedIds, blockedMeIds, mutedIds, currentUserId, nearAuthors, demotedTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const nearCount = useMemo(() => list.filter((p) => nearAuthors.has(p.authorId)).length, [list, nearAuthors]);
  return <ActivitiesList posts={list} rollup={ACTIVITIES_LOOK === 'gallery-rollup'} showStart={showStart} nearCount={nearCount} near={nearAuthors} paused={paused} row={row} />;
}

/** For the Feed's windows: where a feed not built yet would start (its newest post), for its card. */
function firstSpotOf(key: string, app: ReturnType<typeof useApp>): Spot | null {
  const best = feedPostsOf(key, app)[0];
  if (!best) return null;
  const authorId = best.authorId;
  return spotOfPost(best, `p:${best.id}`, app.users.find((u) => u.id === authorId)?.name);
}

/** For the Feed's windows: the line under a card's name (who posted, and how many this phone has not shown you). */
function windowMetaOf(key: string, app: ReturnType<typeof useApp>): WindowMeta | null {
  const me = app.currentUserId;
  const posts = feedPostsOf(key, app).filter((p) => p.authorId !== me);
  if (!posts.length) return null;
  const seen = seenOnPhone(me);
  const fresh = posts.filter((p) => !seen.has(`p:${p.id}`));
  const avatars: WindowMeta['avatars'] = [];
  for (const p of fresh.length ? fresh : posts) {
    if (avatars.length >= 3) break;
    if (avatars.some((a) => a.id === p.authorId)) continue;
    const u = app.users.find((x) => x.id === p.authorId);
    if (u) avatars.push({ id: u.id, name: u.name, seed: u.avatarSeed, uri: u.avatarUrl });
  }
  return { avatars, fresh: fresh.length, newestAt: posts[0]?.createdAt };
}

function GroupedFeed() {
  const app = useApp();
  const { feedGroups, feedGroupInvites, currentUserId, actions } = app;
  const [groupId, setGroupId] = useState<string | null>(null);
  const [chrome, setChrome] = useState<FeedChrome>({ picture: false, hidden: false, pinched: false });
  // How far the top row is away (0 shown, 1 gone), moved by the scroll of whichever feed is on show.
  const row = useSharedValue(0);
  // Switching feeds always shows the row.
  useEffect(() => { showRow(row); }, [groupId, row]);
  useEffect(() => { if (currentUserId) void actions.loadFeedGroups(); }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  // A group you left (or were taken out of) goes back to For you.
  useEffect(() => { if (groupId && groupId !== ACTIVITIES && !feedGroups.some((g) => g.id === groupId)) setGroupId(null); }, [feedGroups, groupId]);
  // Opened from a group's page ("See the feed").
  useEffect(() => onOpenGroupFeed((id) => { tookGroupFeed(); setGroupId(id); }), []);
  // The simulator proof harness only (simDriver: demo builds with EXPO_PUBLIC_SIM_DRIVER; nothing elsewhere): "feed to=activities" or "feed to=foryou".
  useEffect(() => simAction('feed', (q) => setGroupId(q.to === 'activities' ? ACTIVITIES : null)), []);
  // The last three feeds opened, kept built.
  const [kept, setKept] = useState<string[]>([]);
  useEffect(() => { if (groupId) setKept((k) => (k.includes(groupId) ? k : [...k.slice(-2), groupId])); }, [groupId]);
  useEffect(() => { setKept((k) => k.filter((key) => key === ACTIVITIES || feedGroups.some((g) => g.id === key))); }, [feedGroups]);
  // The Feed's windows: a card resting in the middle has its feed built behind the cards (hidden), so
  // picking it is instant. Never at the cost of the feed on show; the oldest other one goes instead.
  const groupIdRef = useRef(groupId);
  groupIdRef.current = groupId;
  const prepareFeed = useCallback((key: string) => {
    setKept((k) => {
      if (k.includes(key)) return k;
      const next = [...k, key];
      while (next.length > 3) {
        const drop = next.findIndex((x) => x !== groupIdRef.current && x !== key);
        if (drop < 0) break;
        next.splice(drop, 1);
      }
      return next;
    });
  }, []);
  // Handed over from the windows (a card picked): the kept feeds show and hide at once, under the
  // picked card, rather than with their own cross-fade (FeedLayer). Read as this draws for the switch.
  const handover = windowsState().phase === 'closing' && windowsState().target !== null;
  const forYouChrome = useCallback((c: FeedChrome) => { if (!groupId) setChrome(c); }, [groupId]);
  const groupChrome = useCallback((c: FeedChrome) => setChrome(c), []);
  // The quiet pill (tabBarLook) turns dark over a picture, as the glass one does by itself.
  useEffect(() => { setFeedOnPicture(chrome.picture); }, [chrome.picture]);
  const insets = useSafeAreaInsets();
  // Android's Back on a group's feed goes back to For you rather than leaving
  // the Feed. A feed pinched in is let out first (its own Back, in Home).
  useAndroidBack(() => { if (closeFeedWindows()) return true; if (!groupId || chrome.hidden) return false; setGroupId(null); return true; });
  // Hold the row (or the bar's Feed tab) for every feed side by side (features/feed/feedWindows): admins first.
  const windowsOn = useFeedWindowsOn();
  const activitiesTip = useTip('activities', groupId === ACTIVITIES);
  const waiting = feedGroups.some((g) => g.requests.length > 0 && g.members.some((m) => m.id === currentUserId && m.admin));
  // Each feed's card in the windows, in the top row's order (FeedWindows' feeds, below).
  const windowOrder = [ACTIVITIES_KEY, FOR_YOU, ...feedGroups.map((g) => g.id)];
  return (
    <View style={{ flex: 1, alignSelf: 'stretch' }}>
      {/* The windows' dark ground, only while they are up; each built feed below is its own card (WindowsLayer). */}
      <WindowsGround />
      <WindowsLayer index={windowOrder.indexOf(FOR_YOU)} base>
        <SnapFrame feed={FOR_YOU}>
          <Home topRow paused={!!groupId} onChrome={forYouChrome} onSwipe={markFeedSwiped} row={row} />
        </SnapFrame>
      </WindowsLayer>
      {/* Feeds already opened stay built (paused, see-through) and cross-fade in, so a switch
          is a fade rather than building a whole feed on the spot (Oct 4, owner: "way smoother"). */}
      {kept.map((key) => (
        <FeedLayer key={key} feed={key} shown={key === groupId} cut={handover}>
          <WindowsLayer index={windowOrder.indexOf(key)}>
            <SnapFrame feed={key}>
              {/* Activities as a gallery (ACTIVITIES_LOOK; 'now' is the pages, one session per swipe, exactly as before). */}
              {key === ACTIVITIES && isGalleryLook(ACTIVITIES_LOOK)
                ? <ActivitiesGallery paused={key !== groupId} onChrome={key === groupId ? groupChrome : undefined} row={row} />
                : <Home scope={key === ACTIVITIES ? { activities: true } : { groupId: key }} paused={key !== groupId} onChrome={key === groupId ? groupChrome : undefined} onSwipe={markFeedSwiped} row={row} />}
            </SnapFrame>
          </WindowsLayer>
        </FeedLayer>
      ))}
      <WindowsClosedOnly>
        <TipBubble tip="activities" shown={activitiesTip.shown} onClose={activitiesTip.close} pointer="up" style={{ top: insets.top + TOP_BAND_TOP + TOP_BAND_HEIGHT + 4, left: 16, right: 16 }} />
      </WindowsClosedOnly>
      {currentUserId ? (
        <WindowsRow
          groups={feedGroups}
          selected={groupId}
          onSelect={(next) => { if (next !== groupId) { if (windowsOn) noteRowSwitch(); setGroupId(next); } }}
          onHold={windowsOn ? showWindowsFromRow : undefined}
          onHoldStart={windowsOn ? noteFeedPressIn : undefined}
          onPlus={() => router.push('/find-groups')}
          onPicture={chrome.picture}
          hidden={chrome.hidden}
          pinched={chrome.pinched}
          row={row}
          waiting={waiting}
          invites={feedGroupInvites.length}
        />
      ) : null}
      {windowsOn ? (
        <FeedWindows
          feeds={[{ key: ACTIVITIES_KEY, name: 'Activities' }, { key: FOR_YOU, name: 'For you' }, ...feedGroups.map((g) => ({ key: g.id, name: g.name }))]}
          current={groupId ?? FOR_YOU}
          onChoose={(key) => setGroupId(key === FOR_YOU ? null : key)}
          onPrepare={prepareFeed}
          blocked={chrome.hidden}
          firstSpot={(key) => firstSpotOf(key, app)}
          metaOf={(key) => windowMetaOf(key, app)}
        />
      ) : null}
    </View>
  );
}

/** A hold on the Feed's top row. */
const showWindowsFromRow = (finger = false) => requestFeedWindows('row', finger);

export default asTabRoute<{ previewSection?: string; scope?: FeedScope }>(FeedTab, '/');
