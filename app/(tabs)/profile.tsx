import { asTabRoute } from '@/features/navigation/tabFocus';
import { useFloatTopOn, useTopFadeOn } from '@/features/topBar/topFade';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { DEFAULT_THEME, themeList, useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { ThemeTile } from '@/components/ThemeTile';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onSkippedSaved, readSkipped, type SetupStep } from '@/features/onboarding/setupProgress';
import { Image, Modal, Platform, Pressable, Share, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { GuestJoinCard } from '@/features/guest/GuestFindPlayers';
import { GuestSignIn } from '@/features/guest/GuestSignIn';
import { PhoneAppRow } from '@/features/phoneApp/PhoneAppCard';
import { ConnectCard } from '@/features/activity/ConnectCard';
import { AskCard } from '@/features/profile/AskCard';
import { RatingProofCard, useRatingAsk } from '@/features/players/RatingProofCard';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, Button, EmptyState, Screen, selfTint } from '@/components/ui';
import { HoldToZoomAvatar } from '@/components/HoldToZoomAvatar';
import { SectionPager } from '@/components/SectionPager';
import { TileCover } from '@/components/TileCover';
import { CarouselMark } from '@/components/CarouselMark';
import { ActivityLoading, ActivityPane } from '@/components/profile/ActivityPane';
import { SessionTile } from '@/components/session/SessionTile';
import { hasSessionStats, sessionOnly } from '@/features/activity/format';
import type { Post } from '@/data/types';
import Reanimated, { Easing, cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import { useTabUnderline } from '@/features/navigation/useTabUnderline';
import { Tappable } from '@/components/Tappable';
import { reportSection, requestSection, subscribeSectionRequest, swipeDestination } from '@/features/navigation/swipeOrder';
import { LevelPill } from '@/components/LevelPill';
import { isOfficial } from '@/features/players/official';
import { markSaid, ratingHidden, ratingMark } from '@/features/players/ratingProof';
import { levelBadge } from '@/lib/badges';
import { StreakFlame } from '@/components/StreakFlame';
import { shownStreak } from '@/features/practice/streakFlame';
import { useApp } from '@/store/AppContext';
import { openGridTile } from '@/features/posts/openTile';
import { isClipPost, taggedPosts } from '@/features/posts/personPosts';
import { usePostsOf, useSavedPosts } from '@/features/posts/useLoads';
import { InboxButton, NotificationButton, UnreadBadge } from '@/components/InboxButton';
import { ROUND, ROUND_GAP, TopRoundIcon } from '@/features/topBar/TopBar';
import { useTopBarSlim } from '@/features/topBar/topBarLook';
import { unseenCount } from '@/features/activity/found';
import { CardGround, PROFILE_ROOM_ABOVE, PROFILE_ROOM_BELOW, PlayerCard, cleanEdgeLook, cleanGreenLook } from '@/components/tennis/PlayerCard';
import { CardWash, boxLook, cardLook, quietBox } from '@/components/session/SessionCard';
import { compactNumber } from '@/lib/format';
import { TileViews } from '@/components/TileViews';
import { TilePin } from '@/components/TilePin';
import { TileRemoved } from '@/features/moderation/RemovedNote';
import { buttonShape, colors, spacing, typography, font, withAlpha } from '@/theme';
import { useTourOpen, useTourTarget } from '@/features/tour/tourStore';
import { wrappedYear } from '@/features/wrapped/yearInTennis';
import { TipBubble } from '@/components/TipBubble';
import { forNewPlayer, useTip, useTipWaiting } from '@/features/tips/tips';
import { useWelcomeNote } from '@/features/welcome/welcomeNote';
import { useFirstMoveDone } from '@/features/onboarding/firstMoveDone';
import { useFirstWeek } from '@/features/onboarding/FirstWeek';
import { notKnownAdult } from '@/features/players/age';
import { useShownAt } from '@/features/navigation/shownAt';
import { useResponsive } from '@/lib/useResponsive';
import { useStudioLine } from '@/features/coaching/useStudio';
import { useModalOpenWhile, useStandsAside } from '@/lib/modalOpen';
import { useReducedMotion } from '@/lib/useReducedMotion';
import * as haptics from '@/lib/haptics';
import { useInstantsOn, withoutInstantRows } from '@/features/stories/instantsSwitch';
import { TextScale, oneLine } from '@/theme/textScale';
import { SwipeArea } from '@/features/navigation/swipePress';
import { LESS_AI, LESS_AI_ROUND2, corner } from '@/theme/look';
import { PROFILE_TABS_LOOK, ProfileTabRow } from '@/features/profile/ProfileTabRow';
import { OfficialCheck } from '@/components/OfficialCheck';
import { PROFILE_QUIET_FOR, useProfileLook } from '@/features/profile/profileQuiet';
import { TENNIS_PROFILE_FOR, tennisCardEdge, tennisLookFor, useOldTennisCard, useTennisProfileWash } from '@/features/players/makeover/tennisProfileLook';
import { FOLLOW_SLOP, GRID_GAP, PROFILE_POLISH, TILE_MARK_CENTRED, TILE_VIEWS_INSET, gridTile, gridTileStyle } from '@/features/profile/profilePolish';
import { spokenKind } from '@/features/posts/postWord';
import { PAGE_TOP, SECTION_ROW, useSectionFloor } from '@/features/profile/sectionFloor';
import { Press } from '@/components/Press';
import { PRESS_DIM } from '@/theme/press';
import { CleanGreen, OldCardFill, WashBand } from '@/components/tennis/makeover/SoftWash';
import { useMerch } from '@/features/merch/merch';
import { tileCropLayer } from '@/lib/crop';

/** Edit profile and Share stand a touch taller than other compact rows (owner, Oct 24). */
const tallButton = { minHeight: buttonShape.profileHeight };
/** The small Log and streak pills beside your level: about 44 points tall to a thumb (sweep Dec 15), as wide as they are. */
const PILL_SLOP = { top: 12, bottom: 12, left: 6, right: 6 };

/** The messages tip's pointer from the right edge of the page's content (the header's own right edge): the menu button (38), the gap (14), then half the paper plane (35), less half the pointer (12). */
const INBOX_POINTER = 38 + 14 + 17 - 6;
/** The same under the slim top (topBarLook 'slim'): the round menu button, the gap, half the round chats button, less half the pointer. */
const INBOX_POINTER_SLIM = ROUND + ROUND_GAP + ROUND / 2 - 6;

/**
 * A row of the Coach studio / Saved list. Today: the icon and the rest side by side, the row's own top hairline. Polished
 * (profilePolish), Settings' grouped row: the icon in its own column and the hairline only over the words, so it starts
 * past the icons as the phone's own lists do.
 */
function linkParts(styles: { linkLead: ViewStyle; linkBody: ViewStyle; linkLine: ViewStyle }, line: boolean, icon: React.ReactNode, rest: React.ReactNode) {
  if (!PROFILE_POLISH) return <>{icon}{rest}</>;
  return <><View style={styles.linkLead}>{icon}</View><View style={[styles.linkBody, line && styles.linkLine]}>{rest}</View></>;
}

/** Whether a post of yours belongs in a section of the grid: Posts has every one but a session with no photo or clip (sessionOnly: those are Activity's alone), Clips the clips, Activity those carrying a hit's or a match's numbers. */
function inSection(p: Post, section: string): boolean {
  return section === 'Clips' ? isClipPost(p) : section === 'Activity' ? !!p.session && hasSessionStats(p.session) : !sessionOnly(p);
}

/**
 * How many you saved: as many as Saved lists, and no number until they are all here (`whole`). The app opens knowing your
 * saves only among the newest posts and threads, and that was the number (5 for 120, until Saved had been opened; sweep
 * Dec 29). A part of its own: it goes by everybody's posts, and the page around it is drawn again only for yours.
 */
function SavedNumber({ whole, style }: { whole: boolean; style: TextStyle }) {
  const { posts, questions, saved } = useApp();
  const count = useMemo(() => {
    if (!whole) return 0;
    const kept = new Set([...saved.postIds, ...saved.questionIds]);
    return posts.filter((p) => kept.has(p.id) && !p.removed).length + questions.filter((q) => kept.has(q.id) && !q.removed).length;
  }, [whole, saved, posts, questions]);
  return count ? <Text maxFontSizeMultiplier={TextScale.CARD} style={style}>{count}</Text> : null;
}

function Profile({ previewSection }: { previewSection?: string } = {}) {
  const styles = useThemedStyles(styleDefinitions);
 const { currentUser: user, yourPosts: posts, questions, answers, notifications, detectedActivities, currentUserId, savedAccounts, coaches, actions, feedGroups, feedGroupInvites, blockedIds, mutedIds, isGuest } = useApp();
 // A coach's studio, first of your links: what is waiting there, or how far setup has got.
 const myCoach = coaches.find((c) => c.userId === currentUserId);
 const studio = useStudioLine(myCoach);
 // Nothing posted, asked or answered yet, and no move made on the page after setup (a link shared,
 // players followed: firstMoveDone): the profile offers the first move.
 const movedAfterSetup = useFirstMoveDone(currentUserId);
 // "Your first week" (R7, Oct 20 sweep): follow 3, Open to hit, a first session, a first post. While it
 // is up, "Make your first move" waits: the list's first row opens that same page.
 const firstWeek = useFirstWeek();
 const rating = useRatingAsk();
 const hasMoved = !currentUserId || movedAfterSetup || posts.some((p) => p.authorId === currentUserId && !p.autoLogged) || questions.some((q) => q.authorId === currentUserId) || answers.some((a) => a.authorId === currentUserId);
 // Your own posts, however far back they go: the grid and the counts are
 // yours entirely, not just whichever of them the feed happens to hold.
 const loads = usePostsOf(user?.id);
 // And everything you saved, for the number on its row (SavedNumber).
 const savedLoads = useSavedPosts();
 const { refresh } = actions;
 const { again } = loads;
 const { again: savedAgain } = savedLoads;
 const pull = useCallback(() => { again(); savedAgain(); return refresh(); }, [again, savedAgain, refresh]);
 const { width: windowWidth, scale: pixelScale } = useWindowDimensions();
 // The first time a new player opens Profile on a phone, a tip at the paper plane (Oct 5: it was
 // the tutorial's last tip). Only on this tab, never a picture of it sliding in, never under the tutorial.
 // Whether this tab is on show is asked by the tip itself (InboxTip), not here (see useShownAt).
 const tourOpen = useTourOpen();
 const { isPhone } = useResponsive();
 // The slim top (topBarLook 'slim', on a phone): the bell, the chats and the menu as round glass buttons.
 const topBarSlim = useTopBarSlim();
 const topFade = useTopFadeOn();
 // The quieter Profile (features/profile/profileQuiet): plain words on the page, no tinted tags or boxes; or one of
 // the three looks in between (mid1 Light tint, mid2 Soft card, mid3 Plain with colour).
 const profileLook = useProfileLook();
 const quiet = profileLook === 'on';
 const between = profileLook === 'mid1' || profileLook === 'mid2' || profileLook === 'mid3' ? profileLook : undefined;
 // mid2 / mid3: the level in a grey tag and the streak as words after its flame; mid1 and mid3: the tags a size smaller.
 const greyTags = between === 'mid2' || between === 'mid3';
 const smallTags = between === 'mid1' || between === 'mid3';
 // mid3 sets Coach studio / Saved as quieter's rows on hairlines; mid1 and mid2 keep the box, with no lift.
 const plainRows = quiet || between === 'mid3';
 // The Tennis profile's look 'B' (makeover/tennisProfileLook, owner Dec 16): the plain section on a soft wash, edge to edge.
 const softWash = useTennisProfileWash() && (quiet || between === 'mid3');
 // The old card's colours (OLD_TENNIS_CARD, owner Dec 18): Clean's green, light or dark, or the court's own old card,
 // in place of the soft wash, edge to edge behind the plain section, or as the card itself on today's card; the Light
 // tint and Soft card looks keep theirs.
 const oldTennis = useOldTennisCard();
 const tennisWash = oldTennis && between !== 'mid1' && between !== 'mid2' ? oldTennis : softWash;
 // Edge to edge for everyone (TENNIS_CARD_EDGE, owner Dec 18): the card's own colours from one edge of the screen to the
 // other, no frame; the Light tint and Soft card looks keep their cards.
 const tennisEdge = tennisCardEdge && between !== 'mid1' && between !== 'mid2';
 // The floating top (topFade '7', on a phone): the same three in round glass, where the slim top has them.
 const floatTop = useFloatTopOn();
 const slimTop = (topBarSlim && isPhone) || floatTop;
 const inboxTipEligible = isPhone && !tourOpen && previewSection === undefined && forNewPlayer(user?.joinedAt);
 // The section lives here, not in the address (see discuss.tsx for why).
 const [localTab, setLocalTab] = useState<'Posts' | 'Clips' | 'Activity' | 'Tagged'>('Posts');
 const section = previewSection ?? localTab;
 const tab = section === 'Clips' || section === 'Activity' || section === 'Tagged' ? section : 'Posts';
 // A tapped tab slides its posts in, as on anyone else's profile; a section asked for from another page is just there.
 const tabTapped = useRef(false);
 const tapTab = (next: string) => { tabTapped.current = next !== tab; setTab(next); };
 const setTab = (next: string) => setLocalTab(next === 'Clips' || next === 'Activity' || next === 'Tagged' ? next : 'Posts');
 useEffect(() => subscribeSectionRequest('/profile', (next) => setLocalTab(next === 'Clips' || next === 'Activity' || next === 'Tagged' ? next : 'Posts')), []);
 if (previewSection === undefined) reportSection('/profile', tab);
 // Steps skipped during setup; the card below offers to finish them.
 const [skipped, setSkipped] = useState<SetupStep[]>([]);
 useEffect(() => {
  if (!user?.id) return undefined;
  const id = user.id;
  // On iPhone and iPad a skipped Permissions step is not offered again (Apple 5.1.1(iv), Nov 12): that old page has Skip
  // beside rows that bring Apple's questions. Camera, photos and location are each asked when first used.
  const read = () => { void readSkipped(id).then((s) => setSkipped(Platform.OS === 'ios' ? s.filter((k) => k !== 'permissions') : s)); };
  read();
  // Finishing setup from the card comes back to this same page: the card follows.
  return onSkippedSaved(read);
 }, [user?.id]);
 const SETUP_STEP_INDEX: Record<SetupStep, number> = { permissions: 2, body: 3, calendar: 4 };
 // The underline under All / Clips / Activity / Tagged travels with the finger during a
 // swipe and glides on a tap, instead of jumping once the page changes. 3 pt, on the line and over
 // the grid (Oct 24, owner: "The bar under needs to be more seeable right now it's super thin": the
 // grid below was covering half of it).
 const TABS = ['Posts', 'Activity', 'Clips', 'Tagged'] as const; // Activity second (Oct 25, owner: yes to All · Activity · Clips · Tagged).
 // 'Posts' holds every post but a session with no photo or clip, so it is Posts, as on anyone else's profile
 // (Nov 1, owner: "on my profile it says all on others it says posts"). Activity (Oct 24, owner): the posts
 // that carry a hit's or a match's numbers, the way Strava's profile shows activities.
 const LABEL: Record<(typeof TABS)[number], string> = { Posts: 'Posts', Clips: 'Clips', Activity: 'Activity', Tagged: 'Tagged' };
 const tabIndex = TABS.indexOf(tab);
 const [tabWidth, setTabWidth] = useState(0);
 const underline = useTabUnderline(tabIndex, TABS.length, tabWidth);
 // A post shared to a group lives in that group's feed only (migration 67).
 const own = posts.filter(p => p.authorId === user?.id && !p.archived && !p.groupId);
 const tagged = user ? taggedPosts(posts, user.id, blockedIds, mutedIds) : [];
 // How many of each, shown beside the section names.
 const counts: Record<typeof TABS[number], number> = {
   Posts: own.filter(p => inSection(p, 'Posts')).length,
   Clips: own.filter(isClipPost).length,
   Activity: own.filter(p => inSection(p, 'Activity')).length,
   Tagged: tagged.length,
 };
 // People asking to join the groups you run.
 const groupsAsking = feedGroups.reduce((n, g) => n + (g.members.some((m) => m.id === currentUserId && m.admin) ? g.requests.length : 0), 0);
 // CourtSide's own welcome counts too, until Notifications is first opened (welcomeNote).
 const welcome = useWelcomeNote(user);
 // Never anything from someone you blocked (the Notifications page leaves those out too).
 // Several workouts found at once are one row there, so they count once, as on the tab bar's bell (features/activity/found).
 // Nothing about an Instant while they are hidden, as on the page (features/stories/instantsSwitch).
 const instantsOn = useInstantsOn();
 const unseen = unseenCount(withoutInstantRows(notifications.filter(n => n.userId === currentUserId && !blockedIds.includes(n.actorId)), instantsOn), detectedActivities) + (welcome.unread ? 1 : 0);
 const swipe = (direction: 1 | -1) => {
   const next = swipeDestination('/profile', tab, direction);
   if (!next) return;
   if (next.pathname === '/profile') setTab(next.section);
   else { requestSection(next.pathname, next.section); router.navigate(next.pathname); }
 };
 // Tiles are sized in plain pixels from the screen width — three across the
 // page's content width — rather than by percentage-plus-aspect-ratio, which
 // the phone has been seen to lay out as nothing at all.
 // The grid's own width, once measured: on a computer the profile sits in a
 // column narrower than the window, and tiles must be a third of that.
 const [gridW, setGridW] = useState(0);
 // Polished (profilePolish): flush with the page's edges and an even gap between, in whole pixels.
 const tileW = PROFILE_POLISH ? gridTile(gridW || windowWidth - spacing.lg * 2, pixelScale) : Math.floor((gridW || windowWidth - spacing.lg * 2) / 3);
 const tileH = Math.round((tileW * 4) / 3);
 // Each section at least the screen under its row, so landing on a short one never jumps the page up (sectionFloor).
 // Under the floating top the row stays higher (pinned under the round buttons): room enough for it to stay there.
 const floor = useSectionFloor((floatTop ? PAGE_TOP.floatTab : PAGE_TOP.tab) + SECTION_ROW, true);
 const content = (selected: string) => {
   if (!user) return null;
   // Pinned first, then newest.
   // (Tagged is newest first alone: a post is pinned to its author's own page, and one from June stood first in yours, sweep Dec 29.)
   const items = (selected === 'Tagged' ? tagged : own.filter(p => inSection(p, selected))).sort((a,b) => (selected === 'Tagged' ? 0 : Number(!!b.pinned) - Number(!!a.pinned)) || Date.parse(b.createdAt)-Date.parse(a.createdAt));
   return <View style={{ minHeight: floor, backgroundColor: colors.bg }}>
     {/* Activity (Dec 28, owner): a list, a calendar or photos first, never this grid (components/profile/ActivityPane). */}
     {selected === 'Activity' ? (items.length ? <ActivityPane posts={items} hidden={blockedIds} onOpen={(p) => openGridTile(p, user.id, 'activity', items, user.id)}/> : loads.state === 'loading' ? <ActivityLoading/> : null)
     : <View style={[styles.grid, PROFILE_POLISH && styles.gridPolished]} onLayout={(e) => { const w = Math.floor(e.nativeEvent.layout.width); if (w > 0 && w !== gridW) setGridW(w); }}>{items.map((p, i) => <Press key={p.id} accessibilityRole="link" accessibilityLabel={`Open ${p.pinned && selected !== 'Tagged' ? 'pinned ' : ''}${spokenKind(p)}: ${p.body}`} onPress={() => openGridTile(p, user.id, selected === 'Clips' ? 'clips' : selected === 'Tagged' ? 'tagged' : 'own', items, user.id)} style={[styles.tile, PROFILE_POLISH ? [styles.tilePolished, gridTileStyle(i, tileW, tileH)] : { width: tileW, height: tileH }]}>
       <View style={[StyleSheet.absoluteFill, styles.tileBlank]}><Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={5} style={styles.tileText}>{p.body}</Text></View>
       {p.thumbnailUrl ? <TileCover accessibilityIgnoresInvertColors uri={p.thumbnailUrl} style={tileCropLayer(p)} contentFit="cover" recyclingKey={p.id} transition={120}/> : p.session && hasSessionStats(p.session) && !p.imageUrl && !p.videoUrl ? <SessionTile session={p.session} width={tileW}/> : null}
       {/* Several photos: the stacked mark, where a clip has its play mark. */}
       <CarouselMark post={p} inset={PROFILE_POLISH ? TILE_MARK_CENTRED : undefined}/>
       {/* White on a picture or a session tile; on the pale text tile, the muted ink, so it still shows. */}
       {isClipPost(p) && (() => { const bare = !p.thumbnailUrl && !(p.session && hasSessionStats(p.session) && !p.imageUrl && !p.videoUrl); return <Ionicons name="play" size={14} color={bare ? colors.textMuted : '#FFFFFF'} style={[styles.tilePlay, bare && styles.tilePlayFlat, PROFILE_POLISH && styles.tilePlayCentred]}/>; })()}
       {/* Views, bottom left, the way Reels and TikTok grids show them. */}
       {(p.videoUrl || p.kind === 'clip') && (p.views ?? 0) > 0 ? <TileViews views={p.views ?? 0} inset={PROFILE_POLISH ? TILE_VIEWS_INSET : undefined} /> : null}
       {/* Pinned, top left; the tile's own label says "pinned" to a screen reader. */}
       {p.pinned && selected !== 'Tagged' ? <TilePin /> : null}
       {/* Taken down by an admin (migration 108): still yours to see, dimmed and marked; nobody else sees it. */}
       {p.removed ? <TileRemoved /> : null}
     </Press>)}
     {/* Still on their way: quiet tiles where they will be, never "none". */}
     {!items.length && loads.state === 'loading' ? [0, 1, 2, 3, 4, 5].map((i) => <View key={i} accessible={i === 0} accessibilityLabel={i === 0 ? 'Loading' : undefined} style={[styles.tile, PROFILE_POLISH ? [styles.tilePolished, gridTileStyle(i, tileW, tileH)] : { width: tileW, height: tileH }]}/>) : null}</View>}
     {!items.length && loads.state === 'failed' ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load your posts" body="Check your connection and try again." action={{ label: 'Try again', onPress: loads.retry }}/> : null}
     {/* Never a dead end (Oct 5): your own grid, empty, offers the first clip, unless the
         "Make your first move" card at the top of the page is already asking for it. */}
     {!items.length && loads.state === 'done' && <EmptyState title={selected==='Tagged'?'No tagged posts yet':selected==='Activity'?'No activity yet':`No ${selected.toLowerCase()} yet`} body={selected==='Tagged' ? 'Posts you’re tagged in will appear here.' : selected==='Activity' ? 'Hits and matches you post with their stats show up here.' : 'Your shared moments will appear here.'} action={selected==='Tagged' || !hasMoved ? undefined : selected==='Activity' ? { label: 'Log a session', onPress: () => router.push('/log-session') } : { label: 'Post your first clip', onPress: () => router.push('/compose') }}/>}
   </View>;
 };
 // The four grids are rebuilt only when the posts change, so switching
 // section (which re-renders this page) does not rebuild every tile.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 const grids = useMemo(() => TABS.map((t) => content(t)), [posts, user?.id, styles, tileW, hasMoved, loads.state, blockedIds, mutedIds, floor]);
 // A guest (guest mode, Oct 17): your profile is what an account is for.
 if (!user && isGuest) {
   return <Screen memoryKey="profile" title="Profile" wash slimTop={topBarSlim} fadeTop={topFade} right={<GuestSignIn floating={floatTop} />}><View style={{ paddingTop: spacing.lg }}><GuestJoinCard profile title="Your tennis, in one place" body="Make a free account to post your clips, log your sessions and find people to hit with." /></View></Screen>;
 }
 if (!user) {
   const remembered = savedAccounts.find((a) => a.id === currentUserId);
   return <Screen memoryKey="profile" title="Profile" wash slimTop={topBarSlim} fadeTop={topFade} subtitle={remembered?.handle ? `@${remembered.handle}` : ' '}><ProfileSkeleton name={remembered?.name} avatarUrl={remembered?.avatarUrl} seed={currentUserId ?? 'you'}/></Screen>;
 }
 const profile = user.profile;
 const share = () => router.push(`/share?kind=profile&id=${user.id}`);
 // Your level; while its link is asked for ("Needs link"), the tag itself opens the page for it. Any other
 // time it opens Edit profile, where the level is changed: it is what a new player taps first (Dec 31, findability sweep).
 const levelPill = <LevelPill profile={profile} userId={user.id} plain={quiet} neutral={greyTags} small={smallTags}/>;
 const levelTag = profile.ratingClaim && profile.ratingClaim.status !== 'pending'
   ? <Pressable accessibilityRole="link" accessibilityLabel={`${levelBadge(profile).label}, needs your link. Add your rating link`} hitSlop={PILL_SLOP} onPress={() => router.push('/rating-proof')} style={({ pressed }) => [styles.levelTap, pressed && styles.pillPressed]}>{levelPill}</Pressable>
   : isOfficial(user.id) || ratingHidden(profile) ? levelPill
   : <Pressable accessibilityRole="link" accessibilityLabel={`${levelBadge(profile).label}${ratingMark(profile) ? `, ${markSaid(ratingMark(profile))}` : ''}. Change your rating`} hitSlop={PILL_SLOP} onPress={() => router.push('/edit-profile')} style={({ pressed }) => [styles.levelTap, pressed && styles.pillPressed]}>{levelPill}</Pressable>;
 // One ask at a time: a rating that was turned down first (it is news), then the first week's step, the first move, the
 // rating's link, what setup left (it has no Skip, so it never holds up the others), and last "Connect your watch" (Oct 24; Not now brings it back in two days, Oct 28).
 // The first week's steps can't be skipped, only put behind the others once tried; put away before Dec 31, they stay away. While a note is still being read, nothing.
 const adult = !notKnownAdult(user);
 const skippedWords = [skipped.includes('permissions') && 'camera and photos', skipped.includes('body') && 'fitness and goals', skipped.includes('calendar') && 'your next tournament'].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase());
 const asking = firstWeek.deciding || firstWeek.showing || rating.reading || !!rating.asks || skipped.length > 0 || (!hasMoved && !firstWeek.inWeek);
 const ask = firstWeek.deciding || rating.reading ? null
   : rating.asks === 'declined' ? <RatingProofCard asks="declined" onOpen={rating.open} onClose={rating.close} />
   : firstWeek.showing ? firstWeek.card
   : !hasMoved && !firstWeek.inWeek ? <AskCard id="first-move" title="Make your first move" line={adult ? 'Add your friends, or post your first clip.' : 'Bring your hitting partners, or post your first clip.'} icon="videocam-outline" button="Start" onPress={() => router.push({ pathname: '/first-move', params: { from: 'profile' } })} />
   : rating.asks ? <RatingProofCard asks={rating.asks} onOpen={rating.open} onClose={rating.close} />
   : skipped.length ? <AskCard id="setup" title="Finish setting up" line={`${skippedWords}, about a minute.`} icon="person-circle-outline" button="Finish" onPress={() => router.push({ pathname: '/onboarding', params: { step: String(SETUP_STEP_INDEX[skipped[0]]), from: 'profile' } })} />
   : <ConnectCard />;
 const page = (selected: string, live: boolean) => {
  const index = TABS.indexOf(selected as typeof TABS[number]);
  const body = <>
   {/* At the top of the page, in its flow, its pointer under the paper plane in the header: it lines up with the cards
       and covers nothing (the first-move card included), and the page eases back up once it is closed. */}
   <InboxTip eligible={inboxTipEligible} live={live} style={styles.inboxTip} slim={slimTop} />
   {/* The picture in the middle, the name under it, and who follows whom in
       one quiet line — the post counts moved down to the Posts / Clips / Tagged row. */}
   <View style={styles.identity}>
     {/* Picture on the left, who you are beside it, the bio under — the way the apps people already use set it. */}
     <View style={styles.identityRow}>
       {/* It grows into a big round copy of itself when held, until tapped away (Dec 17 and 30, HoldToZoomAvatar); a tap on the small one does nothing, as before. */}
       <HoldToZoomAvatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={80} fill={selfTint(user.avatarSeed)}/>
       <View style={styles.identityWords}>
         {/* Your streak is said once here, on the pill under your name; everyone else sees the flame after it. */}
         {LESS_AI ? <>
           {/* The hand-made look (Oct 24): no streak or Log pills; the flame and number after the name are the way to Your sessions,
               the same number as the Tennis profile card (signed in, both come from what you logged, as Your sessions does). */}
           <View style={styles.nameLine}><Text style={styles.name}>{user.name}</Text><OfficialCheck userId={user.id} size={18}/>{shownStreak(user, currentUserId) ? <Pressable accessibilityRole="link" accessibilityLabel={`${shownStreak(user, currentUserId)}-day streak. See your sessions`} hitSlop={10} onPress={() => router.push('/your-sessions')} style={({ pressed }) => pressed && styles.pillPressed}><StreakFlame days={shownStreak(user, currentUserId)} size="large" silent/></Pressable> : null}</View>
           {/* Your level stays under your name, on its own. */}
           <View style={styles.nameRow}>{levelTag}</View>
         </> : <>
         <View style={styles.nameLine}><Text style={styles.name}>{user.name}</Text><OfficialCheck userId={user.id} size={18}/></View>
         {/* The streak opens your sessions (only you see them); Log beside it opens the log sheet, two taps from here to a logged session. */}
         {/* Quieter (profileQuiet): the level and the streak as plain words on the page ("NTRP 4.0 · 9-day streak"); Log keeps its pill, the one action here. */}
         {/* The streak and Log keep together: when the two don't fit beside the level (a longer one, "NTRP 5.5 · Checking", or large text) both go under it, never Log on a line of its own (walk Dec 17). */}
         <View style={[styles.nameRow, quiet && styles.nameRowQuiet, between && styles.nameRowBetween]}>{levelTag}<View style={[styles.nameRowPair, quiet && styles.nameRowQuiet, between && styles.nameRowBetween]}>{user.stats.currentStreakDays >= 2 ? <Pressable accessibilityRole="link" accessibilityLabel={`${user.stats.currentStreakDays}-day streak. See your sessions`} hitSlop={PILL_SLOP} onPress={() => router.push('/your-sessions')} style={({ pressed }) => [quiet ? styles.streakQuiet : greyTags ? styles.streakWords : styles.streak, between === 'mid1' && styles.streakSmall, pressed && styles.pillPressed]}>{quiet ? null : <Ionicons name="flame" size={greyTags ? 13 : between === 'mid1' ? 11 : 12} color={colors.clay}/>}<Text maxFontSizeMultiplier={TextScale.CARD} style={quiet ? styles.streakTextQuiet : greyTags ? styles.streakTextWords : between === 'mid1' ? [styles.streakText, styles.streakTextSmall] : styles.streakText}>{quiet ? `·  ${user.stats.currentStreakDays}-day streak` : `${user.stats.currentStreakDays}-day streak`}</Text></Pressable> : null}<Pressable accessibilityRole="button" accessibilityLabel="Log a session" hitSlop={PILL_SLOP} onPress={() => router.push('/log-session')} style={({ pressed }) => [styles.logPill, pressed && styles.pillPressed]}><Ionicons name="add" size={13} color={colors.textMuted}/><Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.logPillText}>Log</Text></Pressable></View></View>
         </>}
       </View>
     </View>
     {!!user.bio && <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.bio}>{user.bio}</Text>}
     <View style={styles.followRow}>
       {([['followers', user.followers, user.followers === 1 ? 'follower' : 'followers'], ['following', user.following, 'following']] as const).map(([tab, n, label], i) => <React.Fragment key={tab}>
         {i > 0 && <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.followDot}>·</Text>}
         <Pressable accessibilityRole="link" accessibilityLabel={`${n} ${label}`} hitSlop={PROFILE_POLISH ? FOLLOW_SLOP : undefined} onPress={() => router.push({ pathname: '/follows', params: { userId: user.id, tab } })} style={({ pressed }) => [styles.follow, pressed && { opacity: PRESS_DIM }]}>
           <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.followCount}>{compactNumber(Number(n))}</Text><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}> {label}</Text>
         </Pressable>
       </React.Fragment>)}
     </View>
     <View style={styles.buttons}><View style={{ flex: 1 }}><Button label="Edit profile" variant="secondary" onPress={() => router.push('/edit-profile')} full size="sm" style={tallButton}/></View><View style={{ flex: 1 }}><Button label="Share profile" variant="secondary" onPress={share} full size="sm" style={tallButton}/></View></View>
   </View>
   {/* What Profile asks of you, under who you are (Dec 31): one thing at a time, never two boxes. */}
   {ask}
   {/* The website only, and only with nothing else asked: "Get CourtSide on your iPhone", until closed or the phone app is opened (R3, Oct 20 sweep). */}
   {asking ? null : <PhoneAppRow />}
   {/* The app itself, one tap from here (Dec 31, owner: "there should be an easy way to share the app itself"). */}
   <Pressable accessibilityRole="link" accessibilityLabel="Share CourtSide. Your code and link" onPress={() => router.push('/share-app')} style={({ pressed }) => [styles.shareApp, pressed && styles.linkPressed]}>
     <Ionicons name="qr-code-outline" size={20} color={colors.text}/>
     <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>Share CourtSide</Text>
     <Ionicons name="chevron-forward" size={16} color={colors.textFaint}/>
   </Pressable>
   {/* Your tennis, as the player card's banner: the whole of it opens the Tennis profile, your tennis hub. */}
   <PlayerCard user={user} variant="banner" quiet={quiet} between={between} wash={tennisWash} edge={tennisEdge} onPress={() => router.push('/profile-details')} />
   {/* One grouped list, the way Settings reads, instead of three boxes. */}
   {plainRows ? <View style={styles.quietLinks}>
     {studio ? <Pressable accessibilityRole="link" accessibilityLabel={`Coach studio. ${studio.line}`} onPress={() => router.push('/coach-studio')} style={({ pressed }) => [styles.quietRow, pressed && styles.quietRowPressed]}><Ionicons name="ribbon-outline" size={20} color={colors.text}/><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>Coach studio</Text>{studio.waiting ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkValue}>{studio.waiting} waiting</Text> : studio.steps ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkValue}>{studio.steps}</Text> : null}<Ionicons name="chevron-forward" size={16} color={colors.textFaint}/></Pressable> : null}
     <Pressable accessibilityRole="link" accessibilityLabel="Saved videos and discussions" onPress={() => router.push('/saved')} style={({ pressed }) => [styles.quietRow, pressed && styles.quietRowPressed]}><Ionicons name="bookmark-outline" size={20} color={colors.text}/><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>Saved</Text><SavedNumber whole={savedLoads.state === 'done'} style={styles.linkValue}/><Ionicons name="chevron-forward" size={16} color={colors.textFaint}/></Pressable>
     <Pressable accessibilityRole="link" accessibilityLabel="Photo bank. Your photos for share pictures and head to heads" onPress={() => router.push('/photo-bank')} style={({ pressed }) => [styles.quietRow, pressed && styles.quietRowPressed]}><Ionicons name="images-outline" size={20} color={colors.text}/><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>Photo bank</Text><Ionicons name="chevron-forward" size={16} color={colors.textFaint}/></Pressable>
   </View> : <View style={[styles.links, PROFILE_POLISH && styles.linksPolished, between && styles.linksBetween, between === 'mid2' && styles.linksSoft]}>
     {studio ? <Pressable accessibilityRole="link" accessibilityLabel={`Coach studio. ${studio.line}`} onPress={() => router.push('/coach-studio')} style={({ pressed }) => [styles.linkRow, PROFILE_POLISH && styles.linkRowPolished, pressed && styles.linkPressed]}>{linkParts(styles, false, <Ionicons name="ribbon-outline" size={20} color={colors.brand}/>, <><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>Coach studio</Text>{studio.waiting ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkValue}>{studio.waiting} waiting</Text> : studio.steps ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkValue}>{studio.steps}</Text> : null}<Ionicons name="chevron-forward" size={16} color={colors.textFaint}/></>)}</Pressable> : null}
     <Pressable accessibilityRole="link" accessibilityLabel="Saved videos and discussions" onPress={() => router.push('/saved')} style={({ pressed }) => [styles.linkRow, PROFILE_POLISH ? styles.linkRowPolished : studio && styles.linkLine, pressed && styles.linkPressed]}>{linkParts(styles, !!studio, <Ionicons name="bookmark-outline" size={20} color={colors.text}/>, <><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>Saved</Text><SavedNumber whole={savedLoads.state === 'done'} style={styles.linkValue}/><Ionicons name="chevron-forward" size={16} color={colors.textFaint}/></>)}</Pressable>
     <Pressable accessibilityRole="link" accessibilityLabel="Photo bank. Your photos for share pictures and head to heads" onPress={() => router.push('/photo-bank')} style={({ pressed }) => [styles.linkRow, PROFILE_POLISH ? styles.linkRowPolished : styles.linkLine, pressed && styles.linkPressed]}>{linkParts(styles, true, <Ionicons name="images-outline" size={20} color={colors.text}/>, <><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>Photo bank</Text><Ionicons name="chevron-forward" size={16} color={colors.textFaint}/></>)}</Pressable>
   </View>}
   {PROFILE_TABS_LOOK !== 'now'
     // The other looks for this row (Oct 25, owner: "This part could look better"), picked in src/features/profile/ProfileTabRow.tsx.
     // Under the floating top it stays just under the round buttons once scrolled up to them (`pin`, Dec 17).
     ? <ProfileTabRow look={PROFILE_TABS_LOOK} waiting={loads.state !== 'done'} tabs={TABS.map(t => ({ key: t, label: LABEL[t], count: counts[t] }))} selected={selected} onPress={tapTab} tabWidth={tabWidth} onTabWidth={setTabWidth} underlineStyle={live ? underline.style : undefined} pin={live} />
     : <View style={styles.tabs} onLayout={e => setTabWidth(e.nativeEvent.layout.width / TABS.length)}>{TABS.map(t => <Pressable key={t} accessibilityRole="tab" accessibilityState={{selected:selected===t}} accessibilityLabel={`${LABEL[t]}, ${counts[t]}`} onPress={() => setTab(t)} style={styles.tab}><Text {...oneLine(TextScale.TITLE)} style={[typography.body, selected===t ? { ...font('600'), color: colors.text } : { color: colors.textMuted }]}>{LABEL[t]}<Text style={[styles.tabCount, selected===t && { color: colors.brand }]}>  {compactNumber(counts[t])}</Text></Text></Pressable>)}
     {tabWidth > 0 && (live
       ? <Reanimated.View pointerEvents="none" style={[styles.tabIndicator, { width: tabWidth }, underline.style]} />
       : <View pointerEvents="none" style={[styles.tabIndicator, { width: tabWidth, left: index * tabWidth }]} />)}
   </View>}
   {live
     // Under the tab line only the grid slides, all four grids riding side by
     // side. A swipe right from Posts is handed up to the tab row (Coaching).
     ? <SectionPager index={index} panes={grids} progress={underline.progress} depth={2} delegateRight slideOnTap tapped={tabTapped} bleed={spacing.lg} onIndex={(i) => setTab(TABS[i])} />
     : content(selected)}
  </>;
  // The top half never slides between sections: above the line, a swipe is
  // the tab row's (Profile to Coaching). Only the grid below the line changes.
  return body;
 };
 return <Screen memoryKey="profile" title="Profile" wash slimTop={topBarSlim} fadeTop={topFade} subtitle={`@${user.handle}`} scrollEdge={PROFILE_POLISH} onRefresh={previewSection === undefined && !isDesktopBrowser() ? pull : undefined} right={slimTop ? <>
   <NotificationButton round />
   <InboxButton variant="round" />
   <ProfileMenu groupsAsking={groupsAsking} groupCount={feedGroups.length} invites={feedGroupInvites.length} round />
 </> : <View style={styles.headerActions}>
   <View style={styles.headerActions}>
     <Tappable accessibilityRole="link" accessibilityLabel={unseen ? `Notifications, ${unseen} new` : 'Notifications'} onPress={() => router.push('/notifications')} hitSlop={10} dim style={styles.headerButton}>
       <Ionicons name={unseen ? 'notifications' : 'notifications-outline'} size={27} color={colors.text}/>
       <UnreadBadge count={unseen} />
     </Tappable>
     <InboxButton size={27} />
   </View>
   <ProfileMenu groupsAsking={groupsAsking} groupCount={feedGroups.length} invites={feedGroupInvites.length} />
 </View>}>
   {page(tab, previewSection === undefined)}
 </Screen>;
}
/**
 * The paper plane's first-visit tip, while Profile is the page on show. It asks that itself, so a
 * page opening anywhere redraws this, not the whole tab (see useShownAt). Drawn only on the live
 * page (`live`), never a picture of it; asked for either way, as when Profile asked.
 */
