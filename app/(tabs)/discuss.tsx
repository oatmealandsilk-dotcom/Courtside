import { HoldFace } from '@/components/HoldFace';
import { useSimTrace } from '@/lib/simTrace';
import { useFloatTopOn, useTopFadeOn } from '@/features/topBar/topFade';
import { PRESS_DIM } from '@/theme/press';
import { asTabRoute, useOnShowNow } from '@/features/navigation/tabFocus';
import { SectionPager } from '@/components/SectionPager';
import { PULL_GAP } from '@/lib/pullRefresh';
import { NATIVE_PULL } from '@/features/topAlert/topAlertLook';
import Reanimated, { Easing, FadeIn, FadeOut, interpolateColor, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Fold, FoldList } from '@/components/ui/Fold';
import { useRestKey } from '@/components/ui/restMotion';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { webHitArea } from '@/lib/webHitArea';
import { PANE_TOP, PaneScroller, type PaneList, type PaneScrollerProps } from '@/components/ui/PaneScroller';
import { LAYOUT, useResponsive } from '@/lib/useResponsive';
import { usePostWide } from '@/features/feed/postWide';
import { useTabUnderline } from '@/features/navigation/useTabUnderline';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { slidePagesTo } from '@/features/navigation/pageSlide';
import { pressV2On, tapFastOn, useTapFast } from '@/features/navigation/pressV2';
import { Platform, ScrollView, TextInput, Pressable, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TextBox } from '@/components/ui/TextBox';
import { router } from 'expo-router';

import Ionicons from '@expo/vector-icons/Ionicons';
import { InboxButton, NotificationButton } from '@/components/InboxButton';
import { TopRoundIcon } from '@/features/topBar/TopBar';
import { useTopBarSlim } from '@/features/topBar/topBarLook';

import { LevelPill } from '@/components/LevelPill';
import { NearbyMap } from '@/components/NearbyMap';
import { AtCourtPrompt } from '@/components/place/PlayingHere';
import { useGrowHost, useGrowHostStyle } from '@/features/players/mapGrow';
import { GuestFindPlayers } from '@/features/guest/GuestFindPlayers';
import { GuestSignIn } from '@/features/guest/GuestSignIn';
import { UpToday, useUpToday } from '@/components/UpToday';
import { PostHitField } from '@/components/PostHitField';
import { StillComing } from '@/components/StillComing';
import { useCheckIn, useLocationToggle, useOpenToHitToggle } from '@/features/players/useLocationToggle';
import { DayHeading } from '@/features/hits/DayHeading';
import { byDay } from '@/features/hits/byDay';
import { OPEN_HITS_FIRST } from '@/features/hits/openHitsPlaces';
import { HitCard } from '@/components/HitCard';
import { LessonCard } from '@/features/lessons/LessonCard';
import { useNearLessons } from '@/features/lessons/useNearLessons';
import { Avatar, EmptyState, Screen } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { Highlighted } from '@/components/CourtSearch';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { SurfaceLine, surfaceSaid } from '@/components/place/SurfaceTag';
import { CourtsNear, useNearCourts, usePeekLook } from '@/components/place/CourtsNear';
import { CARD_HEIGHT } from '@/components/map/cardFit';
import { MapGlass } from '@/components/map/MapGlass';
import { SearchFrost, SearchPanel } from '@/components/map/SearchFrost';
import { DISCOVER, HOME_FEED, MAP_OVERLAY, WEB_IPHONE_ORDER } from '@/features/community/communityMapLook';
import { DISCUSSIONS_IN_FEED } from '@/features/feed/webNewFeed';
import { FEWER_FACES, HEADING_FEWER_FACES, HEADING_NO_FACES, HEADING_NONE, HEADING_NO_GAP, HEADING_PEEK, HEADING_PEEK_ON, LEAD_PICTURE_FIRST, MAP_OLD_MIDDLE, NEAR_YOU_OFF, ONE_BETWEEN_PHOTOS, OPEN_TO_HIT_CALM, PICTURES_FIRST, PYMK_AFTER_PICTURE, PYMK_INSTAGRAM, TOP_TIGHT_ON, WEEK_BUNDLE } from '@/features/community/headingTweaks';
import { HEADING_MAP_MIN, useBarTop, useHomeMap, useTallMap } from '@/features/community/tallMap';
import { GALLERY, galleryTitleOf, useGalleryInPage, type FeedSlot, type InPageRow } from '@/features/activity/feedLooks/ActivitiesList';
import { useGalleryPosts, type GalleryPosts } from '@/features/activity/feedLooks/galleryPosts';
import { ActivitiesStart } from '@/components/ActivitiesStart';
import { SIM_DRIVER, simAction, simLog } from '@/lib/simDriver';
import { CourtsNearSnapshots } from '@/components/place/CourtsNearPeek';
import { YourCourts } from '@/components/place/YourCourts';
import { EarlyInvite } from '@/components/EarlyInvite';
import { CityBoardPreview } from '@/components/CityBoardPreview';
import { PeopleYouMayKnow, usePeopleYouMayKnow, type PymkModel } from '@/features/people/PeopleYouMayKnow';
import { useCityBoard, useCityPage } from '@/features/cityBoard/useCityBoard';
import { useCityFill } from '@/features/cityBoard/fill';
import { FollowPill } from '@/components/FollowPill';
import { takeInviteCourt } from '@/features/invite/referral';
import { useInviteCourt } from '@/features/invite/useInviteCourt';
import { notKnownAdult } from '@/features/players/age';
import { canChooseVisibility, onTeenMap } from '@/features/players/mapPrivacy';
import { isTourOpen, useTourOpen, useTourTarget } from '@/features/tour/tourStore';
import { setMapLead, type MapLead } from '@/features/tour/mapLead';
import { checkInMinute } from '@/features/players/checkIn';
import { IN_TOWN_MILES, measureFrom } from '@/features/players/mapModel';
import { agoLabel } from '@/components/map/markers';
import { confirmUnfollow } from '@/lib/confirm';
import { useHitsClock } from '@/features/hits/useHitsClock';
import { useHitsStillOn } from '@/features/hits/useYourHits';
import { canSeeHitAt, openHits as openHitsOf } from '@/features/hits/visible';
import { leadsList } from '@/features/hits/order';
import { inListOrder, nearAndFurther } from '@/features/hits/listed';
import { hitTipCard, useJustPosted } from '@/features/hits/hitTips';
import { labelOf, looksPublic } from '@/features/places/courtName';
import { useCourtSearch } from '@/features/places/useCourtSearch';
import { handPlace, type FoundPlace } from '@/features/places/geocode';
import { usePlaceSearch } from '@/features/places/usePlaceSearch';
import { openCourt, playHere } from '@/features/players/courtLink';
import { formatMiles, formatSpotMiles, milesBetween, spotMilesKey } from '@/features/players/geo';
import { isRoughSpot } from '@/features/players/positions';
import { townNameAt } from '@/features/places/search';
import { nearestPlace } from '@/data/locations';
import { useMyCity } from '@/features/players/useMyCity';
import { useTownPlayers } from '@/features/players/nearMe';
import { useFindable } from '@/features/people/findable';
import { isOpenToHit as isOpenToHitNow } from '@/features/players/openToHit';
import { AppPageRows } from '@/features/search/AppPageRows';
import { useAppPages } from '@/features/search/appPages';
import { holds, plain, sought } from '@/features/search/words';
import { askedSection, reportSection, subscribeSectionRequest, takeAskedSection } from '@/features/navigation/swipeOrder';
import { START_SECTION, START_TAB } from '@/features/navigation/startTab';
import { AddPhotoCard, useAddPhotoPrompt } from '@/features/posts/AddPhotoPrompt';
import { setStartDrawn, useOpenSettled } from '@/features/feed/warmup';
import { FirstReveal } from '@/features/feed/FirstReveal';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { useAndroidBack } from '@/lib/androidBack';
import { TextScale, colors, oneLine, radius, spacing, typography, font, useLargeText } from '@/theme';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { isSupabaseConfigured } from '@/lib/supabase';
import { LESS_AI, LESS_AI_ROUND2, LESS_AI_COURTS, corner, inputCorner } from '@/theme/look';
import { OfficialCheck } from '@/components/OfficialCheck';
import { DiscussionsSection } from '@/features/community/DiscussionsSection';
import { subscribeActivityAsk, takeActivityAsk } from '@/features/community/activityAsk';
import type { Post } from '@/data/types';
import { forced } from '@/features/noBoxes/demoForce';

/** The two sections, left to right. Anything that is not Discussions means Find Players, the first. */
type Section = 'players' | 'discussions';
const asSection = (value: string): Section => (value === 'discussions' ? 'discussions' : 'players');
/** Open hits shown before "More open hits": the rest are a tap away, never dropped. */
const HITS_SHOWN = 5;
/** The iPhone's first page (HOME_FEED): Open hits is one row among the activity, so two hits, the rest a tap away in place. */
/** Lessons shown under the open hits before "See all coaches". */
const LESSONS_SHOWN = 3;
const HOME_HITS_SHOWN = 2;
/**
 * The iPhone's first page (HOME_FEED): where the parts that sat under the map go among the activity, after this many of
 * its items (People you may know, the follow block, after the 2nd: the gallery's own START_AFTER). Past the feed's end:
 * at its end, in this order, as soon as the posts are in, and kept where first shown as older pages come in under them
 * (useGalleryInPage). (headingTweaks 7 'one', live since Nov 30: only their order counts; each takes a place with nothing
 * else between two pictures, one every SPACE_EVERY pictures.)
 */
const HOME_SLOT_AFTER = { hits: 5, courts: 9, board: 13, near: 17, new: 21 } as const;
/** The iPhone's first page (HOME_FEED): Open to hit's room under the map, above and below its rows (8 above, 2 below, as the approved big-map picture). */
const HOME_STRIP_PAD = { top: spacing.sm, bottom: 2 } as const;
/**
 * headingTweaks OPEN_TO_HIT_POLISH (with no "Friends' activity" row, HEADING_NONE, and nothing else under Open to hit):
 * Open to hit's room under the map, 12 above its title (its letters 16 under the map's edge) and 12 under its faces (their
 * names' letters 16 over the first photo, which comes right under it with no band: useGalleryInPage's leadFlush): even
 * to the eye. Today's 2 under the faces, the column's 12 under them and the band's 6 made 20; 12 of it is here, the
 * other 4 the map's (4pt taller), and the first photo by the bar stays exactly where it was.
 */
const CALM_STRIP_PAD = { top: spacing.md, bottom: spacing.md } as const;
/**
 * headingTweaks TOP_TIGHT: the room under the title, all of it in the header (scrolled, the page is cut this far under
 * the title, never closer), the page's first part (the search box) starting right under it (HOME_PANE_TOP): 12, not
 * 16 + 10, the title's letters about 20 over the box, as an iPhone search under a large title.
 */
const TOP_TIGHT_BELOW = spacing.xs;
/**
 * The iPhone's Community page, a bigger map (Dec 28, owner: "Maybe map can be even bigger"): the map starts right under
 * the title and the search box lies on it, SEARCH_ON_MAP in from its top, as in a maps app; its foot runs down until
 * Up to hit's row ends just above the bar, with no sliver of the next thing kept showing there. The box keeps its place:
 * what the header gave up (TOP_TIGHT_BELOW was 12) is the box's own room on the map.
 */
const SEARCH_ON_MAP = spacing.sm;
/** The box's height until it is measured (larger text makes it taller). */
const SEARCH_BOX_H = 40;
/** The iPhone's Community page: the room above its first part, inside its scroller (none with TOP_TIGHT: it is the header's). */
const HOME_PANE_TOP = TOP_TIGHT_ON ? 0 : PANE_TOP;
/** The room the round buttons take at the top of the scrolled page, under the phone's own top. */
const FLOATING_TOP = 64;
/** The website's map on a phone runs to the screen's sides, as the iPhone's does (Dec 28, owner: "Website should be edge to edge"). A computer keeps the card. */
const MAP_SIDE_TO_SIDE = Platform.OS === 'web';
/** Find Players' head column: the gap between its parts. */
const HEAD_GAP = 12;
/** "Add a photo to <session>" (AddPhotoCard): its room above, as it always had, inside its fold so it goes with it. */
const PHOTO_CARD_INSET = { top: spacing.sm, bottom: 0 } as const;
/**
 * The same on the iPhone's first page under Open to hit's calm foot (OPEN_TO_HIT_CALM, whose own 12 is under the faces'
 * names): the column's gap alone above it, and 12 of its own under it, where the first activity comes straight on.
 */
