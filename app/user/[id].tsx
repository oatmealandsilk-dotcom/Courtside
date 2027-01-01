import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { show as showToast } from '@/lib/toast';
import { Image, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Press } from '@/components/Press';
import { RisingSheet, SheetGrabber } from '@/components/RisingSheet';
import { router, useLocalSearchParams } from 'expo-router';
import { goBack, isChatOf, openOrReturn, useStillInFront } from '@/lib/goBack';
import { requestSection } from '@/features/navigation/swipeOrder';
import { goToTab } from '@/features/navigation/startTab';
import Ionicons from '@expo/vector-icons/Ionicons';

import { LevelPill } from '@/components/LevelPill';
import { SectionPager } from '@/components/SectionPager';
import Reanimated from 'react-native-reanimated';
import { useTabUnderline } from '@/features/navigation/useTabUnderline';
import { TileCover } from '@/components/TileCover';
import { CarouselMark } from '@/components/CarouselMark';
import { ActivityLoading, ActivityPane } from '@/components/profile/ActivityPane';
import { SessionTile } from '@/components/session/SessionTile';
import { hasSessionStats, sessionOnly } from '@/features/activity/format';
import { StreakFlame } from '@/components/StreakFlame';
import { shownStreak } from '@/features/practice/streakFlame';
import { Tappable } from '@/components/Tappable';
import { HoldToZoomAvatar } from '@/components/HoldToZoomAvatar';
import { Button, EmptyState, Screen, quietTintFor, selfTint } from '@/components/ui';
import { PairPhotoRow } from '@/features/headToHead/PairPhotoRow';
import { PlayerPhotosRow } from '@/features/photoBank/PlayerPhotosRow';
import { PlayerCard } from '@/components/tennis/PlayerCard';
import { useProfileLook } from '@/features/profile/profileQuiet';
import { tennisCardEdge, useOldTennisCard, useTennisProfileWash } from '@/features/players/makeover/tennisProfileLook';
import { compactNumber } from '@/lib/format';
import { TileViews } from '@/components/TileViews';
import { TilePin } from '@/components/TilePin';
import { TileRemoved } from '@/features/moderation/RemovedNote';
import { SuggestedPlayers } from '@/components/SuggestedPlayers';
import { useDiscoverPeople } from '@/features/people/discoverPeople';
import { notKnownAdult } from '@/features/players/age';
import { isOfficial } from '@/features/players/official';
import { askToHit } from '@/features/players/courtLink';
import { HeadToHeadCard } from '@/components/HeadToHeadCard';
import { PartnerStreakCard, PartnerStreakLine } from '@/components/PartnerStreak';
import { LESS_AI, LESS_AI_ROUND2 } from '@/theme/look';
import { PROFILE_TABS_LOOK, ProfileTabRow } from '@/features/profile/ProfileTabRow';
import { routeId } from '@/lib/routeId';
import { useApp, useReach } from '@/store/AppContext';
import { openGridTile } from '@/features/posts/openTile';
import { isClipPost, taggedPosts } from '@/features/posts/personPosts';
import { usePostsOf } from '@/features/posts/useLoads';
import { buttonShape, colors, radius, spacing, typography, font } from '@/theme';
import { TextScale, oneLine } from '@/theme/textScale';
import { usePerson } from '@/features/players/usePerson';
import { useArrived } from '@/lib/useArrived';
import { useGoes } from '@/lib/useGoes';
import { usePressV2, useTapFast } from '@/features/navigation/pressV2';
import { useQuickFollow, type FollowShown } from '@/components/FollowPill';
import { useMessageReady } from '@/features/messages/useMessageReady';
import type { Post } from '@/data/types';
import { afterMenu, confirmBlock, confirmReport, confirmUnfollow } from '@/lib/confirm';
import { afterReport } from '@/features/moderation/reportThanks';
import { CourtSpinner } from '@/components/CourtSpinner';
import { ProfileSkeleton } from '@/components/Skeleton';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { publicRoute } from '@/features/share/publicRoute';
import { useModalSheetBottom } from '@/lib/modalSheet';
import { OfficialCheck } from '@/components/OfficialCheck';
import { shownName } from '@/features/people/shownName';
import { FOLLOW_SLOP, GRID_GAP, PROFILE_POLISH, TILE_MARK_CENTRED, TILE_VIEWS_INSET, gridTile, gridTileStyle } from '@/features/profile/profilePolish';
import { spokenKind } from '@/features/posts/postWord';
import { PAGE_TOP, SECTION_ROW, useSectionFloor } from '@/features/profile/sectionFloor';
import { tileCropLayer } from '@/lib/crop';

/** Follow, Message and Edit profile at your own profile's height (its tallButton), so the two pages' buttons match. */
const tallButton = { minHeight: buttonShape.profileHeight };

// Activity (Oct 24, owner): their posts that carry a hit's or a match's numbers, as on your own profile.
const TABS = ['Posts', 'Activity', 'Clips', 'Tagged'] as const; // Activity second (Oct 25, owner: yes to All · Activity · Clips · Tagged).

/**
 * Someone else's profile, laid out like your own: picture in the middle, name
 * and level, followers · following, Follow and Message, their tennis profile
 * card, then a grid of what they have posted. A private account shows only
 * the top until they have let you follow.
 */