function InboxTip({ eligible, live, style, slim = false }: { eligible: boolean; live: boolean; style: StyleProp<ViewStyle>; slim?: boolean }) {
 const inboxTip = useTip('messages', useShownAt('/profile') && eligible);
 return live ? <TipBubble tip="messages" shown={inboxTip.shown} onClose={inboxTip.close} pointer="up" pointerRight={slim ? INBOX_POINTER_SLIM : INBOX_POINTER} inline on="page" style={style} /> : null;
}
/**
 * ☰ at the top of your profile: a small menu under it with Groups (and how
 * many are asking to join the ones you run), Theme, Shop (only once the
 * server has pieces for you: features/merch) and Settings. A brand dot
 * on the ☰ while someone is asking, or while Theme is new to you (Oct 24,
 * owner: "just have a dot on the 3 lines … once they change it or go into the
 * tab the noti goes away": opening the Theme page clears it, app/theme.tsx).
 * A see-through Modal holding a card placed under the button, so it opens the
 * same on a phone and in a browser; a tap outside (or Escape, or the phone's
 * Back) closes it.
 *
 * The card grows out of the ☰ (Oct 24, owner: "the animation when you click
 * the 3 lines … has to be better", it was the Modal's own slow fade): a quick
 * spring from the button's corner, settling with the faintest overshoot, and
 * a quicker shrink back into it on close (MenuCard).
 */