const PHOTO_CARD_CALM = { top: 0, bottom: spacing.md } as const;
/** Where the activity starts, told to the page once it has stayed put this long (noteFeedTop). */
const FEED_TOP_SETTLE_MS = 150;
/** headingTweaks TOP_TIGHT: the search box's room over the map, 8 not HEAD_GAP (an iPhone search bar's own inset). */
const TOP_TIGHT_MAP_GAP = spacing.sm;
/** People you may know folding shut on Not now (Fold shuts 50ms quicker than this: 250, Instagram's pace). */
const PYMK_FOLD_MS = 300;
/** Not now: by this long after, People you may know has gone whatever its fold said (its row dropped off screen meanwhile). */
const FOLLOW_GONE_BY_MS = 900;
/** A finger on the map down this long (or moved: mapTouch) is a hold, never a tap: the full map does not open (iOS's own long press). */
const MAP_TAP_MS = 500;
// On the website, where hitSlop does nothing, the small buttons take a bigger tap area with nothing moving (webHitArea):
// up to 10 above and below and 8 either side, less where another button is close.
/** The header's search: the chats icon sits 18 to its left. */
const SEARCH_HIT = webHitArea(9, 9);
/** The small "More open hits" / "Show all" links: 13px words, so the finger's room reaches 44pt above and below them. */
const FURTHER_SLOP = { top: 10, bottom: 10, left: 8, right: 8 };
/** The "show more" words' own room above and below (styles.further), kept under the extra. */
const FURTHER_PAD = { top: 4, bottom: 4 };
/** "More open hits": its list's last card 12 above it, "Further away" 12 under it. */
const MORE_HITS_HIT = webHitArea(6, 8, { top: 10, own: FURTHER_PAD });
/** "Further away": "More open hits" 12 above it, its own list 12 under it. */
const FURTHER_HIT = webHitArea(10, 8, { top: 6, own: FURTHER_PAD });
/** "Show all" right under a list's last row (a button too): no more room above it. */
const SHOW_ALL_HIT = webHitArea(10, 8, { top: 0, own: FURTHER_PAD });
/** "New players in other cities", alone in its part. */
const ELSEWHERE_HIT = webHitArea(10, 8, { own: FURTHER_PAD });
/** The search box's (x), on the website: a press keeps the box's focus, so it only clears the words (as on iPhone) and never ends the search the way Cancel does. */
const KEEP_FOCUS = Platform.OS === 'web' ? ({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object) : null;
const NO_SLOTS: FeedSlot[] = [];
const NO_ROWS: InPageRow[] = [];
const NO_POSTS: Post[] = [];
/**
 * Community as one page (DISCOVER): the friends' activity's posts (the gallery's, galleryPosts), as the page's list
 * (HomePane) has them, for the "Friends' activity" heading in its head (FeedHeading), so they are worked out once.
 */
const HomeListContext = createContext<Post[]>(NO_POSTS);
/** "New on CourtSide": joined this recently. */
const NEW_DAYS = 14;
/** New players shown before "Show more". */
const NEW_SHOWN = 6;
/** Open to hit on the iPhone's Community map (MAP_OVERLAY): the room in its panel above the title. */
const STRIP_TOP = spacing.md - 2;
/** Keys for the folding lists (FoldList): a hit by its id, a player by theirs. */
const hitKey = (x: { hit: { id: string } }) => x.hit.id;
const userKey = (u: { id: string }) => u.id;
/** A Near you row listed by its town (nearMe), keyed by the player. */
const townRowKey = (t: { user: { id: string } }) => t.user.id;
const NO_HITS: never[] = [];
/** "Joined 3 days ago", for New on CourtSide. */
const joinedLabel = (iso: string) => {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return days <= 0 ? 'Joined today' : days === 1 ? 'Joined yesterday' : `Joined ${days} days ago`;
};

/**
 * Community, with People you may know asked for up here (Dec 30): who has done something with you changes with a like, and
 * the page itself, everything on it, is drawn again only when the people on that row do.
 */
function Discuss({ previewSection }: { previewSection?: string } = {}) {
  // People you may know (admins first, PYMK_FOR_EVERYONE): null when off, resting or with nobody to show.
  const pymk = usePeopleYouMayKnow();
  return <DiscussPage previewSection={previewSection} pymk={pymk} />;
}

const DiscussPage = React.memo(function DiscussPage({ previewSection, pymk }: { previewSection?: string; pymk: PymkModel | null }) {
  useSimTrace(previewSection ? 'DiscussPreview' : 'Discuss');
  // A picture of the page (a thread's swipe back), with taps that answer sooner (admins first): it loads nothing and
  // leaves out what is never in sight. The real tab under the thread already loaded it all (Nov 3 review).
  // (A picture of Discussions, that is. The website's picture of the map's page, Community as one page there, is all in
  // sight as you swipe back from the Feed: whole, with your town's players in it, so none of them turn up on landing.)
  const tapFast = useTapFast();
  const pictureOnly = !!previewSection && previewSection !== 'players' && tapFast;
  const styles = useThemedStyles(styleDefinitions);
  const { questions, users, currentUserId, currentUser, blockedIds, blockedMeIds, mutedIds, followingIds, saved, actions, detectedCoords, locationEnabled, hitRequests, lastSeen, lastSeenLoaded, restComing, onboardingComplete, mapLive, newOnCourtside, mapVisibility, teenMap, seeing, ageSaysAdult, isGuest, guestLoaded, pinnedQuestion, remoteLoaded, followedCourts, courtExtras } = useApp();
  // The iPhone's Community list under the map (HOME_FEED: the friends' activity with the page's parts as rows among it):
  // the iPhone's, or under the website's own top, signed in, with communityMapLook's WEB_COMMUNITY_ORDER 'iphone' (Dec
  // 17, owner: "when you scroll from under the map, you should see a couple pictures and then the leaderboard and then
  // etc., which is the exact same as a phone"). Only the order under the map: the website's top (the search box, the
  // map card at its size, Open to hit) stays exactly as it was, so everything about the iPhone's top below keeps to
  // HOME_FEED. A guest's page on the website is never it: that stays exactly as it was.
  const home = HOME_FEED || (WEB_IPHONE_ORDER && !isGuest);
  const topBarSlim = useTopBarSlim();
  const topFade = useTopFadeOn();
  // The floating top (topFade '7', on a phone): the same three buttons in round glass, as with the slim top.
  const floatTop = useFloatTopOn() && DISCUSSIONS_IN_FEED;
  // The section lives here, not in the address: listening to the address made
  // this whole tab re-render on every route change anywhere in the app.
  // Other pages ask for a section through requestSection before navigating;
  // the bar asks for Find Players whenever it brings you here from somewhere
  // else (askForCommunityMap), and a swipe from the Feed for Discussions.
  // It starts on Find Players: the app opens here, on the map (see startTab).
  // Unless a page asked for a section before this tab was built (a thread
  // opened from a link, then swiped back): that ask was kept for it.
  const [localSection, setLocalSection] = useState<Section>(() => asSection((!previewSection && askedSection('/discuss')) || START_SECTION));
  // Community as one page (DISCUSSIONS_IN_FEED: the iPhone, and the website): the map's page only, no Discussions here
  // (it is Discover's, or the website's Feed's).
  const section: Section = DISCUSSIONS_IN_FEED ? 'players' : previewSection ? asSection(previewSection) : localSection;
  // A section asked for out of sight whose redraw is still on its way (background work, below):
  // the row and the line are already on it, so a tap reads it as the section on show.
  const comingSection = useRef<Section | null>(null);
  if (comingSection.current === localSection) comingSection.current = null;
  // Held locally only: pushing it into the address on every swipe made the
  // whole app re-render mid-gesture.
  const setSection = (value: string) => { comingSection.current = null; setLocalSection(asSection(value)); };
  // A tab tapped in the row. In a phone-width browser it plays the swipe's own
  // slide, the pages gliding sideways with the line, as the phone's pager does
  // (the browser's pager otherwise flips at once); on a computer it flips.
  const tapSection = (value: Section) => {
    if (value === (comingSection.current ?? section)) return;
    if (Platform.OS === 'web' && isPhone && !previewSection) { slidePagesTo('/discuss', { pathname: '/discuss', section: value }); return; }
    setSection(value);
  };
  // Each section is a page of its own, with its own scroller and its own place
  // (Oct 4, owner: leaving the map halfway down no longer drops you halfway
  // down the threads), side by side under a row that stays put. A swipe or a
  // tab tap moves only the two pages sideways and the line under the row:
  // nothing is held, moved or clipped on landing (Oct 22, owner: "It should be
  // a smooth swipe. Nothing framing in or out").
  const playersRef = useRef<ScrollView | null>(null);
  const threadsRef = useRef<ScrollView | null>(null);
  const playersY = useSharedValue(0);
  const threadsY = useSharedValue(0);
  // Whether each section sits in its pull strip (a pull held open): no section swipe starts then.
  const playersStrip = useSharedValue(false);
  const threadsStrip = useSharedValue(false);
  const shownIndex = useSharedValue(section === 'players' ? 0 : 1);
  const swipeBlocked = useSharedValue(false);
  useAnimatedReaction(() => (shownIndex.value === 0 ? playersStrip.value : threadsStrip.value), (held) => { swipeBlocked.value = held; });
  // Pull down on either section to refresh (never in a picture of this tab, nor on a computer).
  const { loadPinnedQuestion, refresh: refreshApp } = actions;
  const refreshPage = useCallback(() => { void loadPinnedQuestion(); return refreshApp(); }, [loadPinnedQuestion, refreshApp]);
  const refresh = previewSection === undefined && !isDesktopBrowser() ? refreshPage : undefined;
  // The page's top is below 0 by the pull strip on the phone; scrolling to 0 opened the strip and set a refresh going (Oct 4).
  const pageTop = Platform.OS !== 'web' && refresh && !NATIVE_PULL ? PULL_GAP : 0;
  const { isPhone } = useResponsive();
  // The real tab takes each ask as it hears it, so an old one can't come back
  // if the tab is rebuilt later. A picture of the tab sliding in (previewSection)
  // leaves the ask for the real one.
  const onShowNow = useOnShowNow();
  // Filled in below, once the line and the pager are made.
  const jumpLine = useRef<((pane: number) => void) | null>(null);
  const jumpPages = useRef<((pane: number) => void) | null>(null);
  useEffect(() => {
    const off = subscribeSectionRequest('/discuss', (value, background) => {
      if (!previewSection) takeAskedSection('/discuss');
      const next = asSection(value);
      // Asked while this tab is out of sight (put back on Discussions once left, or the bar asking
      // for Find Players on its way here): the line and the pages are set straight there, so they
      // are in place as the page shows, never gliding across after Community has slid in (Oct 25
      // audit: every bar tap to Community slid the line from Discussions to Find Players).
      const outOfSight = !previewSection && !onShowNow();
      if (outOfSight) {
        jumpLine.current?.(next === 'players' ? 0 : 1);
        jumpPages.current?.(next === 'players' ? 0 : 1);
      }
      // This whole tab is redrawn for it. Out of sight, as background work, so a tap goes first: the
      // bar's tab lights and the row sets off without waiting for all of Community (Oct 25 audit:
      // 94-258 ms). On the phone the row and the line are already there (above); a browser draws
      // its pages by the section itself, so there only the put-back waits. A later ask still wins.
      // With the quicker press feel only (pressV2: admins first); otherwise at once, as before.
      if ((background || (outOfSight && Platform.OS !== 'web')) && pressV2On()) {
        comingSection.current = next;
        startTransition(() => setLocalSection(next));
      } else {
        comingSection.current = null;
        setLocalSection(next);
      }
    });
    if (!previewSection) { const late = takeAskedSection('/discuss'); if (late) setLocalSection(asSection(late)); }
    return off;
  }, [previewSection]);
  if (!previewSection) reportSection('/discuss', section);
  useEffect(() => { shownIndex.value = section === 'players' ? 0 : 1; }, [section, shownIndex]);
  // The app opens here: the splash curtain stays up over a fresh open until
  // this page has drawn once, then fades (see warmup). A frame after it is
  // built, so the curtain lifts onto the page and never onto a blank.
  useEffect(() => {
    if (previewSection || START_TAB !== '/discuss') return undefined;
    const frame = requestAnimationFrame(() => setStartDrawn(true));
    return () => { cancelAnimationFrame(frame); setStartDrawn(false); };
  }, [previewSection]);
  // The underline under Find Players / Discussions follows the finger.
  const sectionIndex = section === 'players' ? 0 : 1;
  const [tabWidth, setTabWidth] = useState(0);
  const underline = useTabUnderline(sectionIndex, 2, tabWidth);
  jumpLine.current = underline.jump;
  // The two words take their colour from where the line is, so they change with it as it moves
  // rather than snapping on landing. The theme's own two tones only (every court theme).
  // Any of Find Players in view: where the row actually is (under a finger, mid-glide), not the section
  // picked, which only changes once a swipe has landed. Asked by the map card as its map finishes drawing.
  const { base: lineBase, progress: lineProgress } = underline;
  const mapInView = useCallback(() => lineBase.value + lineProgress.value < 0.99, [lineBase, lineProgress]);
  const textOn = colors.text;
  const textOff = colors.textMuted;
  const playersWord = useAnimatedStyle(() => {
    const at = Math.max(0, Math.min(1, lineBase.value + lineProgress.value));
    return { color: interpolateColor(at, [0, 1], [textOn, textOff]) };
  });
  const threadsWord = useAnimatedStyle(() => {
    const at = Math.max(0, Math.min(1, lineBase.value + lineProgress.value));
    return { color: interpolateColor(at, [0, 1], [textOff, textOn]) };
  });
  const [typedSearch, setSearch] = useState('');
  // Only spaces in the box is no search: the page stays as it is.
  const search = typedSearch.trim() ? typedSearch : '';
  const [searching, setSearching] = useState(false);
  const searchInput = useRef<TextInput | null>(null);
  // At a large phone text size, or on the smallest phones, the full example would be cut off in the box: a shorter one then.
  const { width: windowW } = useWindowDimensions();
  const largeText = useLargeText() || windowW < 360;
  /** Out of the search: the box cleared, the keyboard away, the page back at the top (the map). */
  const cancelSearch = () => {
    setSearch('');
    searchInput.current?.blur();
    setSearching(false);
    // To the top of the page, never into the pull strip above it (that started a refresh).
    playersRef.current?.scrollTo({ y: pageTop, animated: true });
  };
  const location = useLocationToggle();
  // The check-in zoom (mapGrow): this page is what pushes in toward the map card as it grows into the full map.
  // A picture of it on the phone (taken from this view); in a browser the page itself moves, by a transform only.
  const growRef = useRef<View | null>(null);
  // The page itself only: never a preview copy of it (a tab swipe's, or a thread's swipe back).
  useGrowHost(growRef, !previewSection);
  const growStyle = useGrowHostStyle(!previewSection);
  // Check in (migration 189), for the Open to hit row's note: your ring is on the map only for friends, and only once you check in.
  const checkIn = useCheckIn();
  // (No ask on opening any more, migration 189: "Who can see you on the map?" comes only when you tap Check in.)
  const tourOpen = useTourOpen();
  // The account that threads are pulled in under (Reddit) is not a player.
  const myCity = (currentUser?.location ?? '').split(',')[0].trim().toLowerCase();
  const sameCity = (u: (typeof users)[number]) => !!myCity && (u.location ?? '').toLowerCase().startsWith(myCity);
  // Your own city first — the people you could actually hit with this week.
  // The map's list (it shows only with the search box empty). Kept while
  // nothing it is made from changes: a new list each time this tab drew made
  // the map work out and send every pin again (Oct 10, owner: "the buttons
  // like the settings. msg notifications, etc respond too slow").
  // Handles are kept without their '@', so '@miraplays' looks for 'miraplays'.
  const who = sought(search);
  const players = useMemo(() => users
    .filter(u => u.id !== currentUserId && !blockedIds.includes(u.id) && holds(`${u.name} ${u.handle} ${u.location}`, who))
    .sort((a, b) => Number(sameCity(b)) - Number(sameCity(a))),
  [users, currentUserId, blockedIds, who, myCity]); // eslint-disable-line react-hooks/exhaustive-deps
  // The players a search lists: search's own rule for every account (teens
  // like anyone; never someone blocked either way or a suspended account),
  // found by name or @handle only, never by town, and never sorted or
  // labelled by where they live: a search says nothing about where anyone
  // is. A town typed here still finds places and courts (below). The map
  // keeps its own list above, and its own server rules.
  const { findable } = useFindable();
  const foundPlayers = who
    ? users.filter((u) => findable(u) && holds(`${u.name} ${u.handle}`, who))
    : [];
  // One spot for every distance on Find Players (Courts near you, which hits
  // are near and how far, Your courts, the court search): where you are
  // (this phone's fix with Location on, else the spot you last shared from
  // any device), else your profile's city (measureFrom). The same chain as
  // Near you, Who's up today and the full map's cards, so a hit never says
  // 9.5 mi while its poster, a row above, says 1.6. The map card above may
  // be centred on the big city you are near, but "1.6 mi" here always means
  // 1.6 miles from you; the card's "open hits nearby" counts from this same
  // spot, so the two agree.
  const { city: myCityAt } = useMyCity(currentUser);
  const mineSeen = currentUserId ? lastSeen[currentUserId] : undefined;
  const ownLastLat = mineSeen?.lat;
  const ownLastLng = mineSeen?.lng;
  const ownLastSpot = useMemo(() => (ownLastLat === undefined || ownLastLng === undefined ? null : { lat: ownLastLat, lng: ownLastLng }), [ownLastLat, ownLastLng]);
  const youAt = measureFrom((location.locationOn ? detectedCoords : null) ?? ownLastSpot, myCityAt);
  const nearCourts = useNearCourts(youAt);
  // Hits still ahead (or just started), not called off, not from anyone blocked
  // or muted, and only those the teen rule lets you see (as on court pages and the map).
  const hitsClock = useHitsClock(hitRequests);
  const seenHits = useMemo(() => {
    const usersById = byId(users);
    return openHitsOf(hitRequests, { blockedIds, mutedIds }).filter((h) => canSeeHitAt(h, { usersById, followingIds, currentUserId, seeing }));
  }, [hitRequests, users, blockedIds, mutedIds, followingIds, currentUserId, seeing, hitsClock]); // eslint-disable-line react-hooks/exhaustive-deps
  // Near first (within 25 km, the reach of hit matches), soonest first, with how far:
  // everything that close is near, so today's game beats next week's a mile closer.
  // A place only typed has no spot, so it follows by time when its poster is near (their shared spot,
  // else their profile's town within 30 miles of you, else the same city on their profile; yours always);
  // a typed place from another city waits under "Further away". Measured from you, so a player away
  // from home with Location on sees the local players' hits near, not their home town's.
  const { openHits, furtherHits } = useMemo(() => {
    // (features/hits/listed: the map's Open hits chip lists the same ones.)
    const { near, further } = nearAndFurther(seenHits, { from: youAt, users, lastSeen, me: currentUserId, myTown: currentUser?.location, followingIds, townMiles: IN_TOWN_MILES });
    return { openHits: near, furtherHits: further };
  }, [seenHits, youAt?.lat, youAt?.lng, lastSeen, users, currentUserId, myCity, followingIds]); // eslint-disable-line react-hooks/exhaustive-deps
  // The order the list shows them in (Oct 7, audit items 18 and 19): the hits you posted or are in
  // first, wherever they are (one far off no longer waits folded under "Further away"), then the
  // ones with a spot, then the full ones. Only the order: which hits show, and the map's count of
  // them, are worked out above as before.
  // Yours still being played, over an hour in, lead it until they are finished (useHitsStillOn): in the list, never in a count of open hits.
  const stillOn = useHitsStillOn();
  const { listedHits, listedFurther } = useMemo(() => {
    const { listed, further } = inListOrder({ near: openHits, further: furtherHits }, currentUserId);
    return { listedHits: stillOn.length ? [...stillOn.map((hit) => ({ hit, miles: undefined })), ...listed] : listed, listedFurther: further };
  }, [openHits, furtherHits, currentUserId, stillOn]);
  const [furtherOpen, setFurtherOpen] = useState(false);
  const [moreHitsOpen, setMoreHitsOpen] = useState(false);
  // Lessons among them (migration 290): yours this week, then coaches near you with a free time.
  const nearLessons = useNearLessons(youAt);
  const moreHits = Math.max(0, listedHits.length - HITS_SHOWN);
  // Which ones show is picked in that order (yours first), then they are laid out under their days.
  const { items: shownHits, starts: shownDays } = byDay(moreHitsOpen ? listedHits : listedHits.slice(0, HITS_SHOWN), (x) => x.hit);
  const { items: furtherShown, starts: furtherDays } = byDay(furtherOpen ? listedFurther : NO_HITS, (x) => x.hit);
  // The hit tips (Oct 7, audit item 3): one card in the list carries one, once it is in view, and
  // only while this page is on show with no tutorial or search over it (see HitCard's tip).
  // "On show" is asked by the tip itself (tipAt), not here: the address changes with every page
  // opened anywhere, and asking here redrew this whole tab each time, before that page could slide
  // in (Oct 10, owner: "the buttons like the settings. msg notifications, etc respond too slow").
  const justPosted = useJustPosted();
  // (Not on the iPhone's first page, HOME_FEED: there Open hits is a row deep in the activity, where a tip popping up reads as noise.)
  const hitTip = home ? null : hitTipCard(shownHits.map((x) => x.hit), currentUserId, justPosted, { teen: !!currentUser && notKnownAdult(currentUser), followingIds });
  // Never in the page's first moment after the app opens (OPEN_QUIET_MS): it arrives whole first.
  const openSettled = useOpenSettled();
  // Only once the page has rested a moment after any swipe (a section's or a tab's): a tip that
  // joins the list makes room for itself, and that must never land on the frames right after a swipe.
  // The card carrying the tip waits for that itself (restKey, usePaneRested), so a swipe anywhere
  // never redraws this whole tab. (Off to the side, on Discussions, its card is not in view, so it waits: see useOnScreen.)
  const hitTipReady = !previewSection && !tourOpen && !search && openSettled;
  // With nothing open, name a court only when the nearest one reads as public and is close: never just because it is nearest.
  const promptCourt = nearCourts.nearest && looksPublic(nearCourts.nearest.c.name) && nearCourts.nearest.miles <= 5 ? nearCourts.nearest.c : null;
  // "Near you" is one thing on this tab and on the map: people who shared a
  // spot within 30 miles of you (where the phone is, your own last spot, or
  // your profile's city), nearest first, never placed by a typed city.
  const nearFrom = detectedCoords ?? ownLastSpot ?? myCityAt ?? null;
  const nearPlayers = useMemo(() => {
    if (!nearFrom) return [];
    return users
      .filter((u) => u.id !== currentUserId && !blockedIds.includes(u.id))
      .flatMap((user) => { const seen = lastSeen[user.id]; if (!seen) return []; const miles = milesBetween(nearFrom, seen); return miles <= IN_TOWN_MILES ? [{ user, miles, seenAt: seen.seenAt, rough: isRoughSpot(seen) }] : []; })
      // In the order the distances read: a rough "~1 mi" never after "1.1 mi".
      .sort((a, b) => spotMilesKey(a.miles, a.rough) - spotMilesKey(b.miles, b.rough) || a.miles - b.miles);
  }, [users, lastSeen, currentUserId, blockedIds, nearFrom?.lat, nearFrom?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  // And, under them, the players whose own profile town is yours (Oct 27, owner: "Near me should show people
  // that have their location set in the area, like the city"): the same list as the map's Near me (nearMe,
  // migration 190), most recently active first, by their town only, never a spot or a distance. The server
  // says who (a teen never to a stranger). Not counted as anyone on the map: "You're early" still means no
  // friend checked in.
  const townPlayers = useTownPlayers(!pictureOnly); // (a picture of the page leaves Find Players out: nothing to ask)
  const townNear = useMemo(() => {
    const listed = new Set(nearPlayers.map((p) => p.user.id));
    return townPlayers.filter((t) => !listed.has(t.user.id));
  }, [nearPlayers, townPlayers]);
  const [nearOpen, setNearOpen] = useState(false);
  // "New on CourtSide": who joined in the last two weeks, newest first. With
  // the map's round 2 on the database (migration 63) the server decides who
  // (new_on_courtside): known adults (to a known adult), and anyone you
  // already follow; since migration 122 never a teen to an adult who does
  // not follow them, and never under 16. Before 63, the
  // phone works it out the old way: known adults and people you follow, so a
  // teen is never put in front of adult strangers with a one-tap Follow; a
  // teen viewer sees only the people they follow. Either way, nobody already
  // listed under Near you.
  const [newOpen, setNewOpen] = useState(false);
  const { loadNewOnCourtside } = actions;
  const usersIn = users.length > 0;
  useEffect(() => { if (currentUserId && usersIn && !(previewSection && tapFastOn())) void loadNewOnCourtside(); }, [previewSection, currentUserId, mapLive, usersIn, followingIds.length, loadNewOnCourtside]);
  const newPlayers = useMemo(() => {
    const near = new Set([...nearPlayers, ...townNear].map((p) => p.user.id));
    // Your own town first (Oct 5): in Boise, the newest player in Raleigh is not who to follow first.
    const townFirst = (list: typeof users) => [...list].sort((a, b) => Number(sameCity(b)) - Number(sameCity(a)));
    if (newOnCourtside) {
      const byId = new Map(users.map((u) => [u.id, u]));
      return townFirst(newOnCourtside.flatMap((r) => { const u = byId.get(r.userId); return u && !near.has(u.id) && !blockedIds.includes(u.id) ? [u] : []; }));
    }
    const viewerAdult = !!currentUser && !notKnownAdult(currentUser);
    const since = Date.now() - NEW_DAYS * 86_400_000;
    return townFirst(users
      .filter((u) => u.id !== currentUserId && !blockedIds.includes(u.id) && !near.has(u.id) && Date.parse(u.joinedAt) >= since)
      // (Since migration 64 nobody's age but your own reaches the phone: then only people you follow.)
      .filter((u) => followingIds.includes(u.id) || (viewerAdult && ageSaysAdult(u)))
      .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt)));
  }, [users, currentUser, currentUserId, blockedIds, followingIds, nearPlayers, townNear, newOnCourtside, ageSaysAdult, myCity]); // eslint-disable-line react-hooks/exhaustive-deps
  // Nobody new in your own town: the list says these are from other cities, rather than looking like your neighbours.
  const newElsewhere = !!myCity && newPlayers.length > 0 && !newPlayers.some(sameCity);
  // And with players near you already listed above, those from other cities wait behind one quiet link
  // (a second column of Follow buttons for strangers far away helps nobody). In an empty town they are
  // the only people there are, so they show in full.
  const [elsewhereOpen, setElsewhereOpen] = useState(false);
  const newTucked = newElsewhere && nearPlayers.length + townNear.length > 0 && !elsewhereOpen;
  // "Open to hit" (was "Who's up today"): from the map's own pins only (nobody is placed by
  // their profile's city), measured from the same spot as Near you below: where you are (the
  // phone's fix, or your own last spot), else your profile's city. With Location off the row
  // and Near you used to disagree (Oct 5): the row said nobody was up while Near you, a few
  // rows down, marked five people "open to hit".
  const ownSpot = detectedCoords ?? ownLastSpot;
  // Away from your own town: the name of the one you stand in (the map card asks for the same one, so they share the answer).
  const awayAt = ownSpot && myCityAt && milesBetween(ownSpot, myCityAt) > IN_TOWN_MILES ? ownSpot : null;
  const [townHere, setTownHere] = useState('');
  useEffect(() => {
    setTownHere('');
    if (!awayAt) return undefined;
    let on = true;
    void townNameAt(awayAt).then((name) => { if (on && name) setTownHere(name); });
    return () => { on = false; };
  }, [awayAt?.lat.toFixed(2), awayAt?.lng.toFixed(2)]); // eslint-disable-line react-hooks/exhaustive-deps
  const upToday = useUpToday({ users, lastSeen, me: currentUserId, from: nearFrom, blockedIds, myTown: (currentUser?.location ?? '').split(',')[0], myTownAt: myCityAt, townHere, friendsOnly: onTeenMap(currentUser, teenMap) || (!!currentUser && notKnownAdult(currentUser)) });
  // A teen (migration 78) has it too: only friends who follow each other with
  // them are in it, and only those friends see theirs. Under 16s too (migration 119), the same way.
  const teen = onTeenMap(currentUser, teenMap);
  // Their short notes (hit-note): asked for with each load of who is up, and when who is up changes.
  const upIds = upToday.map((u) => u.user.id).sort().join(',');
  const { loadHitNotes } = actions;
  useEffect(() => { if (currentUserId) void loadHitNotes(upIds ? upIds.split(',') : []); }, [upIds, lastSeen, currentUserId, loadHitNotes]);
  const showUpToday = !!currentUser && (!notKnownAdult(currentUser) || teen);
  const toggleOpen = useOpenToHitToggle();
  const upUntil = checkInMinute(lastSeen, currentUserId);
  // Nobody sharing a spot within 30 miles (once the spots have come down): the map fills up with the people you already play with.
  // Only somewhere we know: with no spot and no city, "early here" would be a guess.
  // Only for a known adult: a teen sees only friends who follow each other
  // with them (migration 78; before it, nobody), so an empty list says nothing
  // about the town for them.
  // City boards (migration 196; owner, Oct 28: "New rank city sessions is good"), admins first
  // (CITY_BOARD_FOR_EVERYONE): this month's board takes the invite card's place, fading into Open to hit,
  // while there is a board to show (on its way, or your city on it or waiting for players). Off, not open
  // to you, or not loaded: the page is exactly as before.
  const cityBoard = useCityBoard();
  // The iPhone's first page (HOME_FEED): People you may know as the activity's follow block, kept as it is between
  // unrelated draws, so the activity's rows are not all drawn again.
  const pymkCards = pymk?.cards;
  const pymkFollow = pymk?.follow;
  const pymkHide = pymk?.hide;
  const pymkClose = pymk?.close;
  const pymkLeft = pymk?.left;
  const homeFollow = useMemo(() => (home && pymkCards && pymkFollow && pymkHide && pymkClose && pymkLeft
    ? <View style={styles.homeFollow}><PeopleYouMayKnow model={{ cards: pymkCards, follow: pymkFollow, hide: pymkHide, close: pymkClose, left: pymkLeft }} inFeed={HOME_FEED} /></View>
    : null), [home, pymkCards, pymkFollow, pymkHide, pymkClose, pymkLeft, styles]);
  // Not now (or the x on its last person): the follow block folds shut in the activity, then goes (PeopleYouMayKnow).
  const homeFollowLeaving = !!pymk?.leaving;
  const homeFollowGone = pymk?.gone;
  // With every board city listed (the ones not ranked at 0), there is always a list; with your town it leads it,
  // even in a month with none ranked yet. With no town and none ranked, only an A to Z of zeros: "You're early" keeps its place.
  const boardShown = cityBoard.status === 'loading' || (cityBoard.status === 'ready' && (cityBoard.cities.length > 0 || !!cityBoard.board?.me.cityId));
  // (Nor while most of the players are still on their way, `restComing`: nobody near you yet is not nobody.)
  const early = (!boardShown || forced('early')) && !!currentUser && !notKnownAdult(currentUser) && !!nearFrom && (lastSeenLoaded || !isSupabaseConfigured) && !restComing && (nearPlayers.length === 0 || forced('early'));
  // Round 3 (owner, Oct 28: "fill the rest with more circles without the ring"): after who is up, your home
  // city's regulars (by the town on their profile, never where they are), as the server picked them for you.
  const homeCityId = boardShown ? cityBoard.board?.me.cityId ?? null : null;
  const homeCityName = homeCityId ? cityBoard.board?.me.cityName ?? null : null;
  const homePage = useCityPage(homeCityId, cityBoard.month).page;
  const upFill = useCityFill(homeCityId ? homePage : null, upToday.map((p) => p.user.id));
  // The same moment for a teen, or anyone not known to be an adult (Oct 5,
  // owner: "Do all"): no friend on their map yet, which for them says only
  // that their friends are not here yet. "Bring your friends" takes the
  // invite card's place: their link, carrying no court, and a friend found
  // by @handle. No city needed, and no rule about who sees whom changes.
  // A friend on the map is one anywhere (map_players sends friends who follow each other from
  // anywhere in the world, migration 98), not just within 30 miles, and needs no city of your own.
  const friendOnMap = Object.entries(lastSeen).some(([id, seen]) => id !== currentUserId && !!seen.mutual && !blockedIds.includes(id));
  const friendsEarly = !!currentUser && notKnownAdult(currentUser) && (lastSeenLoaded || !isSupabaseConfigured) && !restComing && nearPlayers.length === 0 && !friendOnMap;
  // The one thing this page leads with, for the tutorial's first tip to light (mapLead.ts).
  const lead: MapLead | null = early ? 'invite' : friendsEarly ? 'friends' : showUpToday ? (teen ? 'free-friends' : 'free') : null;
  useEffect(() => { if (!previewSection) setMapLead(lead); }, [lead, previewSection]);
  // A picture of this tab sliding in never stands in for the real one.
  const tourLead = useTourTarget('map-lead');
  const leadRef = previewSection ? undefined : tourLead;
  // A hit posted by a teen (or anyone not known to be an adult) reaches only their followers (hits/visible), so the prompt says so.
  const hitsForFriends = !!currentUser && notKnownAdult(currentUser);
  const myCityName = (currentUser?.location ?? '').split(',')[0].trim() || null;
  // headingTweaks 1C: the town the map card names, big in its middle (Cary in Cary), so Open to hit's line under it names
  // that town too and the screen never names two (null: the card has none yet; then the line's town as today).
  const [cardTown, setCardTown] = useState<string | null>(null);
  const lineTown = MAP_OLD_MIDDLE && cardTown ? cardTown : homeCityName ?? myCityName ?? undefined;
  // (And the row's title while your board city's regulars fill it, under a map naming another town: "Most active near
  // Cary", not "in Raleigh"; the "You're early" card names the map's town too.)
  const mapTownOther = MAP_OLD_MIDDLE && !!cardTown && !!homeCityName && cardTown.trim().toLowerCase() !== homeCityName.trim().toLowerCase();
  const homeFillTitle = homeCityName ? (mapTownOther ? `Most active near ${cardTown}` : `Most active in ${homeCityName}`) : undefined;
  // "You're early in …" names where "early" was judged from (nearFrom): your profile's
  // city when that is where you are (or all we know), else the big city you are near,
  // the way the map card names it; far from any the app knows, just "here".
  const earlyCity = useMemo(() => {
    const spot = detectedCoords ?? ownLastSpot;
    if (!spot || (myCityAt && milesBetween(spot, myCityAt) <= IN_TOWN_MILES)) return myCityName;
    const known = nearestPlace(spot.lat, spot.lng);
    return milesBetween(spot, known) <= IN_TOWN_MILES ? known.name.split(',')[0] : null;
  }, [detectedCoords, ownLastSpot, myCityAt, myCityName]);
  // The court the invite carries (useInviteCourt, shared with the first-move
  // page): one you follow in town, else a public one near you. Never for a teen.
  const inviteCourt = useInviteCourt(youAt, nearCourts);
  // Joined through a link that carried a court: its page, once, as soon as you are in.
  useEffect(() => {
    if (previewSection || !currentUserId || !onboardingComplete) return;
    let on = true;
    void takeInviteCourt().then((court) => { if (on && court) openCourt(court); });
    return () => { on = false; };
  }, [previewSection, currentUserId, onboardingComplete]);
  const followRow = (id: string) => {
    const who = byId(users).get(id);
    if (who && followingIds.includes(id)) confirmUnfollow(who, () => actions.toggleFollow(id));
    else actions.toggleFollow(id);
  };
  // Typing two letters or more finds courts too, above the players.
  const courtMatches = useCourtSearch(search.trim().startsWith('@') ? '' : search, youAt, nearCourts.all, 4);
  // And places (a city, a neighbourhood, an address, a park), leaning toward
  // your town (only ever a rough area is sent): a tap opens the full map
  // there, with that place's courts listed best first.
  // Held while the next letter's answer comes, so Places never empties and fills again on every letter (Oct 22 sweep, item 6).
  const placeSearch = usePlaceSearch(search, youAt, 3, { hold: true });
  const placeMatches = useMemo(() => {
    // A place that is one of the courts listed is already there, as the court.
    const courtNames = new Set(courtMatches.map(({ c }) => plain(labelOf(c))));
    return placeSearch.places.filter((p) => !courtNames.has(plain(p.title)));
  }, [placeSearch.places, courtMatches]);
  const openPlace = (p: FoundPlace) => {
    handPlace(p);
    router.push({ pathname: '/map', params: { place: '1' } });
  };
  // CourtSide's own pages, when that is what was meant ("username", "dark mode"): under the players, over the courts.
  const appPages = useAppPages(search);
  const appPagesPanel = appPages.length ? (
    <>
      <View style={styles.playersHead}><Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.playersTitle}>In the app</Text></View>
      <AppPageRows pages={appPages} />
    </>
  ) : null;
  const searchWords = useMemo(() => plain(search).split(' ').filter(Boolean), [search]);
  // Android's Back on the page the app opens on: out of a search first (the
  // keyboard goes on the first Back by itself, the search on the next, as
  // Cancel does), then the sort menu (Discussions' own), then from Discussions to Find Players.
  // Only then does it leave the app. Not for a picture of this tab sliding in.
  useAndroidBack(() => {
    if (typedSearch || searching) { cancelSearch(); return true; }
    if (section !== 'players') { setSection('players'); return true; }
    return false;
  }, !previewSection);
  // The simulator's proof (simDriver, demo builds only): "scroll y=400" scrolls Find Players, for pictures below the map;
  // "scroll y=400&animated=1" glides there. Never from a picture of this tab (a second copy would take the command).
  useEffect(() => (previewSection ? undefined : simAction('scroll', (q) => { playersRef.current?.scrollTo({ y: pageTop + (Number(q.y) || 0), animated: q.animated === '1' }); })), [pageTop, previewSection]);
  // The iPhone's Community map (COMMUNITY_MAP_LOOK 'overlay', never the website): the map from under the search box down to
  // the screen's foot, under the bottom bar, and Open to hit on its lower part just clear of the bar. While the card asks
  // for a city instead (no map), Open to hit stays in its usual place under it.
  const [mapCityless, setMapCityless] = useState(false);
  // "You're early" / "Bring your friends" sits right under the map so its button shows without scrolling, and the
  // tutorial's first tip lights it (Oct 5): while it is up, the map keeps today's card height and stops above the bar.
  const mapShort = early || friendsEarly;
  const tallMap = useTallMap(MAP_OVERLAY && !HOME_FEED && !!currentUser && !mapShort);
  const barTop = useBarTop();
  // The iPhone's first page (HOME_FEED): Open to hit is never over the map, but the page's first row right under it,
  // whatever the card shows (Apple 5.1.2(i): see communityMapLook).
  const stripOn = MAP_OVERLAY && showUpToday && (HOME_FEED || !mapCityless);
  // The iPhone's first page (HOME_FEED): a tall map (Nov 28, owner: "that map should be larger, its more like a square"),
  // from under the search box down to Open to hit, which sits just above the bar; the activity starts below the first
  // screen (useHomeMap). Never under the card's own height ("The map should still be large though"). Each part
  // measured on its own: Open to hit's rows (never "You're at <court>?" over them, which comes and goes: the map never
  // changes height for it), the whole strip, and what else sits under it in the head ("You're early"…, with its gap).
  // While "You're early" / "Bring your friends" is up, that card's button is what must show: the map and Open to hit
  // then take the card's height together, as the map with Open to hit over its foot did, so the card sits where it did.
  const [homeStripH, setHomeStripH] = useState(0);
  const [homeRowsH, setHomeRowsH] = useState(0);
  const [homeUnder, setHomeUnder] = useState(0);
  // Community as ONE page (DISCOVER, communityMapLook's APP_LAYOUT 'discover'; Nov 29, owner, of A Peek / B Sheet / C
  // Heading: "heading is best, ship heading"): no "Find Players | Discussions" row; under the header the search box, the
  // map as large as it can be (from under the box down to Open to hit: "The map should still be large though"), Open to
  // hit under it ("Under the map is fine": never a stranger's face over the map, Apple 5.1.2(i)), and just above the bar
  // a plain "Friends' activity" heading (FeedHeading: the first friends' faces and the newest one's line, so it is never
  // missed). The page scrolls as any page does (no sheet), and the activity comes up under the heading; a tap on the
  // heading brings it up too (openActivity). The heading's room with its gap above it, measured: the map leaves it room
  // above the bar. (Kept as it was while a search lays the heading aside, so the map never changes height for that.)
  // Here the map makes room for Open to hit's strip, never "You're at <court>? Light it up" over it (Dec 19: the map keeps
  // its full size; the row takes its own room, what is under it gliding down: stripRest). And no gap above the bar: the
  // heading's own padding is its gap, as in the picture.
  const headingWanted = DISCOVER && !!currentUser && !isGuest;
  // The heading's own height, measured; its room is that and the column's gap above it (none under a calm Open to hit
  // with nothing between it and the activity, OPEN_TO_HIT_POLISH: that room is Open to hit's own padding there).
  const [headingH, setHeadingH] = useState(0);
  // Under the map and Open to hit, in the head: "You're at <court>?" (when Open to hit is not there to carry it), "You're
  // early" or "Bring your friends". Gone (and not mid-search): nothing under.
  // "Add a photo to <session>" (features/posts/AddPhotoPrompt; Dec 18, owner): your newest session of the last three days
  // with no photo or clip, right under the map, so it is on the first screen as the app opens. Gone once it has one, or
  // with its (x). It takes its own room in the page, never the map's (Dec 19, owner: "The add photo thing shouldn't make
  // the map smaller"): not part of what is measured under it here, so the map, Open to hit and its calm foot are exactly
  // as they are without it, and the activity under it glides down to make the room (AddPhotoCard).
  const photoAsk = useAddPhotoPrompt();
  const homeUnderWanted = HOME_FEED && ((!!currentUser && !stripOn) || early || friendsEarly);
  const homeUnderOn = homeUnderWanted && !search;
  // The search box lying on the map (SEARCH_ON_MAP): its height, measured, is how far up the map reaches under it.
  const [searchH, setSearchH] = useState(SEARCH_BOX_H);
  const searchOnMap = DISCOVER && TOP_TIGHT_ON && !!currentUser && !isGuest;
  // While you search there, the map stays put behind frosted glass, the results on faintly see-through panels over it
  // (Dec 28, owner: "make it kinda like Liquid Glass when you search so you can see faint background").
  const frosted = searchOnMap && !!search;
  // headingTweaks OPEN_TO_HIT_POLISH: Open to hit's foot as one ground from the map's edge straight into the first photo
  // (with no "Friends' activity" row, HEADING_NONE, and nothing else, "You're early"…, between it and the activity; with
  // one there, all of it exactly as before): its own even room (CALM_STRIP_PAD), no column gap under it, and the first row
  // flush under it, its band out of sight (leadFlush). The first photo's place by the bar is today's to the point (the
  // heading's room gives back the band, which the strip's room and the map share: CALM_STRIP_PAD). (Not changed by a
  // search: the map keeps its size under it.)
  const calmFoot = OPEN_TO_HIT_CALM && HEADING_NONE && stripOn && !homeUnderWanted;
  const footGap = calmFoot ? 0 : HEAD_GAP;
  const headingRoom = headingH > 0 ? headingH + footGap - (calmFoot ? GALLERY.band : 0) : 0;
  // Open to hit's strip as the map makes room for it: its rows and its own padding, never "You're at <court>? Light it
  // up" over them (Dec 19, owner: "Light it up thing under map needs to have /impeccable"; the map keeps its full size,
  // as for "Add a photo to…"): the row takes its own room in the page, the rows under it gliding down (AtCourtPrompt).
  // With no row there, exactly the strip as measured.
  const stripPad = calmFoot ? CALM_STRIP_PAD : HOME_STRIP_PAD;
  const stripRest = homeRowsH + stripPad.top + stripPad.bottom;
  const homeMap = useHomeMap(HOME_FEED && !!currentUser, {
    rows: !stripOn ? 0 : DISCOVER ? stripRest : homeRowsH + HOME_STRIP_PAD.top + HOME_STRIP_PAD.bottom,
    strip: stripOn ? stripRest : 0,
    stripKnown: (!stripOn || (homeStripH > 0 && homeRowsH > 0)) && (!headingWanted || headingRoom > 0),
    under: homeUnder,
    short: mapShort,
    still: !!search,
    // (headingTweaks TOP_TIGHT: the room under the title is the header's, the pane leaving none above the search box.)
    paneTop: HOME_PANE_TOP,
    // (headingTweaks 3B: the map HEADING_PEEK shorter, its least height too, so on every iPhone the first activity's face
    // and name show above the bar on the first screen.)
    ...(DISCOVER ? { heading: (calmFoot ? 0 : headingRoom) + (HEADING_PEEK_ON ? HEADING_PEEK : 0), least: HEADING_MAP_MIN - (HEADING_PEEK_ON ? HEADING_PEEK : 0), barGap: 0 } : null),
  });
  useEffect(() => { if (HOME_FEED && !homeUnderOn && !search) setHomeUnder(0); }, [homeUnderOn, search]);
  // Under the heading, down to the screen's foot (the bar's room, less the column's own gap): the page's own ground, so
  // the activity starts at the screen's foot and its first card's words are never cut by the glass bar. Where it ends is
  // where the activity starts in the page (`feedTop`, from the column's top).
  // (headingTweaks 3A, Nov 30, owner: "too much gap before the photos activity start showing": none. Scrolled, that
  // ground was an empty band the bar's height between the heading and the first activity; now the activity starts right
  // under the heading, the column's own gap between, and at rest the first activity simply sits under the glass bar.)
  // (headingTweaks 2C: no heading, and so no band either: the activity starts right under Open to hit.)
  const headingFoot = HEADING_NO_GAP || HEADING_NONE ? 0 : Math.max(0, barTop - HEAD_GAP);
  const [feedTop, setFeedTop] = useState(0);
  const feedTopRef = useRef(0);
  // Kept at once (openActivity reads it), told to the page only once it has stayed put a moment: while a card above it
  // folds in or out (AddPhotoCard) it moves every frame, and the page is not drawn again for each of them.
  const feedTopT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noteFeedTop = useCallback((at: number) => {
    if (at <= 0 || at === feedTopRef.current) return;
    const first = feedTopRef.current <= 0;
    feedTopRef.current = at;
    if (feedTopT.current) clearTimeout(feedTopT.current);
    if (first) { feedTopT.current = null; setFeedTop(at); return; }
    feedTopT.current = setTimeout(() => { feedTopT.current = null; setFeedTop(feedTopRef.current); }, FEED_TOP_SETTLE_MS);
  }, []);
  useEffect(() => () => { if (feedTopT.current) clearTimeout(feedTopT.current); }, []);
  // The activity brought up: the page scrolled so it starts at the page's top, under the header (the heading's tap; a
  // page that asked before coming here, activityAsk, jumps there).
  const openActivity = useCallback((animated = true) => {
    const at = feedTopRef.current;
    if (at > 0) playersRef.current?.scrollTo({ y: pageTop + HOME_PANE_TOP + at, animated });
  }, [pageTop]);
  // Never mid-search (the heading and the activity are laid aside, and the results would only scroll): the ask waits until
  // the search is done and the heading is back.
  useEffect(() => {
    if (!headingWanted || previewSection || search || feedTop <= 0) return undefined;
    return subscribeActivityAsk(() => { takeActivityAsk(); openActivity(false); });
  }, [headingWanted, previewSection, search, feedTop, openActivity]);
  // A drag that starts on the map never opens the full map, only a tap does (Nov 28's simulator fix, kept): what the
  // finger did on the map, for its card's tap to ask (NearbyMap `tapOk`): when it landed and lifted, and whether it moved
  // past the touch slop or something else took it (the page's scroll, a tab swipe). Read from the touches only, never
  // taking them: the page scrolls from the map as from anywhere else.
  const mapTouch = useRef({ x: 0, y: 0, down: 0, up: 0, moved: false });
  const mapTouches = DISCOVER ? {
    onTouchStart: (e: GestureResponderEvent) => { const { pageX, pageY } = e.nativeEvent; mapTouch.current = { x: pageX, y: pageY, down: Date.now(), up: 0, moved: false }; },
    onTouchMove: (e: GestureResponderEvent) => {
      const t = mapTouch.current;
      if (t.moved) return;
      const { pageX, pageY } = e.nativeEvent;
      if (Math.abs(pageX - t.x) >= 10 || Math.abs(pageY - t.y) > 8) t.moved = true;
    },
    onTouchEnd: () => { mapTouch.current.up = Date.now(); },
    onTouchCancel: () => { mapTouch.current.up = Date.now(); mapTouch.current.moved = true; },
  } : null;
  // The map's tap, asked as the finger lifts: only a tap (not moved, and lifted within MAP_TAP_MS) opens the full map.
  const mapTapOk = useCallback(() => {
    const d = mapTouch.current;
    return !d.moved && (d.up || Date.now()) - d.down < MAP_TAP_MS;
  }, []);
  // The simulator's proof (demo builds only): "activity" taps the heading; "homeinfo" logs the page's numbers.
  useEffect(() => {
    if (!SIM_DRIVER || !headingWanted || previewSection) return undefined;
    const off = [
      simAction('activity', (q) => openActivity(q.animated !== '0')),
      simAction('homeinfo', () => simLog(`[home] map ${homeMap.height} rows ${homeRowsH} strip ${homeStripH} under ${homeUnder} heading ${headingRoom} foot ${headingFoot} feedTop ${feedTop} barTop ${barTop} y ${Math.round(playersY.value)}`)),
    ];
    return () => off.forEach((f) => f());
  }, [headingWanted, previewSection, openActivity, homeMap.height, homeRowsH, homeStripH, homeUnder, headingRoom, headingFoot, feedTop, barTop, playersY]);
  // How tall what lies on the map's foot is (Open to hit's rows, with "You're at <court>? Light it up" above them while it
  // is up); its panel adds its padding and, when the map runs under the bar, the bar's room under them.
  const [stripRows, setStripRows] = useState(0);
  const stripFoot = (mapShort ? 0 : barTop) + spacing.sm;
  // How much of the map's foot is covered: Open to hit and the bar, or the bar alone (nothing while the map stops above it).
  // (Nothing on the iPhone's first page, HOME_FEED: the map stops above Open to hit, which stops above the activity.)
  const mapCover = !MAP_OVERLAY || HOME_FEED ? 0 : stripOn && stripRows ? STRIP_TOP + stripRows + stripFoot : mapShort ? 0 : barTop;

  // Where to play: the courts you follow, with what is new at each, then the others in town, each a tap from its page.
  // Each with its place in the first showing's stagger (FirstReveal), which depends on what comes first.
  // Keyed, so open hits coming or going moves them in the list rather than building them again.
  const yourCourts = (order: number) => <YourCourts key="your-courts" from={youAt} revealOrder={order} />;
  const peekLook = usePeekLook();
  const courtsBlock = (order: number) => <CourtsNear key="courts-near" center={youAt} revealOrder={order} foldGap={16} pictures={!previewSection} />;
  // Your courts and Courts near you sit above Open hits in a quiet area and under them once there are
  // hits. When that changes (the last hit called off, the first one posted), they fold shut in one place
  // as they unfold in the other, rather than the whole page jumping (Oct 22 sweep, item 7).
  // (A search takes them down at once, as it does the rest of the page, so nothing folds above the results.)
  const courtsAt = (above: boolean) => (search ? null :
    <Fold key={above ? 'courts-above' : 'courts-below'} open={above ? !openHits.length : !!openHits.length} gap={16}>
      <View style={styles.courtsPair}>{yourCourts(above ? 1 : 2)}{courtsBlock(above ? 2 : 3)}</View>
    </Fold>
  );
  // Open to hit on the iPhone's Community map (MAP_OVERLAY): the same row, small (UpToday compact: first names, no distances),
  // along the map's lower part on the map controls' one fixed see-through fill (MapGlass, dense for words: never live glass,
  // never faded), its top corners rounded as the pills are, down under the bar; no hairline, no shadow. A list over the map,
  // never pins or places on it. "You're at <court>? Light it up" (AT_COURT_PROMPT) comes on the same panel, above the title,
  // so it shows without scrolling as it did under the card.
  const mapStrip = stripOn && currentUser && !HOME_FEED ? (
    <View style={[styles.mapStrip, { paddingBottom: stripFoot }]}>
      <MapGlass radius={0} dense style={styles.mapStripFill} />
      <View collapsable={false} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== stripRows) setStripRows(h); }}>
        <AtCourtPrompt onMap active={!previewSection || section === 'players'} />
        <View collapsable={false}>
          <UpToday compact ringRef={early || friendsEarly ? undefined : leadRef} me={currentUser} people={upToday} fill={upFill} fillTitle={homeCityName ? `Most active in ${homeCityName}` : undefined} teen={teen} locationOn={location.locationOn} checkedIn={checkIn.on} checkedInUntil={upUntil} onCheckOut={checkIn.on ? checkIn.press : undefined} finding={location.locationOn && !ownSpot} onLocation={ownSpot || location.locationOn ? undefined : location.toggle} onCheckIn={checkIn.on ? undefined : checkIn.press} onToggle={toggleOpen} />
        </View>
      </View>
    </View>
  ) : null;
  // The iPhone's first page (HOME_FEED): Open to hit as the page's first row, right under the map (never over it: Apple
  // 5.1.2(i)), on the page's own ground, edge to edge as the map is, the map's hairline between. The same small row as
  // over the map, faces and first names, the line beside its title carrying the town ("5 free in Los Angeles":
  // belowMap); "You're at <court>? Light it up" at its top. Its height is measured on its own.
  const homeStrip = HOME_FEED && stripOn && currentUser ? (
    <View collapsable={false} style={[styles.homeStrip, calmFoot && styles.homeStripCalm]} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== homeStripH) setHomeStripH(h); }}>
      <AtCourtPrompt onMap active={!previewSection || section === 'players'} />
      <View collapsable={false} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== homeRowsH) setHomeRowsH(h); }}>
        {/* (headingTweaks 2B: the first FEWER_FACES faces after yours, then "+N more".) */}
        <UpToday compact belowMap ringRef={early || friendsEarly ? undefined : leadRef} calm={OPEN_TO_HIT_CALM} saysPlayers={DISCOVER} cap={HEADING_FEWER_FACES ? FEWER_FACES : undefined} town={lineTown} townIsMap={MAP_OLD_MIDDLE && !!cardTown} me={currentUser} people={upToday} fill={upFill} fillTitle={homeFillTitle} teen={teen} locationOn={location.locationOn} checkedIn={checkIn.on} checkedInUntil={upUntil} onCheckOut={checkIn.on ? checkIn.press : undefined} finding={location.locationOn && !ownSpot} onLocation={ownSpot || location.locationOn ? undefined : location.toggle} onCheckIn={checkIn.on ? undefined : checkIn.press} onToggle={toggleOpen} />
      </View>
    </View>
  ) : null;
  // Hits: someone wants a game, yours first, then near you. Posting one is right here.
  const allCoaches = nearLessons.length > LESSONS_SHOWN ? (
    <Pressable accessibilityRole="link" onPress={() => router.push('/coaches')} hitSlop={FURTHER_SLOP} style={({ pressed }) => [styles.further, pressed && { opacity: PRESS_DIM }]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.furtherText}>See all coaches</Text>
    </Pressable>
  ) : null;
  const hitsSection = () => (
    <View style={styles.hits}>
      <View style={styles.hitsHead}>
        <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.playersTitle}>Open hits</Text>
        {/* Nothing open: the section says so in one muted line under its title, the way a section opens. */}
        {listedHits.length ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersBody}>{hitsForFriends && !listedFurther.length ? 'None from your friends yet.' : 'None at courts near you yet.'}</Text>}
      </View>
      {/* The way to post one (Oct 7): a field at the top of the list, not a small link beside
          the title. With nothing open and a public court close by, it starts the hit at that
          court; then the note under it says what happens next ("Pick a time" when the court
          is already picked). "Schedule a hit" (Dec 16, owner: "Schedule a hit"), for a screen reader: a post
          elsewhere is a photo or clip. */}
      {(() => {
        const court = !listedHits.length ? promptCourt : null;
        const who = hitsForFriends ? 'Friends who follow you back' : 'Players';
        return (
          <PostHitField
            label={court ? `Play at ${labelOf(court)}?` : 'Schedule a hit'}
            accessibilityLabel={court ? `Schedule a hit at ${labelOf(court)}` : 'Schedule a hit'}
            onPress={() => (court ? playHere({ id: court.id, name: labelOf(court), lat: court.lat, lng: court.lng }) : router.push('/hit-request/new'))}
            note={listedHits.length || LESS_AI ? null : `${court ? 'Pick a time' : 'Schedule a time and place'}. ${who} can tap I’m in, and you get a chat to sort out the rest.`}
          />
        );
      })()}
      {/* Cards fold in and out (a hit posted or called off, More open hits) and the rest glide (Oct 22 sweep, item 7). */}
      <FoldList items={shownHits} keyOf={hitKey} gap={spacing.md} render={({ hit, miles }) => (
        <View style={styles.hitUnderDay}>
          <DayHeading day={shownDays.get(hit.id)} />
          <HitCard hit={hit} miles={miles} underDay {...(hitTip?.hitId === hit.id ? { tip: hitTip.tip, tipReady: hitTipReady, tipAt: '/discuss', restKey: section } : {})} />
        </View>
      )} />
      {moreHits ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: moreHitsOpen }} onPress={() => setMoreHitsOpen((o) => !o)} hitSlop={FURTHER_SLOP} style={({ pressed }) => [styles.further, MORE_HITS_HIT, pressed && { opacity: PRESS_DIM }]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.furtherText}>{moreHitsOpen ? 'Fewer open hits' : `More open hits (${moreHits})`}</Text>
          <Ionicons name={moreHitsOpen ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textMuted} />
        </Pressable>
      ) : null}
      {listedFurther.length ? (
        <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: furtherOpen }} onPress={() => setFurtherOpen((o) => !o)} hitSlop={FURTHER_SLOP} style={({ pressed }) => [styles.further, FURTHER_HIT, pressed && { opacity: PRESS_DIM }]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.furtherText}>Further away ({listedFurther.length})</Text>
            <Ionicons name={furtherOpen ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textMuted} />
          </Pressable>
          <FoldList items={furtherShown} keyOf={hitKey} gap={spacing.md} render={({ hit, miles }) => (
            <View style={styles.hitUnderDay}>
              <DayHeading day={furtherDays.get(hit.id)} />
              <HitCard hit={hit} miles={miles} underDay />
            </View>
          )} />
        </>
      ) : null}
      {nearLessons.length ? (
        <View style={styles.lessons}>
          <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.lessonsTitle}>Lessons with a coach</Text>
          {nearLessons.slice(0, LESSONS_SHOWN).map((l) => <LessonCard key={l.key} open={l.open} lesson={l.lesson} miles={l.miles} />)}
          {allCoaches}
        </View>
      ) : null}
    </View>
  );
  // The iPhone's first page (HOME_FEED): Open hits as one row among the activity, read the way its rows read: the first
  // two hits on hairlines (not cards inside a section inside a feed), then one full-width row that opens the rest in
  // place (the ones further away after them, under a small label). No "Schedule a hit" box here: Up to hit on the
  // map and the bar's + already post one. With no hit anywhere the row is left out.
  const [homeHitsOpen, setHomeHitsOpen] = useState(false);
  // Show fewer sits under every hit there is: the page goes back up to the section's heading first, and the hits fold
  // away under it there. Folded where you stood, the shorter page left you somewhere far down the activity.
  const homeHitsRef = useRef<View>(null);
  const onePageRef = useRef<View>(null);
  const homeHitsBack = useRef<ReturnType<typeof setInterval> | null>(null);
  const insets = useSafeAreaInsets();
  useEffect(() => () => { if (homeHitsBack.current) clearInterval(homeHitsBack.current); }, []);
  const toggleHomeHits = () => {
    if (!homeHitsOpen) { setHomeHitsOpen(true); return; }
    if (homeHitsBack.current) return;
    // Under the round buttons on a phone, or under the page's own header on a computer, whichever is lower.
    const from = (top: number) => homeHitsRef.current?.measureInWindow((_x, y) => {
      const to = Math.max(0, playersY.value + y - Math.max(insets.top + FLOATING_TOP, top + spacing.sm));
      if (to >= playersY.value) { setHomeHitsOpen(false); return; }
      playersRef.current?.scrollTo({ y: to, animated: true });
      let looks = 0;
      homeHitsBack.current = setInterval(() => {
        if (playersY.value > to + 2 && ++looks < 20) return;
        if (homeHitsBack.current) clearInterval(homeHitsBack.current);
        homeHitsBack.current = null;
        setHomeHitsOpen(false);
      }, 50);
    });
    if (onePageRef.current) onePageRef.current.measureInWindow((_x, top) => from(top));
    else from(0);
  };
  const homeHitsRow = () => {
    // Yours under a title of their own, over everyone else's: a hit you're in is a plan, not one still open to you.
    const { items: mineHits, starts: mineDays } = byDay(listedHits.filter((x) => leadsList(x.hit, currentUserId)), (x) => x.hit);
    const others = listedHits.filter((x) => !leadsList(x.hit, currentUserId));
    const { items: near, starts: nearDays } = byDay(homeHitsOpen ? others : others.slice(0, HOME_HITS_SHOWN), (x) => x.hit);
    // None near you: the first two further away (Dec 14: all of them, up to 100 miles off, had filled the page).
    const { items: far, starts: farDays } = byDay(homeHitsOpen ? listedFurther : others.length ? NO_HITS : listedFurther.slice(0, HOME_HITS_SHOWN), (x) => x.hit);
    const rest = others.length - near.length + listedFurther.length - far.length;
    const label = homeHitsOpen ? 'Show fewer' : others.length > HOME_HITS_SHOWN ? `See all ${others.length} open hits` : others.length ? `See ${listedFurther.length} further away` : `See all ${listedFurther.length} further away`;
    // Who is in the hits behind the row (their posters and who joined), so it shows people, not just a number (Dec 25, owner:
    // "find a way to show the people in more"). Never you, nor anyone blocked either way.
    const behind = homeHitsOpen ? [] : [...others.slice(near.length), ...listedFurther.slice(far.length)];
    const inThem = [...new Set(behind.flatMap(({ hit }) => [hit.authorId, ...hit.joinedIds]))]
      .filter((id) => id !== currentUserId && !blockedIds.includes(id) && !blockedMeIds.includes(id))
      .flatMap((id) => { const u = byId(users).get(id); return u ? [u] : []; });
    const firsts = inThem.slice(0, 2).map((u) => u.name.split(' ')[0]);
    const more = inThem.length - firsts.length;
    const whoPlays = !inThem.length ? null : more ? `${firsts.join(', ')} and ${more} more` : firsts.join(' and ');
    const line = (i: number) => [styles.homeHit, i > 0 && styles.homeHitLine];
    const lessonsRow = nearLessons.length ? (
      <View style={others.length || listedFurther.length ? styles.homeLessons : undefined}>
        <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.homeRowTitle}>Lessons with a coach</Text>
        <View style={styles.homeHits}>{nearLessons.slice(0, LESSONS_SHOWN).map((l, i) => <View key={l.key} style={line(i)}><LessonCard flat open={l.open} lesson={l.lesson} miles={l.miles} /></View>)}</View>
        {allCoaches}
      </View>
    ) : null;
    // No hit anywhere, only lessons: they are the row.
    if (!mineHits.length && !others.length && !listedFurther.length) return lessonsRow;
    return (
      <View ref={homeHitsRef} collapsable={false}>
        {mineHits.length ? (
          <View style={styles.homeMine}>
            <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.homeRowTitle}>Your hits</Text>
            <View style={styles.homeHits}><FoldList items={mineHits} keyOf={hitKey} render={({ hit, miles }, i) => <View style={line(i)}><DayHeading day={mineDays.get(hit.id)} style={styles.homeDay} /><HitCard flat underDay hit={hit} miles={miles} /></View>} /></View>
          </View>
        ) : null}
        {others.length || listedFurther.length ? <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.homeRowTitle}>Open hits</Text> : null}
        {/* The rest fold in and out under the first two, rather than the page jumping to its new length. */}
        <View style={styles.homeHits}>
          <FoldList items={near} keyOf={hitKey} render={({ hit, miles }, i) => <View style={line(i)}><DayHeading day={nearDays.get(hit.id)} style={styles.homeDay} /><HitCard flat underDay hit={hit} miles={miles} /></View>} />
          <Fold open={far.length > 0} appear={homeHitsOpen}><Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.homeFurther, near.length > 0 && styles.homeHitLine]}>Further away</Text></Fold>
          <FoldList items={far} keyOf={hitKey} render={({ hit, miles }, i) => <View style={line(i)}><DayHeading day={farDays.get(hit.id)} style={styles.homeDay} /><HitCard flat underDay hit={hit} miles={miles} /></View>} />
        </View>
        {rest > 0 || homeHitsOpen ? (
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: homeHitsOpen }} onPress={toggleHomeHits} style={({ pressed }) => [styles.homeMore, homeHitsOpen && styles.homeFewer, pressed && styles.playerPressed]}>
            {inThem.length ? (
              <View style={styles.homeMoreFaces}>
                {inThem.slice(0, 3).map((u, i) => <View key={u.id} style={{ marginLeft: i ? -12 : 0, zIndex: 3 - i }}><Avatar grey name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={40} style={styles.homeMoreFace} /></View>)}
              </View>
            ) : null}
            <View style={homeHitsOpen ? undefined : styles.homeMoreWords}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.homeMoreText, homeHitsOpen && styles.homeFewerText]}>{label}</Text>
              {whoPlays ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.homeMoreWho} numberOfLines={1}>{whoPlays}</Text> : null}
            </View>
            <Ionicons name={homeHitsOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
          </Pressable>
        ) : null}
        {lessonsRow}
      </View>
    );
  };
  // Near you: friends checked in within 30 miles (only friends since migration 189), with how far, then the players
  // whose profile town is yours (migration 190), by their town only: the same "near" as the map's Near me.
  const nearSection = () => (
    <View>
      <View style={styles.playersHead}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersTitle}>Near you</Text>
        {LESS_AI ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersBody}>{townNear.length && myCityName ? (nearPlayers.length ? `Friends up to hit, and players in ${myCityName}` : `Players in ${myCityName}`) : 'Friends up to hit within 30 miles'}</Text>}
      </View>
      {nearPlayers.map(({ user, miles, seenAt, rough }, index) => (
        <Pressable key={user.id} accessibilityRole="link" accessibilityLabel={`${user.name}, ${formatSpotMiles(miles, rough)}, open profile`} onPress={() => router.push(`/user/${user.id}`)} style={({ pressed }) => [styles.player, pressed && styles.playerPressed]}>
          <HoldFace nested onPress={() => router.push(`/user/${user.id}`)}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={52} ring={user.isCoach} /></HoldFace>
          <View style={[styles.playerBody, styles.playerFollowBody, index > 0 && styles.playerLine]}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <View style={styles.playerTop}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerName} numberOfLines={1}>{user.name}</Text><OfficialCheck userId={user.id} size={14} style={{ marginLeft: -4 }} /><LevelPill profile={user.profile} userId={user.id} small /></View>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerMeta} numberOfLines={1}>{[formatSpotMiles(miles, rough), seenAt ? agoLabel(seenAt) : null, isOpenToHitNow(user) ? 'up to hit' : null].filter(Boolean).join(' · ')}</Text>
            </View>
            <FollowPill small soft={LESS_AI_ROUND2} following={followingIds.includes(user.id)} userId={user.id} onPress={() => followRow(user.id)} name={user.name.split(' ')[0]} />
          </View>
        </Pressable>
      ))}
      {/* In your town by their profile: the town where a friend's row says how far; Show all unfolds the rest. */}
      <FoldList items={nearOpen ? townNear : townNear.slice(0, NEW_SHOWN)} keyOf={townRowKey} render={({ user, town }, index) => (
        <Pressable accessibilityRole="link" accessibilityLabel={`${user.name}, ${town}, open profile`} onPress={() => router.push(`/user/${user.id}`)} style={({ pressed }) => [styles.player, pressed && styles.playerPressed]}>
          <HoldFace nested onPress={() => router.push(`/user/${user.id}`)}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={52} ring={user.isCoach} /></HoldFace>
          <View style={[styles.playerBody, styles.playerFollowBody, (index > 0 || nearPlayers.length > 0) && styles.playerLine]}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <View style={styles.playerTop}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerName} numberOfLines={1}>{user.name}</Text><OfficialCheck userId={user.id} size={14} style={{ marginLeft: -4 }} /><LevelPill profile={user.profile} userId={user.id} small /></View>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerMeta} numberOfLines={1}>{[town, isOpenToHitNow(user) ? 'up to hit' : null].filter(Boolean).join(' · ')}</Text>
            </View>
            <FollowPill small soft={LESS_AI_ROUND2} following={followingIds.includes(user.id)} userId={user.id} onPress={() => followRow(user.id)} name={user.name.split(' ')[0]} />
          </View>
        </Pressable>
      )} />
      {townNear.length > NEW_SHOWN ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: nearOpen }} onPress={() => setNearOpen((o) => !o)} hitSlop={FURTHER_SLOP} style={({ pressed }) => [styles.further, SHOW_ALL_HIT, pressed && { opacity: PRESS_DIM }]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.furtherText}>{nearOpen ? 'Fewer' : `Show all (${townNear.length})`}</Text>
          <Ionicons name={nearOpen ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
  // New on CourtSide: who joined in the last two weeks (adults, and people you already follow), with Follow in one tap.
  // New players in other cities: the link folds away as the list unfolds in its place (Oct 22 sweep, item 7).
  const newSection = () => (
    <>
      <Fold open={newPlayers.length > 0 && newTucked} gap={16}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: false }} onPress={() => setElsewhereOpen(true)} hitSlop={FURTHER_SLOP} style={({ pressed }) => [styles.further, ELSEWHERE_HIT, pressed && { opacity: PRESS_DIM }]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.furtherText}>New players in other cities</Text>
          <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
        </Pressable>
      </Fold>
      <Fold open={newPlayers.length > 0 && !newTucked} gap={16}>
        <View>
          <View style={styles.playersHead}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersTitle}>New on CourtSide</Text>
            {LESS_AI && !newElsewhere ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersBody}>{newElsewhere ? (LESS_AI ? 'In other cities' : 'Joined in the last two weeks, in other cities') : 'Joined in the last two weeks'}</Text>}
          </View>
          {/* Show all unfolds the rest, Fewer folds them away (Oct 22 sweep, item 7). */}
          <FoldList items={newOpen ? newPlayers : newPlayers.slice(0, NEW_SHOWN)} keyOf={userKey} render={(user, index) => (
            <Pressable accessibilityRole="link" accessibilityLabel={`${user.name}, ${joinedLabel(user.joinedAt).toLowerCase()}, open profile`} onPress={() => router.push(`/user/${user.id}`)} style={({ pressed }) => [styles.player, pressed && styles.playerPressed]}>
              <HoldFace nested onPress={() => router.push(`/user/${user.id}`)}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={52} ring={user.isCoach} /></HoldFace>
              <View style={[styles.playerBody, styles.playerFollowBody, index > 0 && styles.playerLine]}>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <View style={styles.playerTop}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerName} numberOfLines={1}>{user.name}</Text><OfficialCheck userId={user.id} size={14} style={{ marginLeft: -4 }} /><LevelPill profile={user.profile} userId={user.id} small /></View>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerMeta} numberOfLines={1}>{[joinedLabel(user.joinedAt), user.location.split(',')[0] || null].filter(Boolean).join(' · ')}</Text>
                </View>
                <FollowPill small soft={LESS_AI_ROUND2} following={followingIds.includes(user.id)} userId={user.id} onPress={() => followRow(user.id)} name={user.name.split(' ')[0]} />
              </View>
            </Pressable>
          )} />
          {newPlayers.length > NEW_SHOWN ? (
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: newOpen }} onPress={() => setNewOpen((o) => !o)} hitSlop={FURTHER_SLOP} style={({ pressed }) => [styles.further, SHOW_ALL_HIT, pressed && { opacity: PRESS_DIM }]}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.furtherText}>{newOpen ? 'Fewer' : `Show all (${newPlayers.length})`}</Text>
              <Ionicons name={newOpen ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </Fold>
    </>
  );
  // The iPhone's first page (HOME_FEED): the parts that sat under the map, as occasional rows among the activity, each
  // only when it has something to show (useGalleryInPage places them; the follow block is People you may know).
  const courtsShown = (!!youAt && nearCourts.rows.length > 0) || (courtExtras !== false && !!followedCourts?.length);
  // Open hits, kept as it is while nothing it shows changes: this page is drawn again with every page of posts that lands
  // while you scroll, and the row with its cards was laid out afresh each time.
  const hitsInHome = home && !search && listedHits.length + listedFurther.length + nearLessons.length > 0;
  const homeHitsNode = useMemo(() => (hitsInHome ? homeHitsRow() : null),
    [hitsInHome, homeHitsOpen, listedHits, listedFurther, nearLessons, users, currentUserId, blockedIds, blockedMeIds, insets.top, styles, colors]); // eslint-disable-line react-hooks/exhaustive-deps
  const homeSlots: FeedSlot[] = home && !search ? [
    ...(homeHitsNode ? [{ key: 'hits', after: HOME_SLOT_AFTER.hits, first: OPEN_HITS_FIRST && listedHits.length > 0, node: homeHitsNode }] : []),
    ...(courtsShown ? [{ key: 'courts', after: HOME_SLOT_AFTER.courts, node: <View style={styles.courtsPair}>{yourCourts(0)}{courtsBlock(0)}</View> }] : []),
    ...(boardShown ? [{ key: 'board', after: HOME_SLOT_AFTER.board, node: <CityBoardPreview /> }] : []),
    // (headingTweaks 6 'off', Nov 30, owner: "You can also remove near me for players on the community tab": not here.)
    ...(!NEAR_YOU_OFF && (nearPlayers.length || townNear.length) ? [{ key: 'near', after: HOME_SLOT_AFTER.near, node: nearSection() }] : []),
    ...(newPlayers.length ? [{ key: 'new', after: HOME_SLOT_AFTER.new, node: <View>{newSection()}</View> }] : []),
  ] : NO_SLOTS;
  // A guest (guest mode, Oct 17): open hits and courts near them, never the players map or people.
  const content = (pane:string) => (pane === 'players' && isGuest ? <GuestFindPlayers /> : pane === 'players' ? <View style={[{ gap: HEAD_GAP }, frosted && { minHeight: homeMap.height }]}>
        {/* Cancel beside the box while you search, the way iPhone search boxes do: one tap clears it, puts the keyboard away and brings the map back (Oct 5, owner: "there should be an easier way to exit here"). */}
        <View style={[styles.searchRow, searchOnMap && styles.searchOnMap]} onLayout={searchOnMap ? (e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== searchH) setSearchH(h); } : undefined}>
          <View style={styles.searchWrap}>
            <Ionicons name="search" size={17} color={colors.textFaint} style={styles.searchIcon} />
            <TextBox maxFontSizeMultiplier={TextScale.TITLE} ref={searchInput} accessibilityLabel="Search players, courts or places" placeholder={largeText ? 'Search players or courts' : 'Search players, courts or places'} placeholderTextColor={colors.textFaint} value={typedSearch} onChangeText={setSearch} onFocus={() => setSearching(true)} onBlur={() => setSearching(false)} returnKeyType="search" style={[styles.search, typedSearch ? styles.searchWithClear : null]} />
            {/* The (x) fades in and out rather than snapping (Oct 22 sweep, item 46). */}
            {typedSearch ? (
              <Reanimated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={styles.searchClear}>
                <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={13} onPress={() => setSearch('')} style={({ pressed }) => pressed && { opacity: PRESS_DIM }} {...KEEP_FOCUS}>
                  <Ionicons name="close-circle" size={18} color={colors.textFaint} />
                </Pressable>
              </Reanimated.View>
            ) : null}
          </View>
          {/* Cancel slides in beside the box as the box narrows, and out again (Oct 22 sweep, item 46: it popped in and the box jumped). */}
          <SearchCancel shown={searching || !!typedSearch} onPress={cancelSearch} />
        </View>
        {currentUser ? (pane === 'players'
          // Live while the tab is on show, beside Discussions too, so it is already drawn when it slides in.
          // Kept (hidden, not taken down) while you search, so clearing the search finds it already drawn
          // instead of building a new map in front of you (Oct 22, owner: "The map blips in").
          // Its own view always (collapsable), so hiding it only changes how it looks, never where it is mounted.
          // (One page, DISCOVER: what a finger does on it is noted, mapTouches, so only a tap opens the full map: tapOk.)
          ? <View collapsable={false} pointerEvents={search ? 'none' : 'auto'} accessibilityElementsHidden={!!search} importantForAccessibility={search ? 'no-hide-descendants' : 'auto'} style={frosted ? styles.mapBehind : search ? styles.mapHidden : searchOnMap ? { marginTop: -(SEARCH_ON_MAP + searchH + HEAD_GAP) } : TOP_TIGHT_ON ? styles.mapTight : null} onLayout={HOME_FEED ? homeMap.onSlotLayout : MAP_OVERLAY ? tallMap.onSlotLayout : undefined} {...mapTouches}><NearbyMap visible={(!previewSection || section === 'players') && !search} inView={mapInView} me={currentUser} players={players} at={detectedCoords} locationOn={location.locationOn} locating={location.locating} onToggleLocation={location.toggle} onOpen={id => router.push(`/user/${id}`)} onExpand={() => router.push('/map')} grow hitCount={openHits.length} inviting={early} {...(HOME_FEED ? { edge: true, cardHeight: homeMap.height, cardTop: searchOnMap ? SEARCH_ON_MAP + searchH : 0, onCityless: setMapCityless, ...(DISCOVER ? { tapOk: mapTapOk } : null), ...(MAP_OLD_MIDDLE ? { onCardTown: setCardTown } : null) } : MAP_OVERLAY ? { edge: true, cardHeight: tallMap.height, cardCover: mapCover, foot: mapStrip, onCityless: setMapCityless } : MAP_SIDE_TO_SIDE && isPhone ? { edge: true } : null)} /><View style={frosted ? styles.stripAway : null}>{homeStrip}</View>{frosted ? <SearchFrost /> : null}</View>
          // The same footprint, empty: keeps the list from jumping when the map mounts on arrival.
          : search ? null : <View style={[styles.mapStandIn, MAP_SIDE_TO_SIDE && isPhone && styles.mapStandInEdge]} />) : null}
        {/* "You're at <court>? Light it up" (AT_COURT_PROMPT, Oct 29, owner: "make it easy for ppl to say they are at a court"):
            only when the phone already knows you're standing at one; one tap, nothing shared before it. With Open to hit on
            the iPhone's map (stripOn), it is on that panel instead. */}
        {(() => {
          const under = <>
            {currentUser && pane === 'players' && !search && !stripOn ? <AtCourtPrompt active={!previewSection || section === 'players'} /> : null}
            {/* Nobody sharing a spot within 30 miles: the way to fill the map,
                right under it, so its button shows without scrolling (Oct 5: it
                sat under the bar, below Open to hit). For a teen with no friend
                on their map yet, the same card as "Bring your friends". */}
            {/* Under the map (whose frame is there at once), the sections arrive in a short, quiet
                stagger as the opening curtain lifts, the first time only (FirstReveal, Oct 21). */}
            {!search && early ? <FirstReveal order={0}><EarlyInvite city={MAP_OLD_MIDDLE && cardTown ? cardTown : earlyCity} court={inviteCourt} leadRef={leadRef} /></FirstReveal> : null}
            {!search && friendsEarly ? <FirstReveal order={0}><EarlyInvite friends city={myCityName} court={null} leadRef={leadRef} /></FirstReveal> : null}
          </>;
          // The iPhone's first page (HOME_FEED): held together and measured with the gap above them, so the map leaves
          // them room above the bar.
          const measured = HOME_FEED ? (homeUnderOn ? <View style={styles.homeUnder} onLayout={(e) => { const room = Math.round(e.nativeEvent.layout.height) + HEAD_GAP; if (room !== homeUnder) setHomeUnder(room); }}>{under}</View> : null) : under;
          // "Add a photo to <session>" first, where it always sat, but outside what the map leaves room for (photoAsk). On
          // the iPhone's first page with Open to hit's calm foot (nothing else between it and the activity), the room under
          // the card is its own, so the first activity is as far under it as under Open to hit.
          const block = (
            <>
              {currentUser && pane === 'players' && !search ? <AddPhotoCard ask={photoAsk} active={!previewSection || section === 'players'} gap={HEAD_GAP} inset={calmFoot ? PHOTO_CARD_CALM : PHOTO_CARD_INSET} /> : null}
              {measured}
            </>
          );
          // Community as one page (DISCOVER): the "Friends' activity" heading under them, the last thing above the bar,
          // then the page's own ground down to the screen's foot (headingFoot), where the activity starts. Never mid-search
          // (the results follow the box).
          if (headingWanted && !search) {
            return (
              <>
                {block}
                {/* (headingTweaks 2C, Nov 30, owner: "I didn't like how it had the bar and then immediately like the who
                    played today thing right under it": no heading. An unseen copy of it, out of the column's flow, is
                    still measured, so the map keeps exactly today's size and the first activity takes the heading's
                    place above the bar.) */}
                {HEADING_NONE ? (
                  <View pointerEvents="none" style={styles.headingUnseen} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
                    <FeedHeading
                      onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h !== headingH) setHeadingH(h); }}
                      onPress={() => undefined}
                    />
                  </View>
                ) : (
                  <FeedHeading
                    onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h !== headingH) setHeadingH(h); }}
                    onPress={() => openActivity()}
                  />
                )}
                <View pointerEvents="none" style={{ height: headingFoot, marginTop: footGap - HEAD_GAP }} onLayout={(e) => { const { y, height } = e.nativeEvent.layout; noteFeedTop(Math.round(y + height)); }} />
              </>
            );
          }
          return block;
        })()}
        {/* Open to hit: you first (one tap, never Location; hold to pick until when and how far), then who near you is open. */}
        {currentUser && !search && showUpToday && !stripOn ? (
          // Never folded away by the phone's renderer. With players around, the tutorial's first tip lights your own ring in
          // this row and points at it (ringRef; Dec 15, fix 4), not the whole row.
          <FirstReveal order={0}><View collapsable={false}>
            {/* "Turn on Location" only while it is off: with it on and no spot yet, the row waits for one (the switch would have turned it off). */}
            <UpToday ringRef={early || friendsEarly ? undefined : leadRef} me={currentUser} people={upToday} fill={upFill} fillTitle={homeCityName ? `Most active in ${homeCityName}` : undefined} teen={teen} locationOn={location.locationOn} checkedIn={checkIn.on} checkedInUntil={upUntil} onCheckOut={checkIn.on ? checkIn.press : undefined} finding={location.locationOn && !ownSpot} onLocation={ownSpot || location.locationOn ? undefined : location.toggle} onCheckIn={checkIn.on ? undefined : checkIn.press} onToggle={toggleOpen} />
          </View></FirstReveal>
        ) : null}
        {/* People you may know (admins first, Oct 28): people who follow you to follow back, then people you may know.
            People first: under Up to hit / "Most active in <city>", above the city board. */}
        {/* (On the iPhone's first page, HOME_FEED, it is the activity's follow block instead: HomePane.) */}
        {/* Not now (or the x on its last person) folds it shut in place, the parts under it gliding up; it goes once shut. */}
        {!search && pymk && !home ? <Fold open={!pymk.leaving} gap={HEAD_GAP} duration={PYMK_FOLD_MS} onClosed={pymk.gone}><FirstReveal order={0}><PeopleYouMayKnow model={pymk} /></FirstReveal></Fold> : null}
        {/* City boards (admins first): the month's board, in the invite card's place for a quiet area.
            People first (Oct 28, owner): it sits under Up to hit / "Most active in <city>", not above it. */}
        {!search && boardShown && !home ? <FirstReveal order={0}><CityBoardPreview /></FirstReveal> : null}
        {/* A quiet area leads with where to play (your courts, then the others
            near you); once it has open hits, they come first, and Your courts
            follows them, since its "Hit today" badges repeat those cards. */}
        {/* (On the iPhone's first page, HOME_FEED, these and the parts below are rows among the activity: homeSlots.) */}
        {home ? null : courtsAt(true)}
        {/* Hits: someone wants a game, yours first, then near you. Posting one is right here. */}
        {!search && !home ? <FirstReveal order={openHits.length ? 1 : 3}>{hitsSection()}</FirstReveal> : null}
        {home ? null : courtsAt(false)}
        {search && appPages.length && !foundPlayers.length ? <SearchPanel on={frosted} gap={HEAD_GAP}>{appPagesPanel}</SearchPanel> : null}
        {search && (foundPlayers.length || (!appPages.length && (courtMatches.length || placeMatches.length))) ? <SearchPanel on={frosted} gap={HEAD_GAP}><View style={styles.playersHead}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersTitle}>Players</Text>
          {/* Players first (Oct 22 sweep, item 6): they are known the moment you type, so nothing that arrives later lands above them. A court matched but no one did: one quiet line, not a big empty state under the court that was found. */}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersBody}>{foundPlayers.length ? `${foundPlayers.length} ${foundPlayers.length === 1 ? 'match' : 'matches'}` : restComing ? '' : `No players named “${search.trim()}”`}</Text>
        </View>
        {foundPlayers.map((user, index) => <Pressable key={user.id} accessibilityRole="link" onPress={() => router.push(`/user/${user.id}`)} style={({ pressed }) => [styles.player, pressed && styles.playerPressed]}>
          <HoldFace nested onPress={() => router.push(`/user/${user.id}`)}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={52} ring={user.isCoach} /></HoldFace>
          <View style={[styles.playerBody, index > 0 && styles.playerLine]}>
            <View style={styles.playerTop}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerName} numberOfLines={1}>{user.name}</Text><OfficialCheck userId={user.id} size={14} style={{ marginLeft: -4 }} /><LevelPill profile={user.profile} userId={user.id} small /></View>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerMeta} numberOfLines={1}>@{user.handle}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textFaint} style={styles.playerChevron} />
        </Pressable>)}</SearchPanel> : null}
        {search && appPages.length && foundPlayers.length ? <SearchPanel on={frosted} gap={16}>{appPagesPanel}</SearchPanel> : null}
        {/* Courts by name, under the players, once two letters are typed. Courts from further away come a beat
            later: below the players, they only ever add rows under the one you were about to tap (Oct 22 sweep, item 6). */}
        <Fold open={!!search && courtMatches.length > 0} appear gap={16}>
          <SearchPanel on={frosted}>
            <View style={styles.playersHead}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersTitle}>Courts</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersBody}>{`${courtMatches.length} ${courtMatches.length === 1 ? 'match' : 'matches'}`}</Text>
            </View>
            {courtMatches.map(({ c, miles }, index) => {
              const meta = [youAt ? formatMiles(miles) : null, c.count > 1 ? `${c.count} courts` : null, c.lit ? 'lights' : null].filter(Boolean).join(' · ');
              return (
                <Pressable key={c.id} accessibilityRole="link" accessibilityLabel={`${labelOf(c)}${meta ? `, ${meta}` : ''}${LESS_AI_COURTS && surfaceSaid(c.surface, c.count) ? `, ${surfaceSaid(c.surface, c.count)}` : ''}, open the court`} onPress={() => openCourt({ id: c.id, name: labelOf(c), lat: c.lat, lng: c.lng })} style={({ pressed }) => [styles.player, pressed && styles.playerPressed]}>
                  {LESS_AI_COURTS ? null : <View style={styles.courtTile}><CourtGlyph size={20} color={colors.brand} /></View>}
                  <View style={[styles.playerBody, index > 0 && styles.playerLine]}>
                    <Highlighted text={labelOf(c)} words={searchWords} style={styles.playerName} strong={styles.courtNameMatch} lines={2} wordStart />
                    {LESS_AI_COURTS ? <SurfaceLine surface={c.surface} rest={meta} style={styles.playerMeta} /> : meta ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerMeta} numberOfLines={1}>{meta}</Text> : null}
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textFaint} style={styles.playerChevron} />
                </Pressable>
              );
            })}
          </SearchPanel>
        </Fold>
        {/* Places by name, last: a city, an address or a park, each opening the map there. The world's answer comes
            a moment after typing stops, so it only ever unfolds at the end of the list (Oct 22 sweep, item 6). */}
        <Fold open={!!search.trim() && placeMatches.length > 0} appear gap={16}>
          <SearchPanel on={frosted}>
            <View style={styles.playersHead}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersTitle}>Places</Text>
              {placeSearch.failed || !LESS_AI ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersBody}>{placeSearch.failed ? 'Search isn’t working right now' : 'See the courts there on the map'}</Text> : null}
            </View>
            {placeMatches.map((p, index) => (
              <Pressable key={p.id} accessibilityRole="link" accessibilityLabel={`${p.title}${p.sub ? `, ${p.sub}` : ''}, see its courts on the map`} onPress={() => openPlace(p)} style={({ pressed }) => [styles.player, pressed && styles.playerPressed]}>
                {LESS_AI ? null : <View style={styles.placeTile}><Ionicons name={p.kind === 'area' ? 'map-outline' : 'location-outline'} size={20} color={colors.textMuted} /></View>}
                <View style={[styles.playerBody, index > 0 && styles.playerLine]}>
                  <Highlighted text={p.title} words={searchWords} style={styles.playerName} strong={styles.courtNameMatch} lines={1} wordStart />
                  {p.sub ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerMeta} numberOfLines={1}>{p.sub}</Text> : null}
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textFaint} style={styles.playerChevron} />
              </Pressable>
            ))}
          </SearchPanel>
        </Fold>
        {search && !appPages.length && !foundPlayers.length && !courtMatches.length && !placeMatches.length && !placeSearch.searching ? <SearchPanel on={frosted}>{restComing ? <StillComing /> : <EmptyState title={`Nothing matches “${search.trim()}”`} body={placeSearch.failed ? 'Places can’t be searched right now. Try a player’s or a court’s name.' : 'No players, courts or places found. Try a name, a city or a park.'} />}</SearchPanel> : null}
        {/* Near you: friends checked in within 30 miles (only friends since migration 189), with how far, then the players
            whose profile town is yours (migration 190), by their town only: the same "near" as the map's Near me. */}
        {!search && !home && (nearPlayers.length || townNear.length) ? nearSection() : null}
        {search || home ? null : newSection()}
      </View> : (
        // Discussions (features/community/DiscussionsSection: split out on Nov 28 so the iPhone's Discover tab can show it
        // without a second copy of this page), exactly as before.
        <DiscussionsSection tab="/discuss" preview={!!previewSection} shown={section === 'discussions'} offsetY={threadsY} />
      ));

  // On a computer the row and each section's words keep to the page's column; the sections still scroll across the whole window.
  const column = isPhone ? undefined : LAYOUT.soloColumn;
  // (The website's wide looks, features/feed/postWide: the friends' activity page takes the window's width, its top too.)
  const wideNow = usePostWide();
  // The iPhone's first page: one list, the search, the map and Open to hit its head, the friends' activity under them
  // (one page, DISCOVER: with the "Friends' activity" heading between, just above the bar).
  // (The website's Community in the iPhone's order, WEB_COMMUNITY_ORDER 'iphone': the same list under the website's own
  // top, in the page's column.)
  const homePane = home ? (
    <HomePane key="players" memoryKey="discuss:players" active={section === 'players'} scrollRef={playersRef} offsetY={playersY} inStrip={playersStrip} onRefresh={refresh} column={wideNow.column || column} onViewHeight={homeMap.onPaneHeight}
      top={HOME_PANE_TOP === PANE_TOP ? undefined : HOME_PANE_TOP}
      feedOn={!!currentUser && !isGuest && !search && !(pictureOnly && previewSection !== 'players')} paused={!!previewSection || section !== 'players'}
      leadFlush={calmFoot}
      follow={homeFollow}
      followLeaving={homeFollowLeaving}
      onFollowGone={homeFollowGone}
      slots={homeSlots}
    >{pictureOnly && previewSection !== 'players' ? null : content('players')}</HomePane>
  ) : null;
  // Find Players as a page of its own: the iPhone's list above (the website's too, signed in, with WEB_COMMUNITY_ORDER
  // 'iphone'), or a plain scroller (the website's otherwise).
  const playersPane = homePane ?? (
    <PaneScroller key="players" memoryKey="discuss:players" active={section === 'players'} scrollRef={playersRef} offsetY={playersY} inStrip={playersStrip} onRefresh={refresh} column={column} onViewHeight={MAP_OVERLAY ? tallMap.onPaneHeight : undefined}>{pictureOnly && previewSection !== 'players' ? null : content('players')}</PaneScroller>
  );
  return (
    <Reanimated.View style={[styles.growHost, growStyle]}>
    <View ref={growRef} collapsable={false} style={styles.growHost}>
    <Screen memoryKey="discuss" wash scroll={false} scrollsInside padded={false} unconstrained slimTop={topBarSlim} fadeTop={topFade && DISCUSSIONS_IN_FEED} slimRowHold={!isGuest}
      title="Community"
      // On a computer the title lines up with the page under it (postWide), not with the usual narrower column.
      column={wideNow.column || undefined}
      // (headingTweaks TOP_TIGHT: less room under the title, for the map.)
      headerBelow={TOP_TIGHT_ON ? TOP_TIGHT_BELOW : undefined}
      right={isGuest ? <GuestSignIn floating={floatTop} /> : (topBarSlim && isPhone) || floatTop ? <>
        {/* The slim top (topBarLook 'slim', on a phone) and the floating top: the same three as round glass buttons. */}
        <NotificationButton round />
        <InboxButton variant="round" />
        {/* (Not on the iPhone's Community, DISCOVER: its search box is right under the title, so a magnifier beside it was the
            same thing twice; Dec 28, owner: "Polish this screen to look better".) */}
        {DISCOVER ? null : <TopRoundIcon icon="search" label={DISCUSSIONS_IN_FEED ? 'Search players' : 'Search discussions and players'} onPress={() => router.push(section === 'players' ? { pathname: '/search', params: { scope: 'players' } } : '/search')} />}
      </> :
        // Bell, chats, search: the same order as Profile (bell, chats, then the page's own button), so both pages match.
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          {/* What's new for you (likes, follows, replies), on the page the app opens on. */}
          <NotificationButton size={25} />
          {/* Your chats. Pulled out by its padding so the icons sit evenly spaced. */}
          <InboxButton size={27} />
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={DISCUSSIONS_IN_FEED ? 'Search players' : 'Search discussions and players'}
            // From Find Players the search opens on players; from Discussions on everything.
            onPress={() => router.push(section === 'players' ? { pathname: '/search', params: { scope: 'players' } } : '/search')}
            hitSlop={8}
            style={SEARCH_HIT}
          >
            <Ionicons name="search" size={23} color={colors.text} />
          </Pressable>
        </View>
      }
    >
      {/* First, so everything else covers it: where a phone draws Courts near you's little maps, one at a time, while this page is on show (the chat's own way). */}
      {previewSection || peekLook !== 'N' ? null : <CourtsNearSnapshots />}
      {/* Community as one page (DISCUSSIONS_IN_FEED): the map's page alone, with no row over it (Discussions is
          Discover's, or the website's Feed's). */}
      {DISCUSSIONS_IN_FEED ? <View ref={onePageRef} collapsable={false} style={styles.onePage}>{playersPane}</View> : <>
      {/* Under the header and out of every scroller, so it stays exactly where it is while
          either section scrolls or the two slide past each other. */}
      <View style={[styles.sectionsColumn, column ? { maxWidth: column } : null]}>
        <View style={styles.sections} onLayout={e => { setTabWidth(e.nativeEvent.layout.width / 2); }}>
          {(['players', 'discussions'] as const).map(value => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: section === value }} onPress={() => tapSection(value)} style={styles.section}><Reanimated.Text {...oneLine(TextScale.TITLE, 0.75)} style={[styles.sectionWord, value === 'players' ? playersWord : threadsWord]}>{value === 'discussions' ? 'Discussions' : 'Find Players'}</Reanimated.Text></Pressable>)}
          {tabWidth > 0 && <Reanimated.View pointerEvents="none" style={[styles.sectionUnderline, { width: tabWidth }, underline.style]} />}
        </View>
      </View>
      {/* Find Players on the left, Discussions on the right, each its own page. Community is the
          strip's first tab, so a swipe right from Find Players only gives a little at the edge; a
          swipe left from Discussions goes on to Home. */}
      {/* A picture of Discussions (previewSection: a thread's swipe back), with taps that answer sooner, leaves Find
          Players empty: it is never in sight there, and its map was a second map started behind the thread (Nov 3). */}
      <SectionPager
        fill
        // Both stay built and drawn, in a browser too: Find Players' map is never torn down and
        // made again on a trip to Discussions and back (owner, Oct 19: "push 2").
        keepMounted
        index={sectionIndex}
        panes={[
          playersPane,
          <PaneScroller key="discussions" memoryKey="discuss:discussions" active={section === 'discussions'} scrollRef={threadsRef} offsetY={threadsY} inStrip={threadsStrip} onRefresh={refresh} column={column}>{content('discussions')}</PaneScroller>,
        ]}
        progress={underline.progress}
        jumpRef={previewSection ? undefined : jumpPages}
        depth={1}
        delegateLeft
        delegateRight
        // A pull held open on the section on show: the page stays put until it lets go.
        blocked={swipeBlocked}
        // The tutorial's slide from the map to the threads plays here, as this pager's own swipe.
        slideChannel={previewSection ? undefined : '/discuss'}
        onIndex={(i) => setSection(i === 0 ? 'players' : 'discussions')}
      />
      </>}
    </Screen>
    </View>
    </Reanimated.View>
  );
});