/** A player who is gone is not a dead end: on to Find Players. */
const findPlayers = { label: 'Find players', onPress: () => { requestSection('/discuss', 'players'); goToTab('/discuss'); } };

function UserProfile() {
  const styles = useThemedStyles(styleDefinitions);
  // The quieter Profile (features/profile/profileQuiet): plain words on the page, no tinted tags or boxes.
  const profileLook = useProfileLook();
  const quiet = profileLook === 'on';
  // The looks in between (mid1 Light tint, mid2 Soft card, mid3 Plain with colour).
  const between = profileLook === 'mid1' || profileLook === 'mid2' || profileLook === 'mid3' ? profileLook : undefined;
  // Their Tennis profile as yours is on your Profile tab (Dec 19, owner, of another player's plain section: "This should
  // look like how your tennis profile does on your profile"): the same banner, edge to edge on the same band in the
  // same colours (Sage on Clean, Night's in dark, each court's own), with their words and numbers; the props are
  // worked out exactly as app/(tabs)/profile does them.
  const softWash = useTennisProfileWash() && (quiet || between === 'mid3');
  const oldTennis = useOldTennisCard();
  const tennisWash = oldTennis && between !== 'mid1' && between !== 'mid2' ? oldTennis : softWash;
  const tennisEdge = tennisCardEdge && between !== 'mid1' && between !== 'mid2';
  const id = routeId(useLocalSearchParams<{ id: string }>().id);
  const { users, posts, coaches, currentUser, currentUserId, followingIds, followEdges, followRequests, mutedIds, blockedIds, blockedMeIds, actions } = useApp();
  useReach();
  const person = usePerson(id);
  // Their posts come in when their profile is opened, so the grid and the
  // counts are whole however old the posts are.
  const loads = usePostsOf(id);
  const { refresh } = actions;
  const { again } = loads;
  const pull = useCallback(() => { again(); return refresh({ about: id ? [id] : [] }); }, [again, refresh, id]);
  // Their next tournament shows on the banner only while you follow each other (migration 123): asked again on
  // opening, as their Tennis profile does, so an unfollow since the app opened hides it.
  const otherId = id && id !== currentUserId ? id : null;
  const { loadTournamentPlans } = actions;
  useEffect(() => { if (otherId) void loadTournamentPlans(); }, [otherId, loadTournamentPlans]);
  // Message's server check, asked as the page opens, so the tap is not kept waiting on it (useMessageReady).
  useMessageReady(otherId && !blockedIds.includes(otherId) ? otherId : null);
  const [menuOpen, setMenuOpen] = useState(false);
  // The ⋯ menu's sheet is built the first time it opens, not with the page (the quicker press feel's):
  // it is never on screen as the page slides in.
  const [menuBuilt, setMenuBuilt] = useState(false);
  if (menuOpen && !menuBuilt) setMenuBuilt(true);
  // Message waits on a server check; a second tap meanwhile must not open the chat twice.
  const opening = useRef(false);
  const inFront = useStillInFront();
  const [openingChat, setOpeningChat] = useState(false);
  // Opened from that very chat (its name, View profile): Message goes back to it rather than opening a second copy.
  const toChat = (id: string) => openOrReturn(`/messages/${id}`, isChatOf(id));
  // The menu clears Android's navigation bar, and a message meanwhile shows as the phone's own alert (modalSheet).
  const menuBottom = useModalSheetBottom(menuOpen, spacing.xxl);
  // More players under Follow (discoverPeople's PROFILE_MORE_PLAYERS): the profile followed with this page's Follow
  // in this visit, and whether its x closed them again.
  const { profileMore } = useDiscoverPeople();
  const [moreFor, setMoreFor] = useState<string | null>(null);
  const [moreClosed, setMoreClosed] = useState(false);
  const [tab, setTab] = useState<typeof TABS[number]>('Posts');
  const { width: windowWidth, height: windowHeight, scale: pixelScale } = useWindowDimensions();
  // On a phone the page's column is the window less its two side margins, known before anything is
  // laid out: the tab row and the grid start at that width, so measuring them on arriving changes
  // nothing and the page is not drawn a second time as it slides in (Oct 25, owner: "The response
  // times here take way way way way way tooo long"). Anywhere wider, measured as before.
  const column = windowWidth < 600 ? Math.floor(windowWidth - spacing.lg * 2) : 0;
  // The green line under Posts / Clips / Tagged rides with the swipe and glides on a tap, as on your own profile (Oct 22).
  const [tabWidth, setTabWidth] = useState(column / TABS.length);
  const underline = useTabUnderline(TABS.indexOf(tab), TABS.length, tabWidth);
  const [gridW, setGridW] = useState(column);
  // Polished (profilePolish): flush with the page's edges and an even gap between, in whole pixels, as on your own.
  const tileW = PROFILE_POLISH ? gridTile(gridW || windowWidth - spacing.lg * 2, pixelScale) : Math.floor((gridW || windowWidth - spacing.lg * 2) / 3);
  const tileH = Math.round((tileW * 4) / 3);

  const user = users.find((u) => u.id === id);
  const userId = user?.id;

  // Their four grids' posts, worked out once each time their posts change, as your own Profile
  // does, not twice per grid on every redraw (Oct 24, owner: "Buttons need to be way more
  // responsive. They are way to delayed when I click them"): a page can only start to slide in
  // once all of it is built.
  const lists = useMemo(() => {
    if (!userId) return { Posts: [], Clips: [], Activity: [], Tagged: [] } as Record<(typeof TABS)[number], Post[]>;
    const newestFirst = (a: Post, b: Post) => Number(!!b.pinned) - Number(!!a.pinned) || Date.parse(b.createdAt) - Date.parse(a.createdAt);
    // A post shared to a group lives in that group's feed only (migration 67).
    const own = posts.filter((p) => p.authorId === userId && !p.archived && !p.groupId);
    return {
      Posts: own.filter((p) => !sessionOnly(p)).sort(newestFirst),
      Clips: own.filter(isClipPost).sort(newestFirst),
      Activity: own.filter((p) => !!p.session && hasSessionStats(p.session)).sort(newestFirst),
      // (Newest first alone: a post is pinned to its author's own page, not to this one.)
      Tagged: taggedPosts(posts, userId, blockedIds, mutedIds).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    } as Record<(typeof TABS)[number], Post[]>;
  }, [posts, userId, blockedIds, mutedIds]);

  // The grid you open on is built with the page; the other three once it has slid in (useArrived),
  // off screen beside it, so nothing shows filling in. Each stays built once it has been.
  // That wait is the quicker press feel's (pressV2). Not on the website, which has no slide to wait for: there the page
  // opens with what is above the grid, and the grid you see, then the other three, come right after it (useGoes).
  const quick = usePressV2() && Platform.OS !== 'web';
  // Taps answering sooner (pressV2's TAP_FAST, admins first): Message, below.
  const tapFast = useTapFast();
  const goes = useGoes(2, Platform.OS === 'web');
  const arrived = useArrived(quick) && goes > 1;
  const built = useRef(new Set<(typeof TABS)[number]>()).current;
  if (goes) built.add(tab);
  if (arrived) TABS.forEach((t) => built.add(t));
  const builtKey = TABS.filter((t) => built.has(t)).join();

  // The first grid's tiles that can be on screen as the page slides in (it starts at least half a
  // screen down), with the page; the rest once it has slid in, below the screen's edge, so the page
  // never waits on tiles nobody can see yet (the quicker press feel's, like the other grids).
  const firstTiles = (Math.ceil(windowHeight / 2 / Math.max(tileH, 1)) + 1) * 3;
  // Each section at least the screen under its row, so landing on a short one never jumps the page up (sectionFloor).
  const floor = useSectionFloor(PAGE_TOP.pushed + SECTION_ROW);
  // Nothing posted yet (Dec 28, owner, of a new player's page: "looks like super plain"): their Posts say how to meet them,
  // with players you may know under it. Only for someone the hit form
  // itself would invite (its mayAsk): one you may message, and following each other unless you are known to be an adult.
  const mayAsk = !!userId && userId !== currentUserId && !blockedIds.includes(userId) && !blockedMeIds.includes(userId) && !isOfficial(userId) && actions.canMessage(userId)
    && !!currentUser && (!notKnownAdult(currentUser) || (followEdges.some((e) => e.followerId === currentUserId && e.followingId === userId) && followEdges.some((e) => e.followerId === userId && e.followingId === currentUserId)));
  // That page has its own row of players, so Follow opens no second one.
  const emptyPosts = loads.state === 'done' && !lists.Posts.length;
  const firstName = user?.name.split(' ')[0] ?? '';
  const grid = (section: (typeof TABS)[number]) => {
    const items = arrived ? lists[section] : lists[section].slice(0, firstTiles);
    return (
        <View style={{ minHeight: floor }}>
            {/* Activity (Dec 28, owner): a list, a calendar or photos first, as on your own (components/profile/ActivityPane). */}
            {section === 'Activity' ? (lists.Activity.length ? <ActivityPane posts={lists.Activity} hidden={blockedIds} onOpen={(p) => openGridTile(p, userId ?? '', 'activity', lists.Activity, currentUserId)} /> : loads.state === 'loading' ? <ActivityLoading /> : null)
            : <View style={[styles.grid, PROFILE_POLISH && styles.gridPolished, !lists[section].length && loads.state !== 'loading' && styles.gridEmpty]} onLayout={(e) => { const w = Math.floor(e.nativeEvent.layout.width); if (w > 0 && w !== gridW) setGridW(w); }}>
              {items.map((p, i) => (
                <Press key={p.id} accessibilityRole="link" accessibilityLabel={`Open ${p.pinned && section !== 'Tagged' ? 'pinned ' : ''}${spokenKind(p)}: ${p.body}`} onPress={() => openGridTile(p, userId ?? '', section === 'Clips' ? 'clips' : section === 'Tagged' ? 'tagged' : 'own', lists[section], currentUserId)} style={[styles.tile, PROFILE_POLISH ? [styles.tilePolished, gridTileStyle(i, tileW, tileH)] : { width: tileW, height: tileH }]}>
                  <View style={[StyleSheet.absoluteFill, styles.tileBlank]}><Text numberOfLines={5} style={styles.tileText}>{p.body}</Text></View>
                  {p.thumbnailUrl ? <TileCover accessibilityIgnoresInvertColors uri={p.thumbnailUrl} style={tileCropLayer(p)} contentFit="cover" recyclingKey={p.id} transition={120} /> : p.session && hasSessionStats(p.session) && !p.imageUrl && !p.videoUrl ? <SessionTile session={p.session} width={tileW} /> : null}
                  {/* Several photos: the stacked mark, where a clip has its play mark. */}
                  <CarouselMark post={p} inset={PROFILE_POLISH ? TILE_MARK_CENTRED : undefined} />
                  {/* White on a picture or a session tile; on the pale text tile, the muted ink, so it still shows. */}
                  {isClipPost(p) && (() => { const bare = !p.thumbnailUrl && !(p.session && hasSessionStats(p.session) && !p.imageUrl && !p.videoUrl); return <Ionicons name="play" size={14} color={bare ? colors.textMuted : '#FFFFFF'} style={[styles.tilePlay, bare && styles.tilePlayFlat, PROFILE_POLISH && styles.tilePlayCentred]} />; })()}
                  {(p.videoUrl || p.kind === 'clip') && (p.views ?? 0) > 0 ? <TileViews views={p.views ?? 0} inset={PROFILE_POLISH ? TILE_VIEWS_INSET : undefined} /> : null}
                  {/* Pinned, top left; the tile's own label says "pinned" to a screen reader. */}
                  {p.pinned && section !== 'Tagged' ? <TilePin /> : null}
                  {/* Taken down (migration 108): only admins ever see someone else's, dimmed and marked. */}
                  {p.removed ? <TileRemoved /> : null}
                </Press>
              ))}
              {/* Still on their way: quiet tiles where they will be, never "none". */}
              {!lists[section].length && loads.state === 'loading' ? [0, 1, 2, 3, 4, 5].map((i) => <View key={i} accessible={i === 0} accessibilityLabel={i === 0 ? 'Loading' : undefined} style={[styles.tile, PROFILE_POLISH ? [styles.tilePolished, gridTileStyle(i, tileW, tileH)] : { width: tileW, height: tileH }]} />) : null}
            </View>}
            {!lists[section].length && loads.state === 'failed' ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load their posts" body="Check your connection and try again." action={{ label: 'Try again', onPress: loads.retry }} /> : null}
            {section === 'Posts' && !lists.Posts.length && loads.state === 'done' && userId && userId !== currentUserId ? (
              <>
                <EmptyState title="No posts yet" body={mayAsk ? `Hit with ${firstName} and be in the first one.` : 'Their shared moments will appear here.'} action={mayAsk ? { label: `Ask ${firstName} to hit`, onPress: () => askToHit([userId]) } : undefined} />
                {/* Not leaned to their town (near): the same few players on every empty page, so browsing asks the server nothing new. */}
                <SuggestedPlayers exclude={[userId, ...mutedIds]} />
              </>
            ) : !lists[section].length && loads.state === 'done' && <EmptyState title={section === 'Tagged' ? 'No tagged posts yet' : section === 'Activity' ? 'No activity yet' : `No ${section.toLowerCase()} yet`} body={section === 'Activity' ? 'Hits and matches they post with their stats show up here.' : 'Their shared moments will appear here.'} />}
        </View>
    );
  };
  // Built again only when what they show changes, not on every redraw of the page (a Follow, the menu).
  const panes = useMemo(
    () => TABS.map((section) => (built.has(section) ? grid(section) : <View style={{ minHeight: floor }} />)),
    [lists, builtKey, arrived, firstTiles, gridW, tileW, tileH, styles, userId, loads.state, floor, blockedIds, mutedIds, mayAsk, firstName], // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (!user) {
    return (
      <Screen title="Player" compactTitle onBack={() => goBack()}>
        {/* "No such player" only once the server has said so: someone who joined since the app opened is asked for first (usePerson). */}
        {person.state === 'none' ? <EmptyState icon="person-outline" title="Player not found" body="They may have deleted their account." action={findPlayers} />
          : person.state === 'failed' ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load this player" body="Check your connection and try again." action={{ label: 'Try again', onPress: person.retry }} />
          : <ProfileSkeleton />}
      </Screen>
    );
  }

  const isMe = currentUserId === user.id;
  // A suspended account shows nothing but that it is unavailable (its posts are hidden by the
  // database too, migration 115). Admins still see it whole, to review and lift the suspension.
  if (user.suspended && !isMe && !currentUser?.isAdmin) {
    return (
      <Screen title="Player" compactTitle onBack={() => goBack()}>
        <EmptyState icon="person-outline" title="This account is unavailable" body="You can’t see this account right now." action={findPlayers} />
      </Screen>
    );
  }
  const following = followingIds.includes(user.id);
  const requested = !!currentUserId && followRequests.some((r) => r.fromId === currentUserId && r.toId === user.id);
  const muted = mutedIds.includes(user.id);
  const blocked = blockedIds.includes(user.id);
  const coach = coaches.find((c) => c.userId === user.id);
  // What a private account keeps behind the door until they say yes.
  const locked = !!user.isPrivate && !isMe && !following;
  const counts = { Posts: lists.Posts.length, Clips: lists.Clips.length, Activity: lists.Activity.length, Tagged: lists.Tagged.length };
  const profile = user.profile;

  // One word, as on every app: a private account's Follow sends an ask, and the button then says so (QuickFollowArea).
  // Someone who follows you: Follow back, as Search, Find players and the map's card say.
  const followsYou = !!currentUserId && followEdges.some((e) => e.followerId === user.id && e.followingId === currentUserId);
  const followLabel = following ? 'Following' : requested ? 'Requested' : followsYou ? 'Follow back' : 'Follow';
  // Unblock and mute announce themselves, in a toast with Undo.
  const menu: { icon: keyof typeof Ionicons.glyphMap; label: string; danger?: boolean; onPress: () => void }[] = blocked
    ? [{ icon: 'checkmark-circle-outline', label: 'Unblock', onPress: () => actions.toggleBlock(user.id) }]
    : [
        { icon: following ? 'person-remove-outline' : 'person-add-outline', label: following ? 'Unfollow' : requested ? 'Cancel request' : followLabel, onPress: following ? () => confirmUnfollow(user, () => actions.toggleFollow(user.id), true) : () => actions.toggleFollow(user.id) },
        // The place people look for it (Dec 31): it was only on an empty Posts tab, so anyone with a post could not be asked from here.
        ...(mayAsk ? [{ icon: 'tennisball-outline' as const, label: 'Ask to hit…', onPress: () => afterMenu(() => askToHit([user.id])) }] : []),
        // Instagram's two: their profile into any of your chats, or them into one of your groups. Each opens its sheet once this menu has gone.
        { icon: 'paper-plane-outline', label: 'Send profile…', onPress: () => afterMenu(() => router.push({ pathname: '/share', params: { kind: 'profile', id: user.id } })) },
        { icon: 'people-outline', label: 'Add to group…', onPress: () => afterMenu(() => router.push({ pathname: '/pick-group', params: { user: user.id } })) },
        { icon: muted ? 'volume-high-outline' : 'volume-mute-outline', label: muted ? 'Unmute' : 'Mute', onPress: () => actions.toggleMute(user.id) },
        // Asked first, the same question as everywhere else; then thanks, with Block offered too.
        { icon: 'flag-outline', label: 'Report', danger: true, onPress: () => confirmReport('profile', () => afterReport(actions.reportUser(user.id, `profile:${user.id}`), user, actions), true) },
        { icon: 'ban-outline', label: 'Block', danger: true, onPress: () => confirmBlock(user, () => { if (!actions.isBlocked(user.id)) actions.toggleBlock(user.id); showToast({ title: `Blocked ${shownName(user)}`, icon: 'ban-outline' }); }, true) },
      ];

  return (
    <Screen
      onRefresh={isDesktopBrowser() ? undefined : pull}
      title={`@${user.handle}`}
      compactTitle
      scrollEdge={PROFILE_POLISH}
      onBack={() => goBack()}
      right={
        isMe ? undefined : (
          <Tappable accessibilityLabel="More options" onPress={() => setMenuOpen(true)} hitSlop={10} style={styles.more}>
            <Ionicons name="ellipsis-horizontal" size={24} color={colors.text} />
          </Tappable>
        )
      }
    >
      <View style={[styles.identity, LESS_AI_ROUND2 && styles.identityLeft]}>
        {LESS_AI_ROUND2 ? (
          // Left-aligned like your own Profile (Oct 25, "D all for less ai", item 12): the picture at the left, the name
          // and level beside it, the bio and counts under, rather than everything centred like a landing page.
          <View style={styles.identityRow}>
            {/* It grows into a big round copy of itself when held, until tapped away (Dec 17 and 30, HoldToZoomAvatar); a tap on the small one does nothing, as before. */}
            <HoldToZoomAvatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={80} ring={user.isCoach} fill={isMe ? selfTint(user.avatarSeed) : quietTintFor(user.avatarSeed)} />
            <View style={styles.identityWords}>
              <View style={styles.nameLine}>
                <Text style={[styles.name, styles.nameLeft, PROFILE_POLISH && styles.namePolished]}>{user.name}</Text>
                <OfficialCheck userId={user.id} size={18} />
                <StreakFlame days={shownStreak(user, currentUserId)} size="large" />
              </View>
              <View style={styles.levelRow}>
                {user.isPrivate ? <Ionicons name="lock-closed" size={14} color={colors.textMuted} /> : null}
                <LevelPill profile={profile} userId={user.id} plain={quiet} neutral={between === 'mid2' || between === 'mid3'} small={between === 'mid1' || between === 'mid3'} />
              </View>
            </View>
          </View>
        ) : <>
        <HoldToZoomAvatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={92} ring={user.isCoach} fill={isMe ? selfTint(user.avatarSeed) : quietTintFor(user.avatarSeed)} style={{ alignSelf: 'center' }} />
        <View style={styles.nameRow}>
          {/* The name and, close after it, their streak's flame (3 days or more). */}
          <View style={styles.nameLine}>
            <Text style={styles.name}>{user.name}</Text>
            <OfficialCheck userId={user.id} size={17} />
            <StreakFlame days={shownStreak(user, currentUserId)} size="large" />
          </View>
          {user.isPrivate ? <Ionicons name="lock-closed" size={14} color={colors.textMuted} /> : null}
          <LevelPill profile={profile} userId={user.id} />
        </View>
        </>}
        {/* One or the other: under the left look, the centred one's 320 cap stayed on in a browser (its "no cap" is dropped there). */}
        {!!user.bio && <Text style={LESS_AI_ROUND2 ? styles.bioLeft : styles.bio}>{user.bio}</Text>}
        {!!user.location && <Text style={styles.meta}>{user.location}</Text>}
        {/* Follow and the follower count beside it, drawn together on the tap with taps answering sooner (QuickFollowArea). */}
        <QuickFollowArea userId={user.id} stored={following ? 'following' : requested ? 'requested' : 'none'} onPress={following ? () => confirmUnfollow(user, () => { actions.toggleFollow(user.id); setMoreFor(null); }) : () => { actions.toggleFollow(user.id); if (profileMore && !user.isPrivate && !requested) setMoreFor(user.id); }}>{(quick) => <>
        <View style={styles.followRow}>
          {([['followers', user.followers + quick.delta, user.followers + quick.delta === 1 ? 'follower' : 'followers'], ['following', user.following, 'following']] as const).map(([which, n, label], i) => (
            <React.Fragment key={which}>
              {i > 0 && <Text style={styles.followDot}>·</Text>}
              <Press accessibilityRole="link" accessibilityLabel={`${n} ${label}`} disabled={locked} hitSlop={PROFILE_POLISH ? FOLLOW_SLOP : undefined} onPress={() => router.push({ pathname: '/follows', params: { userId: user.id, tab: which } })} style={styles.follow}>
                <Text style={[styles.followCount, PROFILE_POLISH && styles.followCountPolished]}>{compactNumber(Number(n))}</Text><Text style={styles.meta}> {label}</Text>
              </Press>
            </React.Fragment>
          ))}
          {muted ? <Text style={styles.meta}>· Muted</Text> : null}
        </View>
        {/* gap: the identity block's own gap (10), carried inside the line's fold. */}
        {/* Your streak with them as one line (item 12), in place of the card under Head to head. */}
        {(LESS_AI || LESS_AI_ROUND2) && !isMe && !blocked ? <PartnerStreakLine userId={user.id} gap={LESS_AI_ROUND2 ? 12 : 10} left={LESS_AI_ROUND2} /> : null}
        {blocked ? (
          <>
            <View style={styles.blockedBox}>
              <Ionicons name="ban-outline" size={18} color={colors.danger} />
              <Text style={styles.blockedText}>You blocked {user.name.split(' ')[0]}. They can’t see your posts or message you.</Text>
            </View>
            {/* The way back, where Follow was, as well as in the … menu. */}
            <Button label="Unblock" variant="secondary" onPress={() => actions.toggleBlock(user.id)} full size="sm" style={tallButton} />
          </>
        ) : !isMe ? (
          <View style={styles.buttons}>
            <View style={{ flex: 1 }}>
              {/* Dec 22 polish: as tall as your own profile's Edit profile and Share (tallButton there), so the two pages share one row. */}
              <Button label={quick.shown === 'following' ? 'Following' : quick.shown === 'requested' ? 'Requested' : followsYou ? 'Follow back' : 'Follow'} variant={quick.shown !== 'none' ? 'secondary' : 'primary'} onPress={quick.press} full size="sm" style={tallButton} />
            </View>
            <View style={{ flex: 1 }}>
              {/* Locked, it asks the server again first (they may have followed you
                  since the app opened), then says why in a note that stays to be read.
                  Already open to you, with taps answering sooner (pressV2's TAP_FAST, admins first): the chat
                  opens in the tap, with no spinner drawn first, which redrew this whole page before the chat
                  could start to slide in (Nov 2, owner: "Clicking should respond much faster"). */}
              <Button label="Message" variant="secondary" onPress={async () => { if (opening.current) return; if (tapFast && actions.canMessage(user.id)) { toChat(actions.openConversationWith(user.id)); return; } opening.current = true; setOpeningChat(true); try { const lock = await actions.messageLock(user.id); /* Gone on to another page meanwhile: no chat opens over it. */ if (!inFront()) return; if (lock) { showToast({ title: lock, icon: 'lock-closed-outline', long: true }); return; } toChat(actions.openConversationWith(user.id)); } finally { opening.current = false; setOpeningChat(false); } }} loading={openingChat} full size="sm" style={tallButton} />
            </View>
          </View>
        ) : (
          <View style={styles.buttons}><View style={{ flex: 1 }}><Button label="Edit profile" variant="secondary" onPress={() => router.push('/edit-profile')} full size="sm" style={tallButton} /></View></View>
        )}
        </>}</QuickFollowArea>
        {/* Dec 22 polish: the row's height and the secondary pill, so Follow stays the one green action on the page (DESIGN: a
            single green pill is the loudest thing) instead of a second, taller green slab under it. */}
        {coach && !blocked && !locked ? (
          <Button label="See coaching services" variant="secondary" onPress={() => router.push(`/coach/${coach.id}`)} full size="sm" style={tallButton} />
        ) : null}
      </View>

      {/* Followed with the Follow above, in this visit: a few more players open under it (people they follow, their town,
          your level), never on a private account (its own suggestions are further down) or one that blocked you, gone
          with the x or an unfollow. */}
      {moreFor === user.id && !moreClosed && !(emptyPosts && tab === 'Posts') && !blocked && !blockedMeIds.includes(user.id) && !user.isPrivate ? (
        <SuggestedPlayers grow least={3} friendsOf={[user.id]} near={user.location} exclude={[user.id, ...mutedIds]} onClose={() => setMoreClosed(true)} />
      ) : null}

      {/* Your record against them, from scored matches you are both confirmed on (migration 91); nothing with none, or with a block. */}
      {!isMe && !blocked ? <HeadToHeadCard userId={user.id} name={user.name} /> : null}
      {/* The photo of you two in doubles, when there is one: either of you can take it off here, a private account's page too. */}
      {!isMe && !blocked ? <PairPhotoRow partner={user} /> : null}
      {/* Your weekly streak with them (sweep R12, migration 180): only the two of you see it, and only while the teen rules let you see each other. */}
      {/* Under the hand-made look the streak is PartnerStreakLine, above, and this card never shows: not built at all then. */}
      {!isMe && !blocked && !(LESS_AI || LESS_AI_ROUND2) ? <PartnerStreakCard userId={user.id} name={user.name} /> : null}

      {blocked ? null : locked ? (
        <>
          <EmptyState icon="lock-closed-outline" title="This account is private" body={requested ? `Requested. You’ll see their posts once ${user.name.split(' ')[0]} accepts.` : 'Follow to see their posts.'} />
          {/* An admin reaches a reported photo here, follower or not. */}
          {currentUser?.isAdmin ? <PlayerPhotosRow userId={user.id} name={user.name.split(' ')[0]} /> : null}
          {/* Players you might know, so a private account's page is never just a lock. */}
          <SuggestedPlayers near={user.location} exclude={[user.id]} />
        </>
      ) : (
        <>
          {/* Their tennis, as the player card's banner: the whole of it opens their Tennis profile. */}
          <PlayerCard user={user} variant="banner" quiet={quiet} between={between} wash={tennisWash} edge={tennisEdge} onPress={() => router.push(isMe ? { pathname: '/profile-details' } : { pathname: '/profile-details', params: { userId: user.id } })} />

          {/* Their photo bank (migration 312), unless they have switched it off. */}
          {!isMe ? <PlayerPhotosRow userId={user.id} name={user.name.split(' ')[0]} /> : null}

          {PROFILE_TABS_LOOK !== 'now' ? (
            <ProfileTabRow look={PROFILE_TABS_LOOK} waiting={loads.state !== 'done'} tabs={TABS.map((t) => ({ key: t, label: t, count: counts[t] }))} selected={tab} onPress={(k) => setTab(k as (typeof TABS)[number])} tabWidth={tabWidth} onTabWidth={setTabWidth} underlineStyle={underline.style} />
          ) : (
          <View style={styles.tabs} onLayout={(e) => setTabWidth(e.nativeEvent.layout.width / TABS.length)}>
            {TABS.map((t) => (
              <Press key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} accessibilityLabel={`${t}, ${counts[t]}`} onPress={() => setTab(t)} style={styles.tab}>
                <Text {...oneLine(TextScale.TITLE)} style={{ color: tab === t ? colors.brand : colors.textMuted, ...font(tab === t ? '700' : '400') }}>{t}<Text style={[styles.tabCount, tab === t && { color: colors.brand }]}>  {compactNumber(counts[t])}</Text></Text>
              </Press>
            ))}
            {tabWidth > 0 ? <Reanimated.View pointerEvents="none" style={[styles.tabLine, { width: tabWidth }, underline.style]} /> : null}
          </View>
          )}
          {/* Posts, Clips, Activity and Tagged side by side: a swipe slides between them,
              the way your own profile does, instead of landing on a tile as a tap. */}
          <SectionPager index={TABS.indexOf(tab)} panes={panes} progress={underline.progress} depth={1} delegateRight edgeBack slideOnTap bleed={spacing.lg} onIndex={(i) => setTab(TABS[i])} />
        </>
      )}

      {menuBuilt || !quick ? <RisingSheet visible={menuOpen} onClose={() => setMenuOpen(false)} closeLabel="Close menu" pullWhole sheetStyle={[styles.sheet, { paddingBottom: menuBottom }]}>
          <SheetGrabber style={styles.grabber} />
          <Text style={styles.sheetTitle}>{user.name}</Text>
          {menu.map((item, index) => (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              onPress={() => { setMenuOpen(false); item.onPress(); }}
              style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: colors.surfaceAlt }]}
            >
              <Ionicons name={item.icon} size={21} color={item.danger ? colors.danger : colors.text} />
              {/* The words own the hairline, so it starts at the label, past the icon, as the phone's own lists do. */}
              <View style={[styles.menuWords, index > 0 && styles.menuBorder]}>
                <Text style={[styles.menuLabel, item.danger && { color: colors.danger }]}>{item.label}</Text>
              </View>
            </Pressable>
          ))}
      </RisingSheet> : null}
    </Screen>
  );
}