function ProfileMenu({ groupsAsking, groupCount, invites, round = false }: { groupsAsking: number; groupCount: number; invites: number;
  /** A round glass button of the slim top (topBarLook 'slim'). */
  round?: boolean }) {
  // Invites to groups waiting for your answer (migration 181) light the same dot.
  const invitesWords = invites ? `${invites} ${invites === 1 ? 'invite' : 'invites'}` : '';
  const { theme } = useTheme();
  const themeLabel = themeList.find((t) => t.name === theme)?.label ?? 'CourtSide';
  // Never opened the Theme page on this phone, and still on the court a new player gets.
  const themeNew = useTipWaiting('theme') && theme === DEFAULT_THEME;
  const styles = useThemedStyles(styleDefinitions);
  const anchor = useRef<View>(null);
  const { width } = useWindowDimensions();
  // Where the card sits while it is wanted open; null once asked to close.
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);
  // The Modal stays up until the card has shrunk away (MenuCard's onGone).
  const [up, setUp] = useState(false);
  const last = useRef<{ top: number; right: number } | null>(null);
  if (at) last.current = at;
  // Where the ☰ is, known before the tap (Oct 24, owner: "might be too slow"), so the card is up in the
  // tap's own frame; measured again as it opens, in case the page moved.
  const spot = useRef<{ top: number; right: number } | null>(null);
  const measure = (then?: (p: { top: number; right: number }) => void) => anchor.current?.measureInWindow((x, y, w, h) => {
    if (!w && !h) return;
    const p = { top: y + h + 6, right: Math.max(8, width - (x + w)) };
    // Kept only from a measure taken on screen: while Profile waits beside the page on show (the tabs
    // side by side), the button reads as off to the side.
    if (x >= 0 && x + w <= width + 1) spot.current = p;
    then?.(p);
  });
  const open = () => {
    haptics.tap();
    if (spot.current) { setAt(spot.current); setUp(true); measure((p) => setAt((was) => (was && (was.top !== p.top || was.right !== p.right) ? p : was))); return; }
    measure((p) => { setAt(p); setUp(true); });
  };
  const close = () => setAt(null);
  const gone = useCallback(() => setUp(false), []);
  // Shop (Dec 17; owner, Dec 18: "Put the shop in the app"): its row only once the server has pieces (features/merch).
  const merch = !!useMerch().items?.length;
  const go = (path: '/groups' | '/theme' | '/shop' | '/settings' | '/help') => { close(); router.push(path); };
  // Android: a message that arrives while the menu is open shows as the phone's own alert, not under it (see modalOpen).
  useModalOpenWhile(up);
  useStandsAside(!!at, close);
  const place = at ?? last.current;
  return <>
    <View ref={anchor} collapsable={false} onLayout={() => measure()}>
      {round ? <TopRoundIcon role="button" icon="menu-outline" label={`Menu: groups, theme, settings and help${groupsAsking ? `. ${groupsAsking} asking to join your groups` : ''}${invitesWords ? `. ${invitesWords} to a group` : ''}${themeNew ? '. New: themes' : ''}`} onPress={open}>
        {groupsAsking || invites || themeNew ? <View style={styles.menuDotRound} /> : null}
      </TopRoundIcon> : <Tappable accessibilityRole="button" accessibilityLabel={`Menu: groups, theme, settings and help${groupsAsking ? `. ${groupsAsking} asking to join your groups` : ''}${invitesWords ? `. ${invitesWords} to a group` : ''}${themeNew ? '. New: themes' : ''}`} onPress={open} hitSlop={10} dim style={styles.headerButton}>
        <Ionicons name="menu-outline" size={30} color={colors.text}/>
        {groupsAsking || invites || themeNew ? <View style={styles.menuDot} /> : null}
      </Tappable>}
    </View>
    <Modal visible={up} transparent animationType="none" statusBarTranslucent onRequestClose={close}><SwipeArea on={false}>
      {/* The backdrop beside the menu, not around it: a button may not hold buttons in a browser. */}
      <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={close} disabled={!at} style={StyleSheet.absoluteFill} />
      {up && place ? <MenuCard open={!!at} onGone={gone} style={[styles.menu, { top: place.top, right: place.right, maxWidth: width - place.right - 8 }]}>
        <Pressable accessibilityRole="menuitem" accessibilityLabel={`Groups${groupsAsking ? `, ${groupsAsking} asking to join` : ''}${invitesWords ? `, ${invitesWords}` : ''}`} onPress={() => go('/groups')} style={({ pressed }) => [styles.menuRow, pressed && styles.linkPressed]}>
          <Ionicons name="people-outline" size={20} color={colors.text}/>
          {/* "Groups" is never squeezed (it broke as "Gro/up/s", and went at large text, beside its tag; walk Dec 17):
              the card grows to hold the word and its tag, and past the screen's room the tag gives way with "…". */}
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.menuTextKept}>Groups</Text>
          {groupsAsking || invites ? <View style={styles.menuTag}><Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.menuTagText}>{[groupsAsking ? `${groupsAsking} asking` : '', invitesWords].filter(Boolean).join(' · ')}</Text></View> : groupCount ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkValue}>{groupCount}</Text> : null}
        </Pressable>
        {/* Theme lives here only (owner, Oct 24: "make sure theme is not in the settings, but only in the 3 lines"), with the court it wears now. */}
        <Pressable accessibilityRole="menuitem" accessibilityLabel={`Theme, ${themeLabel}${themeNew ? ', new' : ''}`} onPress={() => go('/theme')} style={({ pressed }) => [styles.menuRow, styles.linkLine, pressed && styles.linkPressed]}>
          <Ionicons name="color-palette-outline" size={20} color={colors.text}/>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.menuText}>Theme</Text>
          {themeNew ? <View style={styles.rowDot} /> : null}
          <ThemeTile name={theme} />
        </Pressable>
        {merch ? <Pressable accessibilityRole="menuitem" accessibilityLabel="Shop" onPress={() => go('/shop')} style={({ pressed }) => [styles.menuRow, styles.linkLine, pressed && styles.linkPressed]}>
          <Ionicons name="shirt-outline" size={20} color={colors.text}/>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.menuText}>Shop</Text>
        </Pressable> : null}
        <Pressable accessibilityRole="menuitem" accessibilityLabel="Settings" onPress={() => go('/settings')} style={({ pressed }) => [styles.menuRow, styles.linkLine, pressed && styles.linkPressed]}>
          <Ionicons name="settings-outline" size={20} color={colors.text}/>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.menuText}>Settings</Text>
        </Pressable>
        {/* Help (Dec 31): it was the last but two of Settings, four taps and a scroll away from someone who is lost. */}
        <Pressable accessibilityRole="menuitem" accessibilityLabel="Help" onPress={() => go('/help')} style={({ pressed }) => [styles.menuRow, styles.linkLine, pressed && styles.linkPressed]}>
          <Ionicons name="help-circle-outline" size={20} color={colors.text}/>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.menuText}>Help</Text>
        </Pressable>
      </MenuCard> : null}
    </SwipeArea></Modal>
  </>;
}
/** How far the card has grown at its smallest: from the ☰'s corner, never from nothing. */
const MENU_FROM = 0.55;
/**
 * Opening: a quick spring that lands in about a fifth of a second with a small pop past full size
 * (about 2%) and back, the way the phone's own menus open (Oct 24, owner: "has to be more satisfying
 * … might be too slow"; it was a softer spring that took twice as long to settle).
 */