/** The app's ease-out for things settling into place (the same curve as Fold and Collapse). */
const SETTLE = Easing.bezier(0.22, 0.61, 0.36, 1);

/**
 * "Cancel" beside the Find Players search box (Oct 22 sweep, item 46): it
 * slides in from the right edge as the box narrows to make room, and back
 * out as the box widens again, instead of popping in with the box jumping
 * narrower in one frame. Always built, so its width is known before it is
 * first needed; while away it takes no room, no taps and no screen reader.
 */
function SearchCancel({ shown, onPress }: { shown: boolean; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const progress = useSharedValue(shown ? 1 : 0);
  const width = useSharedValue(0);
  // Where it is headed (1 in, 0 out), for the animation thread: a rebuilt copy's first frame reads it as it is now.
  const goal = useSharedValue(shown ? 1 : 0);
  // Built afresh each time it lands in or out, on a phone, so an iPhone that drops a settled animation
  // value can never shrink Cancel away while the search is open (or bring it back once closed) on a
  // later re-render. Its width is kept here (a shared value), so the new copy starts at the right size.
  const [restKey, landed] = useRestKey();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    goal.value = shown ? 1 : 0;
    progress.value = withTiming(shown ? 1 : 0, { duration: shown ? 240 : 200, easing: SETTLE }, (done) => { 'worklet'; if (done) runOnJS(landed)(); });
  }, [shown, progress, goal, landed]);
  const style = useAnimatedStyle(() => ({
    // With Reduce Motion on, the room changes at once and only the word fades.
    width: still ? (goal.value ? width.value : 0) : width.value * progress.value,
    opacity: progress.value,
  }));
  return (
    <Reanimated.View key={restKey} style={[styles.cancelWrap, style]} pointerEvents={shown ? 'box-none' : 'none'} accessibilityElementsHidden={!shown} importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'} aria-hidden={!shown}>
      <View style={styles.cancelInner} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel search" hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }} onPress={onPress} focusable={shown} tabIndex={shown ? 0 : -1} onLayout={(e) => { width.value = e.nativeEvent.layout.width; }} style={({ pressed }) => [styles.cancelButton, pressed && { opacity: PRESS_DIM }]}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.searchCancel} numberOfLines={1}>Cancel</Text>
        </Pressable>
      </View>
    </Reanimated.View>
  );
}