/**
 * Follow on a player's page and the follower count beside it, in a part of their own: with taps answering
 * sooner (useQuickFollow, admins first) the button says Following or Requested on the tap itself and the count
 * moves with it (useQuickFollow's delta, as a like's count moves with its heart), and only this part is drawn for
 * that, not the page; the app catches up behind it. Otherwise exactly as before, the count straight from the app
 * (Nov 2, owner: "There's also a delay on clicking buttons for them to respond. Clicking should respond much faster").
 */
function QuickFollowArea({ userId, stored, onPress, children }: { userId: string; stored: FollowShown; onPress: () => void; children: (quick: ReturnType<typeof useQuickFollow>) => React.ReactNode }) {
  const quick = useQuickFollow(stored, userId, onPress);
  return <>{children(quick)}</>;
}

const styleDefinitions = StyleSheet.create({
  more: { padding: 4 },
  identity: { gap: 10, paddingTop: 10, paddingBottom: 20, paddingHorizontal: 12, alignItems: 'center' },
  // Left-aligned, as your own Profile sets it (LESS_AI_ROUND2): its gaps, its row of picture and words.
  identityLeft: { gap: 12, paddingTop: 16, paddingHorizontal: 0, alignItems: 'stretch' },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  identityWords: { flex: 1, gap: 6, minWidth: 0 },
  levelRow: { flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' },
  nameLeft: { fontSize: 22 },
  bioLeft: { ...typography.body, lineHeight: 22, color: colors.text, textAlign: 'left', maxWidth: undefined },
  nameRow: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', marginTop: 4 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 },
  // A long one-word name breaks inside the word on the website (as a chat bubble does) instead of running off the edge; a phone already does.
  name: { ...typography.title, fontSize: 20, color: colors.text, flexShrink: 1, ...(Platform.OS === 'web' ? ({ wordBreak: 'break-word', overflowWrap: 'anywhere' } as object) : null) },
  bio: { fontSize: 14, lineHeight: 21, color: colors.textMuted, textAlign: 'center', maxWidth: 320 },
  meta: { ...typography.small, color: colors.textMuted, lineHeight: 19 },
  followRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  follow: { flexDirection: 'row', alignItems: 'baseline' },
  followCount: { ...typography.bodyStrong, color: colors.text, fontVariant: ['tabular-nums'] },
  followDot: { color: colors.textFaint, fontSize: 14 },
  buttons: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', marginTop: 6 },
  blockedBox: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'stretch', marginTop: 6,
    padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.bgElevated,
  },
  blockedText: { ...typography.small, color: colors.textMuted, flex: 1, lineHeight: 19 },
  tabs: { flexDirection: 'row', marginTop: 16, borderBottomWidth: 2, borderBottomColor: colors.border },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 18 },
  // Drawn over the row's grey rule, exactly where the selected tab's own green edge used to sit.
  // 3 pt, as on your own profile (Oct 24: the 2 pt line was too thin to see).
  tabLine: { position: 'absolute', left: 0, bottom: -2, height: 3, backgroundColor: colors.brand, borderRadius: 1.5 },
  tabCount: { fontSize: 12, ...font('600'), color: colors.textFaint },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: 0, minHeight: 120, paddingBottom: spacing.xl },
  // Nothing in this section: no room kept for tiles, so "No posts yet" sits right under the tabs (as on your own profile), not under the bottom bar.
  gridEmpty: { minHeight: 0, paddingBottom: 0 },
  tile: { borderWidth: 1, borderColor: colors.bg, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  tileBlank: { padding: 10, justifyContent: 'center' },
  tileText: { fontSize: 11, lineHeight: 15, color: colors.textMuted },
  tilePlay: { position: 'absolute', top: 6, right: 6, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 3 },
  tilePlayFlat: { textShadowColor: 'transparent', textShadowRadius: 0 },
  // Polished (profilePolish), as on your own profile: the play mark's middle on the pin's, an even gap between tiles
  // and none at the page's edges, the same gap under the section row.
  tilePlayCentred: { top: TILE_MARK_CENTRED, right: TILE_MARK_CENTRED },
  gridPolished: { columnGap: GRID_GAP, rowGap: GRID_GAP, paddingTop: GRID_GAP },
  tilePolished: { borderWidth: 0 },
  // Polished: the name and the counts at your own profile's weights (title 500 and body-strong 600; they were 700).
  namePolished: { ...typography.title },
  followCountPolished: { ...typography.bodyStrong },
  tileViews: { position: 'absolute', left: 6, bottom: 5, flexDirection: 'row', alignItems: 'center', gap: 3 },
  tileViewsText: { fontSize: 12, ...font('600'), color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 3 },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingBottom: spacing.xxl,
    paddingTop: spacing.sm,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  grabber: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing.md },
  sheetTitle: { ...typography.caption, color: colors.textFaint, textAlign: 'center', paddingBottom: spacing.sm },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingLeft: spacing.xl },
  // The row's padding is the words', so their hairline runs from the label to the sheet's edge; at least the icon's
  // height (21) inside it, so a row stands exactly as tall as it did.
  menuWords: { flex: 1, minWidth: 0, minHeight: 21 + spacing.lg * 2, justifyContent: 'center', paddingVertical: spacing.lg, paddingRight: spacing.xl },
  menuBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  menuLabel: { ...typography.body, color: colors.text },
});

// A link shared outside the app opens here for anyone; signed out, it shows the public look (see SharedPage).
// (In a browser, the second tap of a double tap on a face no longer lands on this page as it opens: every page just
// opened takes no taps while it slides in, RouteTransition.web.)
export default publicRoute('profile', UserProfile);