const MENU_SPRING = { damping: 36, stiffness: 520, mass: 0.6 };
/** Closing: quicker than the open, a short shrink and fade, so it is out of the way at once. */
const MENU_CLOSE_MS = 120;
/** How far it shrinks as it closes: a little, not all the way back into the button (it is fading). */
const MENU_TO = 0.88;
/** The card's plain open look, said once it has settled (see MenuCard). */
const MENU_REST = { opacity: 1, transform: [{ scale: 1 }, { translateY: 0 }] };
/**
 * The ☰ menu's card, built fresh for each opening. It grows from its top
 * right corner (under the ☰) with a spring and fades in over the first part of
 * it; told to close, it shrinks back and fades, then says it is gone, and only
 * then is the Modal taken down. With Reduce Motion on, a plain quick fade.
 *
 * Settled open on a phone, its open look is said by a plain style as well (as
 * Pop's and Fold's), so a dropped settled animation value can never leave an
 * open menu invisible on a later re-render; kept through the close (its own
 * values win as they run). A safety timer takes it down even if the close's
 * end is never heard, so an invisible Modal can never sit over the page.
 */
function MenuCard({ open, onGone, style, children }: { open: boolean; onGone: () => void; style: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const still = useReducedMotion();
  const p = useSharedValue(0);
  // 1 while it closes: the close shrinks less and fades straight away (see MENU_TO).
  const closing = useSharedValue(0);
  const [rested, setRested] = useState(false);
  useEffect(() => {
    if (open) {
      closing.value = 0;
      p.value = still ? withTiming(1, { duration: 160 }, (done) => { if (done) runOnJS(setRested)(true); })
        : withSpring(1, MENU_SPRING, (done) => { if (done) runOnJS(setRested)(true); });
      return undefined;
    }
    closing.value = 1;
    p.value = withTiming(0, { duration: still ? 120 : MENU_CLOSE_MS, easing: Easing.in(Easing.quad) }, (done) => { if (done) runOnJS(onGone)(); });
    const t = setTimeout(onGone, MENU_CLOSE_MS + 250);
    return () => clearTimeout(t);
  }, [open, still, p, closing, onGone]);
  const look = useAnimatedStyle(() => {
    const shut = closing.value === 1;
    // Opening, seen within the first quarter of the spring, so the growth reads as the card arriving, not a ghost;
    // closing, it fades as it shrinks.
    const opacity = shut ? Math.max(0, p.value) : Math.min(1, Math.max(0, p.value * 4));
    const from = shut ? MENU_TO : MENU_FROM;
    return {
      opacity,
      transform: [{ scale: still ? 1 : from + (1 - from) * p.value }, { translateY: still || shut ? 0 : -8 * (1 - Math.min(1, p.value)) }],
    };
  });
  const resting = Platform.OS !== 'web' && rested;
  return (
    <Reanimated.View accessibilityRole="menu" pointerEvents={open ? 'auto' : 'none'} style={[style, { transformOrigin: 'top right' } as ViewStyle, look, resting && MENU_REST]}>
      {children}
    </Reanimated.View>
  );
}
/**
 * The profile page before the account has come down: your picture (kept on
 * the phone from last time) and name, and every other part of the page in
 * its place but empty. The real numbers and words then fill in.
 */
function ProfileSkeleton({ name, avatarUrl, seed }: { name?: string; avatarUrl?: string; seed: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const profileLook = useProfileLook();
  const quiet = profileLook === 'on' || profileLook === 'mid3';
  // The Tennis profile's wash (look 'B'), drawn while loading as it will be once loaded. There is no account yet to ask
  // "admin?": while both are admins-only, a quiet look here already means this phone's account is an admin.
  const skeletonWash = quiet && tennisLookFor((TENNIS_PROFILE_FOR as string) === 'everyone' || (PROFILE_QUIET_FOR as string) === 'admins') === 'B';
  // The Light tint and Soft card looks (profileQuiet mid1 / mid2): the blank is drawn as the loaded banner is, a card
  // with a hairline edge and no wash (on the page's own colour for the Soft card), and Saved's box the same as the
  // loaded one's, so nothing swaps from the old filled box when the account arrives (sweep Dec 15, round 2).
  const between = profileLook === 'mid1' || profileLook === 'mid2' ? profileLook : undefined;
  const { theme } = useTheme();
  // The banner's own colours (the session box's: cream here, the court colour on the city courts), so it fades into the real one in place.
  // On Clean the banner is the stats sheet's light box (Oct 25, item 1), and on the other courts but Night the quiet box, so its blank is too.
  // The old card's colours (OLD_TENNIS_CARD): the blank wears the loaded section's or card's fill, so nothing swaps in.
  const oldTennis = useOldTennisCard();
  const old = between === undefined ? oldTennis : null;
  const green = old === 'green';
  // Edge to edge (TENNIS_CARD_EDGE): the blank on the loaded banner's own ground, edge to edge, in its inks; on Clean's
  // light page in the band look CLEAN_EDGE_LOOK picks.
  const edge = tennisCardEdge && between === undefined;
  const look = green ? (edge ? cleanEdgeLook() : cleanGreenLook()) : old === 'card' ? cardLook(theme) : LESS_AI_ROUND2 || quietBox(theme) ? boxLook(theme) : cardLook(theme);
  const inked = !!old || edge;
  const breathe = useSharedValue(0);
  useEffect(() => {
    breathe.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(breathe);
  }, [breathe]);
  const pulse = useAnimatedStyle(() => ({ opacity: 0.5 + 0.3 * breathe.value }));
  const Blank = ({ w, h = 12, on }: { w: number; h?: number; on?: string }) => <Reanimated.View style={[{ width: w, height: h, borderRadius: h / 2, backgroundColor: on ?? colors.surfaceAlt }, pulse]} />;
  const ink = withAlpha(look.ink, 0.12);
  return <>
   <View style={styles.identity}>
     <View style={styles.identityRow}>
       <Avatar name={name ?? ''} seed={seed} uri={avatarUrl} size={80} style={{ backgroundColor: selfTint(seed) }}/>
       <View style={styles.identityWords}>
         {name ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>{name}</Text> : <Blank w={140} h={20} />}
         <Blank w={110} h={16} />
       </View>
     </View>
     <View style={styles.followRow}><Blank w={64} /><Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.followDot}>·</Text><Blank w={64} /></View>
     <View style={styles.buttons}><View style={{ flex: 1 }}><Button label="Edit profile" variant="secondary" disabled onPress={() => undefined} full size="sm" style={tallButton}/></View><View style={{ flex: 1 }}><Button label="Share profile" variant="secondary" disabled onPress={() => undefined} full size="sm" style={tallButton}/></View></View>
   </View>
   {/* The Tennis profile banner's shape: its heading, the rating, the line under it and three numbers. */}
   {quiet ? <>
     {/* The quieter Profile's section and rows, blank: the same places on the page, no box. */}
     <View style={[styles.bannerBlankQuiet, inked && styles.bannerBlankOld]}>
       {edge ? <CardGround look={look} green={green} bleed={spacing.lg} above={PROFILE_ROOM_ABOVE} /> : old ? <WashBand bleed={spacing.lg} tone={old} /> : skeletonWash ? <WashBand bleed={spacing.lg} /> : null}
       <Blank w={120} h={17} on={inked ? ink : undefined} />
       <View style={styles.bannerBlankHero}><Blank w={64} h={30} on={inked ? ink : undefined} /></View>
       <Blank w={140} h={14} on={inked ? ink : undefined} />
       <View style={styles.bannerBlankStrip}>{[0, 1, 2].map((i) => <View key={i} style={{ flex: 1 }}><Blank w={48} h={20} on={inked ? ink : undefined} /></View>)}</View>
     </View>
     <View style={styles.quietLinks}>
       <View style={styles.quietRow}><Ionicons name="bookmark-outline" size={20} color={colors.text}/><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>Saved</Text></View>
     </View>
   </> : between ? <>
   <View style={[styles.bannerBlank, { backgroundColor: between === 'mid2' ? 'transparent' : colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
     <Blank w={120} h={17} />
     <View style={styles.bannerBlankHero}><Blank w={64} h={36} /></View>
     <Blank w={140} h={14} />
     <View style={styles.bannerBlankStrip}>{[0, 1, 2].map((i) => <View key={i} style={{ flex: 1 }}><Blank w={48} h={20} /></View>)}</View>
   </View>
   <View style={[styles.links, PROFILE_POLISH && styles.linksPolished, styles.linksBetween, between === 'mid2' && styles.linksSoft]}>
     <View style={[styles.linkRow, PROFILE_POLISH && styles.linkRowPolished]}>{linkParts(styles, false, <Ionicons name="bookmark-outline" size={20} color={colors.text}/>, <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>Saved</Text>)}</View>
   </View>
   </> : <>
   <View style={edge ? styles.bannerBlankEdge : [styles.bannerBlank, { backgroundColor: look.fill, borderColor: look.border, borderWidth: look.dark ? 1 : 0 }]}>
     {edge ? <CardGround look={look} green={green} bleed={spacing.lg} above={PROFILE_ROOM_ABOVE} below={PROFILE_ROOM_BELOW} /> : green ? <CleanGreen radius={corner(16)} /> : old ? <OldCardFill radius={corner(16)} /> : <CardWash look={look} radius={corner(16)} />}
     <Blank w={120} h={17} on={ink} />
     <View style={styles.bannerBlankHero}><Blank w={64} h={36} on={ink} /></View>
     <Blank w={140} h={14} on={ink} />
     <View style={styles.bannerBlankStrip}>{[0, 1, 2].map((i) => <View key={i} style={{ flex: 1 }}><Blank w={48} h={20} on={ink} /></View>)}</View>
   </View>
   <View style={[styles.links, PROFILE_POLISH && styles.linksPolished]}>
     <View style={[styles.linkRow, PROFILE_POLISH && styles.linkRowPolished]}>{linkParts(styles, false, <Ionicons name="bookmark-outline" size={20} color={colors.text}/>, <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>Saved</Text>)}</View>
   </View>
   </>}
   <View style={styles.tabs}>{['Posts', 'Activity', 'Clips', 'Tagged'].map((t, i) => <View key={t} style={[styles.tab, PROFILE_POLISH && styles.tabSkeleton]}><Text {...oneLine(TextScale.TITLE)} style={[typography.body, i === 0 ? { ...font('600'), color: colors.text } : { color: colors.textMuted }]}>{t}</Text></View>)}</View>
   <View style={[styles.grid, PROFILE_POLISH && styles.gridPolished]}>{[0, 1, 2].map((i) => <Reanimated.View key={i} style={[styles.tile, PROFILE_POLISH && [styles.tilePolished, styles.tileSkeleton], pulse]} />)}</View>
  </>;
}

const styleDefinitions = StyleSheet.create({
 // The messages tip, at the top of the page, lined up on the right with the cards under it.
 inboxTip:{alignItems:'flex-end',paddingTop:2},
 // The ☰ menu: a small card on the overlay's shadow (it floats over the page), rows 48 tall.
 menu:{position:'absolute',minWidth:220,borderRadius: corner(16),backgroundColor:colors.surface,borderWidth:StyleSheet.hairlineWidth,borderColor:colors.border,overflow:'hidden',boxShadow:'0px 6px 16px rgba(0, 0, 0, 0.18)'},
 menuRow:{flexDirection:'row',alignItems:'center',gap:12,minHeight:48,paddingHorizontal:16},
 menuText:{...typography.body,color:colors.text,flex:1},
 // A row's word at its full width, never shrunk (Groups, beside its tag); it still takes the room left, so the tag stays on the right.
 menuTextKept:{...typography.body,color:colors.text,flexGrow:1,flexShrink:0},
 menuTag:{flexShrink:1,minWidth:0,paddingHorizontal:7,paddingVertical:3,borderRadius:6,backgroundColor:colors.brandDim},
 menuTagText:{...typography.caption,letterSpacing:0.2,color:colors.brand},
 menuDot:{position:'absolute',top:5,right:3,width:9,height:9,borderRadius:5,backgroundColor:colors.brand,borderWidth:1.5,borderColor:colors.bg},menuDotRound:{position:'absolute',top:9,right:9,width:9,height:9,borderRadius:5,backgroundColor:colors.brand,borderWidth:1.5,borderColor:colors.bg},rowDot:{width:8,height:8,borderRadius:4,backgroundColor:colors.brand},
 // The banner's shape while the account loads.
 bannerBlank:{padding:16,borderRadius: corner(16),gap:10,overflow:'hidden'},
 bannerBlankHero:{paddingVertical:2},
 bannerBlankStrip:{flexDirection:'row',marginTop:6},
 // The quieter Profile (profileQuiet): the Tennis profile as a section on the page under a hairline, then Coach studio /
 // Saved as rows on hairlines, with no box, lift or tint.
 bannerBlankQuiet:{paddingTop:16,paddingBottom:18,gap:10,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:colors.border},
 bannerBlankOld:{borderTopColor:'transparent'},
 // Edge to edge (TENNIS_CARD_EDGE): the blank card's rhythm, the page's margin, nothing clipped (its ground reaches the screen's edges).
 bannerBlankEdge:{paddingVertical:16,gap:10},
 quietLinks:{borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:colors.border},
 shareApp:{flexDirection:'row',alignItems:'center',gap:14,minHeight:48,paddingHorizontal:4,marginTop:-12,marginBottom:8},
 quietRow:{flexDirection:'row',alignItems:'center',gap:14,minHeight:52,paddingVertical:11,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:colors.border},
 quietRowPressed:{opacity:0.6},
 nameRowQuiet:{gap:8},
 // The streak and Log as one piece of the name row (it wraps as a whole), with the row's own gap between them.
 nameRowPair:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:10},
 // The looks in between (profileQuiet mid1/mid2/mid3): a grey tag and the streak as words after its flame (mid2, mid3),
 // or today's tags a size smaller (mid1); Saved's box with no lift, on the page's colour for mid2.
 nameRowBetween:{gap:8},streakWords:{flexDirection:'row',alignItems:'center',gap:3},streakTextWords:{...typography.small,fontSize:13.5,lineHeight:18,color:colors.textMuted},
 streakSmall:{paddingHorizontal:7,paddingVertical:1},streakTextSmall:{fontSize:11},
 linksBetween:{boxShadow:'0px 0px 0px rgba(0, 0, 0, 0)',borderWidth:StyleSheet.hairlineWidth,borderColor:colors.border},linksSoft:{backgroundColor:'transparent'},streakQuiet:{flexDirection:'row',alignItems:'center'},streakTextQuiet:{...typography.body,fontSize:15,lineHeight:20,color:colors.textMuted},
 levelTap:{maxWidth:'100%'},
 identity:{gap:12,paddingTop:16,paddingBottom:20,alignItems:'stretch'},identityRow:{flexDirection:'row',alignItems:'center',gap:16},identityWords:{flex:1,gap:6,minWidth:0},meta:{...typography.small,color:colors.textMuted,lineHeight:19},nameRow:{flexDirection:'row',gap:10,alignItems:'center',flexWrap:'wrap'},nameLine:{flexDirection:'row',alignItems:'center',gap:6,minWidth:0},name:{...typography.title,fontSize:22,color:colors.text,flexShrink:1,...(Platform.OS==='web'?({wordBreak:'break-word',overflowWrap:'anywhere'} as object):null)},bio:{...typography.body,lineHeight:22,color:colors.text},followRow:{flexDirection:'row',alignItems:'center',gap:10},follow:{flexDirection:'row',alignItems:'baseline'},followCount:{...typography.bodyStrong,color:colors.text,fontVariant:['tabular-nums']},followDot:{color:colors.textFaint,fontSize:14},tabCount:{...typography.smallStrong,fontSize:12,color:colors.textFaint},buttons:{flexDirection:'row',gap:8,alignSelf:'stretch',marginTop:6},settings:{borderWidth:1,borderColor:colors.border,borderRadius:10,padding:10,justifyContent:'center'},streak:{flexDirection:'row',alignItems:'center',gap:3,paddingHorizontal:8,paddingVertical:2,borderRadius:999,backgroundColor:colors.bgElevated},streakText:{...typography.caption,letterSpacing:0,color:colors.clay},
 // "Log" beside the streak: the streak pill's size, in plain ink, so the streak stays the louder of the two.
 logPill:{flexDirection:'row',alignItems:'center',gap:2,paddingLeft:6,paddingRight:9,paddingVertical:2,borderRadius:999,borderWidth:StyleSheet.hairlineWidth,borderColor:colors.borderStrong},logPillText:{...typography.caption,letterSpacing:0,color:colors.textMuted},pillPressed:{opacity:0.6},
 links:{marginTop:12,borderRadius:corner(20),backgroundColor:colors.surface,overflow:'hidden',borderWidth:StyleSheet.hairlineWidth,borderColor:colors.border},linkRow:{flexDirection:'row',alignItems:'center',gap:12,minHeight:52,paddingVertical:11,paddingHorizontal:16},linkLine:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:colors.border},linkPressed:{backgroundColor:colors.surfaceAlt},linkText:{...typography.body,color:colors.text,flex:1},linkValue:{...typography.body,color:colors.textMuted,fontVariant:['tabular-nums']},headerActions:{flexDirection:'row',alignItems:'center',gap:14},headerButton:{padding:4},tabs:{flexDirection:'row',marginTop:16,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:colors.border,zIndex:1},tab:{flex:1,alignItems:'center',paddingVertical:18},tabIndicator:{position:'absolute',left:0,bottom:-1.5,height:3,backgroundColor:colors.brand,borderRadius:1.5},grid:{flexDirection:'row',flexWrap:'wrap',marginHorizontal:0},
 // Instagram's grid: tall tiles, the thumbnail and nothing else on it.
 tile:{borderWidth:1,borderColor:colors.bg,backgroundColor:colors.surfaceAlt,overflow:'hidden'},
 tileBlank:{padding:10,justifyContent:'center'},
 tileText:{fontSize:11,lineHeight:15,color:colors.textMuted},
 tilePlay:{position:'absolute',top:6,right:6,textShadowColor:'rgba(0,0,0,0.6)',textShadowRadius:3},
 tilePlayFlat:{textShadowColor:'transparent',textShadowRadius:0},
 // Polished (profilePolish): the play mark's middle on the pin's, both 6 in from their corners' edges.
 tilePlayCentred:{top:TILE_MARK_CENTRED,right:TILE_MARK_CENTRED},
 // Polished grid: no edge on each tile, an even gap between them (the page's own colour shows through), and the same gap
 // under the section row, so the 3pt line there never sits on a picture.
 gridPolished:{columnGap:GRID_GAP,rowGap:GRID_GAP,paddingTop:GRID_GAP},
 tilePolished:{borderWidth:0},
 // Polished: the loading page's section row as tall as the real one (ProfileTabRow's A), so nothing below jumps as it fills.
 tabSkeleton:{paddingVertical:0,paddingTop:13,paddingBottom:14},
 // Polished: the loading page's first row of tiles, a third each across the 2pt gaps and as tall as the real ones (4:3).
 tileSkeleton:{flex:1,aspectRatio:3/4},
 // Polished Coach studio / Saved: a hairline edge, as the Tennis profile card above has, over the theme's own lift (styles.links).
 linksPolished:{borderWidth:StyleSheet.hairlineWidth,borderColor:colors.border},
 linkRowPolished:{alignItems:'stretch',gap:12,paddingVertical:0,paddingRight:0},
 linkLead:{justifyContent:'center'},
 linkBody:{flex:1,flexDirection:'row',alignItems:'center',gap:12,minHeight:52,paddingVertical:11,paddingRight:16},
 tileViews:{position:'absolute',left:6,bottom:5,flexDirection:'row',alignItems:'center',gap:3},
 tileViewsText:{fontSize:12,...font('600'),color:'#FFFFFF',textShadowColor:'rgba(0,0,0,0.6)',textShadowRadius:3},
});

export default asTabRoute<{ previewSection?: string }>(Profile, '/profile');