/**
 * The iPhone's first page (HOME_LOOK 'map-feed', communityMapLook): Find Players as ONE list. Its head is the section as
 * it is (the search, the map and Open to hit under it: `children`, drawn once and kept); its rows are the friends'
 * activity in the look he picked for Activities ('gallery-rollup': the gallery and the "friends played" rows), the same
 * posts and rules as the Feed's Activities (galleryPosts), with the page's own rows between them (`slots`). Only the rows
 * near the screen are drawn, so a long scroll never keeps every clip and picture alive. `follow`: People you may know,
 * as the activity's follow block; with nobody to suggest, a new player's own Activities start (ActivitiesStart) instead.
 * `feedOn` false (a search, a guest, a picture of the other section): the head alone. `paused` (another section on
 * show, or a picture of this tab): nothing marked seen, no pages asked for. A pull refreshes the page as before (the
 * map's players and hits, the posts) and lets the activity ask for older pages again.
 */
function HomePane(props: HomePaneProps) {
  const { remoteLoaded } = useApp();
  // Always 'gallery-rollup' here (Nov 28, owner: "Gallaty+ friends played"), whatever the Feed tab's Activities shows.
  // Sessions only (Dec 19, owner: "Keep community only activities"): photos and clips are Posts'.
  const gallery = useGalleryPosts(true);
  return <HomePaneBody {...props} remoteLoaded={remoteLoaded} gallery={gallery} />;
}

type HomePaneProps = Omit<PaneScrollerProps, 'list'> & { feedOn: boolean; paused: boolean; follow: React.ReactNode;
  /** The first row right under Open to hit, flush (useGalleryInPage's leadFlush: headingTweaks OPEN_TO_HIT_POLISH). */
  leadFlush: boolean;
  /** People you may know folding shut (Not now), and told once it has: then it goes, with nothing left to move. */
  followLeaving: boolean; onFollowGone?: () => void; slots: FeedSlot[] };

/** The list itself, on its own (Dec 30): the part above follows every post in the app to find its few, and this is drawn again only when those change. */
const HomePaneBody = React.memo(function HomePaneBody({ feedOn, paused, follow, followLeaving, onFollowGone, slots, leadFlush, onRefresh, children, remoteLoaded, gallery, ...pane }: HomePaneProps & { remoteLoaded: boolean; gallery: GalleryPosts }) {
  const { list, showStart, nearCount, nearAuthors, ready, nearIn } = gallery;
  const sessions = list.length;
  const startShown = !paused && feedOn;
  // Kept as it is between unrelated draws, so the activity's rows are not all drawn again for nothing.
  const start = useMemo(() => follow ?? (showStart ? <ActivitiesStart inList topInset={0} bottomInset={spacing.lg} nearCount={nearCount} sessions={sessions} shown={startShown} onTop /> : null), [follow, showStart, nearCount, sessions, startShown]);
  // The posts are in: the store's own, not just the phone's copy from last time (the page's rows past them can show).
  const postsIn = ready && (remoteLoaded || !isSupabaseConfigured);
  // People you may know under the first activity with a photo or clip (headingTweaks 4A; only People you may know, never
  // the new player's "Follow more players", which keeps its place).
  // (headingTweaks 3C: the newest activity with a picture first; 4B: Instagram's place for it; 2D: the first card
  // picture first, right under Open to hit.)
  // People you may know put away (Not now): a new player's own start that takes its place unfolds there, the first time.
  const [followWent, setFollowWent] = useState<{ fresh: boolean } | undefined>(undefined);
  const followGone = useCallback(() => {
    setFollowWent({ fresh: true });
    onFollowGone?.();
  }, [onFollowGone]);
  useEffect(() => {
    if (!followWent?.fresh) return undefined;
    const t = setTimeout(() => setFollowWent({ fresh: false }), 1000);
    return () => clearTimeout(t);
  }, [followWent]);
  // Its fold is told when it has shut; should its row be off screen and dropped meanwhile (a fling right after Not now),
  // it goes anyway a moment later.
  const goneRef = useRef(followGone);
  goneRef.current = followGone;
  const leavingNow = !!follow && followLeaving;
  useEffect(() => {
    if (!leavingNow) return undefined;
    const t = setTimeout(() => goneRef.current(), FOLLOW_GONE_BY_MS);
    return () => clearTimeout(t);
  }, [leavingNow]);
  // (headingTweaks 5B: a week whose sessions without a picture clearly outnumber those with one, as one drop-down; 7 'one':
  // at most one row between two pictures.)
  const feed = useGalleryInPage({ posts: list, rollup: true, nearCount, near: nearAuthors, paused: paused || !feedOn, postsIn, start, slots, startAfterPicture: PYMK_AFTER_PICTURE && !!follow, fewFollowsFirst: PYMK_INSTAGRAM && !!follow, picturesFirst: PICTURES_FIRST, leadIn: postsIn && nearIn, leadPictureFirst: LEAD_PICTURE_FIRST, weekly: WEEK_BUNDLE, spaced: ONE_BETWEEN_PHOTOS, startLeaving: leavingNow, onStartGone: follow ? followGone : undefined, startCame: follow ? undefined : followWent, leadFlush, playsOnlyInFront: WEB_IPHONE_ORDER, partsWidth: WEB_IPHONE_ORDER ? pane.column : undefined });
  const { reopen } = feed;
  const pull = useMemo(() => (onRefresh ? async () => { try { return await onRefresh(); } finally { reopen(); } } : undefined), [onRefresh, reopen]);
  const rows: PaneList<InPageRow> = { data: feedOn ? feed.data : NO_ROWS, renderItem: feed.renderItem, keyExtractor: feed.keyExtractor, onEndReached: feedOn ? feed.onEndReached : undefined, onViewableItemsChanged: feed.onViewableItemsChanged, viewabilityConfig: feed.viewabilityConfig, viewabilityPairs: feed.viewabilityPairs, onMoving: feed.onMoving, motionReports: feed.motionReports };
  // A photo tapped full screen (the gallery's viewer, its own full-screen layer) beside the list, which never moves under it.
  // (Its posts for the "Friends' activity" heading in the head, one page: HomeListContext.)
  return <HomeListContext.Provider value={list}><PaneScroller {...pane} onRefresh={pull} list={rows}>{children}</PaneScroller>{feed.viewerNode}</HomeListContext.Provider>;
});

/** How many friends' faces the "Friends' activity" heading shows. */
const HEADING_FACES = 3;

/**
 * Community as one page (DISCOVER, take C "Heading", Nov 29, owner: "heading is best, ship heading"): "Friends' activity"
 * just above the bar, carrying what is in it (design/home-discover's critic: a bare label is the easiest thing to miss):
 * the first friends' faces in the activity and the newest one's name and title ("June Park · Afternoon practice"), then
 * a chevron. Friends only (people you follow), never a near player you don't follow: no stranger's face or name on the
 * map's page outside Open to hit's own row (Apple 5.1.2(i)). A tap brings the activity up.
 */
function FeedHeading({ onPress, onLayout }: { onPress: () => void; onLayout: (e: LayoutChangeEvent) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const list = useContext(HomeListContext);
  const { users, currentUserId, followingIds } = useApp();
  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const friends = useMemo(() => {
    const follows = new Set(followingIds);
    return list.filter((p) => p.authorId !== currentUserId && follows.has(p.authorId) && usersById.has(p.authorId));
  }, [list, followingIds, currentUserId, usersById]);
  const faces = useMemo(() => {
    const out: NonNullable<ReturnType<typeof usersById.get>>[] = [];
    for (const p of friends) {
      const u = usersById.get(p.authorId);
      if (u && !out.some((o) => o.id === u.id)) out.push(u);
      if (out.length === HEADING_FACES) break;
    }
    return out;
  }, [friends, usersById]);
  const first = friends[0];
  const firstName = first ? usersById.get(first.authorId)?.name : undefined;
  const line = first && firstName ? [firstName, galleryTitleOf(first)].filter(Boolean).join(' · ') : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Friends’ activity${line ? `: ${line}` : ''}`}
      accessibilityHint="Shows your friends’ activity"
      onLayout={onLayout}
      onPress={onPress}
      style={({ pressed }) => [styles.feedHeading, pressed && { opacity: PRESS_DIM }]}
    >
      {/* (headingTweaks 2A, Nov 30, owner: "The bottom is too many circle looking": the words alone, no faces.) */}
      {faces.length && !HEADING_NO_FACES ? (
        <View style={styles.headingFaces}>
          {/* Each face opens that friend; the rest of the heading still shows Friends' activity (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
          {faces.map((u, i) => <View key={u.id} style={[styles.headingFace, i > 0 && styles.headingFaceOver]}><FaceLink userId={u.id} name={u.name}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={28} /></FaceLink></View>)}
        </View>
      ) : null}
      <View style={styles.feedHeadingWords}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.feedHeadingText}>Friends’ activity</Text>
        {line ? <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.feedHeadingLine}>{line}</Text> : null}
      </View>
      <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  // Community as one page (DISCUSSIONS_IN_FEED): the map's page under the header, no row.
  onePage: { flex: 1 },
  // The "Friends' activity" heading (FeedHeading): plain, left, a small chevron at its end; a finger's height.
  feedHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44, paddingBottom: 6 },
  feedHeadingWords: { flex: 1, minWidth: 0, gap: 1 },
  feedHeadingText: { ...typography.heading, color: colors.text },
  feedHeadingLine: { ...typography.small, color: colors.textMuted },
  // headingTweaks 2C: the heading's unseen copy, only measured (out of the column's flow, so no gap is kept for it).
  headingUnseen: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
  // The first friends' faces in it, overlapping as the gallery's "who played" row's do, each ringed in the page's ground.
  headingFaces: { flexDirection: 'row', alignItems: 'center' },
  headingFace: { borderRadius: 16, borderWidth: 2, borderColor: colors.bg },
  headingFaceOver: { marginLeft: -9 },
  // The iPhone's first page (HOME_FEED): Open to hit under the map, edge to edge on the page's own ground (the map's
  // hairline above it), a little tighter above and below than over the map, as the approved big-map picture
  // (design/home-map-feed '3': HOME_STRIP_PAD); the activity's band follows it.
  homeStrip: { marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg, paddingTop: HOME_STRIP_PAD.top, paddingBottom: HOME_STRIP_PAD.bottom, backgroundColor: colors.bg },
  // headingTweaks OPEN_TO_HIT_POLISH: even room above its title and under its faces (CALM_STRIP_PAD).
  homeStripCalm: { paddingTop: CALM_STRIP_PAD.top, paddingBottom: CALM_STRIP_PAD.bottom },
  // What else sits under them in the head ("You're early"…), held together to be measured.
  homeUnder: { gap: HEAD_GAP },
  // People you may know as the activity's follow block: in the page's margins, its cards' row running to the edges.
  homeFollow: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  // Open hits as a row among the activity (homeHitsRow): its title as People you may know's, the hits on hairlines
  // running to the screen's edges, the words in the page's margins, and one full-width row that opens the rest.
  homeRowTitle: { ...typography.heading, color: colors.text, marginTop: spacing.sm, marginBottom: spacing.xs },
  homeMine: { paddingBottom: spacing.xl },
  homeLessons: { paddingTop: spacing.xl },
  lessons: { gap: spacing.md, paddingTop: spacing.sm },
  lessonsTitle: { ...typography.bodyStrong, ...font('700'), fontSize: 17, lineHeight: 22, letterSpacing: -0.4, color: colors.text },
  hitUnderDay: { gap: spacing.sm },
  homeDay: { paddingTop: spacing.lg },
  // Edge to edge, so a row folding in is not cut at the sides.
  homeHits: { marginHorizontal: -spacing.lg },
  homeHit: { paddingHorizontal: spacing.lg },
  homeHitLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  homeFurther: { ...typography.smallStrong, color: colors.textMuted, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: 2 },
  homeMore: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 52, marginHorizontal: -spacing.lg, marginBottom: -spacing.lg, paddingHorizontal: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  homeMoreText: { ...typography.bodyStrong, color: colors.text },
  // Open, it only folds the list back: small and quiet in the middle, not a row as loud as the hits above it.
  homeFewer: { justifyContent: 'center', gap: 6, minHeight: 44 },
  homeFewerText: { ...typography.smallStrong, color: colors.textMuted },
  homeMoreFaces: { flexDirection: 'row', alignItems: 'center' },
  homeMoreFace: { borderWidth: 2, borderColor: colors.bg, borderRadius: 20 },
  homeMoreWords: { flex: 1, minWidth: 0, paddingVertical: 10 },
  homeMoreWho: { ...typography.small, color: colors.textMuted },
  // The page, as one view the check-in zoom can photograph (phone) or push in (browser).
  growHost: { flex: 1 },
  hits: { gap: spacing.md },
  courtsPair: { gap: 16 },
  hitsHead: { gap: 3, paddingTop: spacing.sm },
  // One quiet line that opens more hits: the rest of the near ones, or those beyond 25 km.
  // Its room above and below set side by side (not paddingVertical), so the website's bigger tap area keeps it (webHitArea's `own`).
  further: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingTop: 4, paddingBottom: 4 },
  furtherText: { ...typography.smallStrong, color: colors.textMuted },
  // A court found by the search: the same tile as Search's court rows, in the players' row frame.
  courtTile: { width: 52, height: 52, borderRadius: corner(14), backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  // A place found by the search: the court tile's frame, in the quiet surface colour, so places and courts read apart.
  placeTile: { width: 52, height: 52, borderRadius: corner(14), backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  courtNameMatch: { ...font('700'), color: colors.text },
  // The row's frame: the page's side margins, and on a computer the page's column.
  sectionsColumn: { alignSelf: 'center', width: '100%', paddingHorizontal: spacing.lg },
  sections: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border },
  sectionWord: { ...typography.bodyStrong, fontSize: 16 },
  // Closer under the title (Oct 24, owner: "a bit too much space above Find Players and Discussions"); the underline keeps its room below.
  section: { flex: 1, alignItems: 'center', paddingTop: 6, paddingBottom: 16 },
  sectionUnderline: { position: 'absolute', left: 0, bottom: -1, height: 2, backgroundColor: colors.brand, borderRadius: 1 },
  // No gap: Cancel brings its own room in as it slides in (SearchCancel).
  searchRow: { flexDirection: 'row', alignItems: 'center' },
  // Lying on the map: over it, with the lift the map's own pills have.
  searchOnMap: { marginTop: SEARCH_ON_MAP, zIndex: 2 },
  cancelWrap: { alignSelf: 'stretch', overflow: 'hidden' },
  // Wider than Cancel ever is, so its word is measured whole; the wrap shows only what has slid in.
  cancelInner: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 200, justifyContent: 'center', alignItems: 'flex-start' },
  cancelButton: { paddingLeft: spacing.md },
  searchWrap: { flex: 1, position: 'relative', justifyContent: 'center' },
  searchWithClear: { paddingRight: 40 },
  searchClear: { position: 'absolute', right: 14 },
  searchCancel: { fontSize: 16, ...font('600'), color: colors.brand },
  searchIcon: { position: 'absolute', left: 16, zIndex: 1 },
  search: { ...typography.body, fontSize: 16, color: colors.text, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: inputCorner(radius.pill), paddingLeft: 42, paddingRight: spacing.lg, minHeight: 40, paddingVertical: 7, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  // The map card while a search is up: kept, out of the layout. In a browser `display: none` keeps it.
  // On a phone it would not: the phone takes a view with display none off the screen entirely, its map's
  // web view with it, so clearing the search loaded the map afresh (blank, then popping in, and on the
  // place the page first opened on). There it stays put, laid over nothing, unseen and untouchable.
  // On the iPhone's Community it stays in sight behind the frosted glass (SearchFrost), out of the layout all the same.
  // Its players row keeps its place but not its look: only the map shows through the glass.
  stripAway: { opacity: 0 },
  mapBehind: { position: 'absolute', top: 0, left: 0, right: 0 },
  mapHidden: Platform.OS === 'web' ? { display: 'none' } : { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 },
  // headingTweaks TOP_TIGHT: the map closer under the search box (TOP_TIGHT_MAP_GAP, not the column's HEAD_GAP); the
  // results of a search keep their usual room under it.
  mapTight: { marginTop: TOP_TIGHT_MAP_GAP - HEAD_GAP },
  // Open to hit on the iPhone's Community map (MAP_OVERLAY): a panel along the map's foot, 8 in from the screen's edges.
  mapStrip: { position: 'absolute', left: spacing.sm - spacing.lg, right: spacing.sm - spacing.lg, bottom: 0, paddingHorizontal: spacing.lg - spacing.sm, paddingTop: STRIP_TOP },
  mapStripFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  // The map card's own height, so nothing jumps when the card takes its place.
  mapStandIn: { height: CARD_HEIGHT, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  mapStandInEdge: { marginHorizontal: -spacing.lg, borderRadius: 0, borderWidth: 0 },
  playersHead: { gap: 3, paddingTop: spacing.sm },
  playersTitle: { ...typography.title, color: colors.text },
  playersBody: { ...typography.small, color: colors.textMuted },
  player: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginHorizontal: -spacing.lg, paddingLeft: spacing.lg },
  playerPressed: { backgroundColor: colors.surfaceAlt },
  playerBody: { flex: 1, gap: 4, minWidth: 0, paddingVertical: 14 },
  playerLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  playerTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  playerName: { ...typography.body, ...font('500'), fontSize: 16, color: colors.text, flexShrink: 1 },
  playerMeta: { ...typography.small, color: colors.textMuted, flexShrink: 1 },
  playerChevron: { marginRight: spacing.lg },
  // A row with Follow at its end: the words take the room, the pill keeps the page's right margin.
  playerFollowBody: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingRight: spacing.lg },
});

export default asTabRoute<{ previewSection?: string }>(Discuss, '/discuss');
