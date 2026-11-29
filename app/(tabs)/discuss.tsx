import { useSimTrace } from '@/lib/simTrace';
import { PRESS_DIM } from '@/theme/press';
import { asTabRoute, useOnShowNow } from '@/features/navigation/tabFocus';
import { SectionPager } from '@/components/SectionPager';
import { PULL_GAP } from '@/lib/pullRefresh';
import Reanimated, { Easing, FadeIn, FadeOut, interpolateColor, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Fold, FoldList } from '@/components/ui/Fold';
import { useRestKey } from '@/components/ui/restMotion';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { PaneScroller, type PaneList, type PaneScrollerProps } from '@/components/ui/PaneScroller';
import { LAYOUT, useResponsive } from '@/lib/useResponsive';
import { useTabUnderline } from '@/features/navigation/useTabUnderline';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { slidePagesTo } from '@/features/navigation/pageSlide';
import { pressV2On, tapFastOn, useTapFast } from '@/features/navigation/pressV2';
import { Platform, ScrollView, TextInput, Pressable, StyleSheet, Text, View } from 'react-native';
import { TextBox } from '@/components/ui/TextBox';
import { router } from 'expo-router';

import Ionicons from '@expo/vector-icons/Ionicons';
import { InboxButton, NotificationButton } from '@/components/InboxButton';

import { LevelPill } from '@/components/LevelPill';
import { NearbyMap } from '@/components/NearbyMap';
import { AtCourtPrompt } from '@/components/place/PlayingHere';
import { useGrowHost, useGrowHostStyle } from '@/features/players/mapGrow';
import { GuestFindPlayers } from '@/features/guest/GuestFindPlayers';
import { GuestSignIn } from '@/features/guest/GuestSignIn';
import { UpToday, upFreeLine, useUpToday } from '@/components/UpToday';
import { PostHitField } from '@/components/PostHitField';
import { useCheckIn, useLocationToggle, useOpenToHitToggle } from '@/features/players/useLocationToggle';
import { HitCard } from '@/components/HitCard';
import { Avatar, EmptyState, Screen } from '@/components/ui';
import { Highlighted } from '@/components/CourtSearch';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { SurfaceLine, surfaceSaid } from '@/components/place/SurfaceTag';
import { CourtsNear, useNearCourts, usePeekLook } from '@/components/place/CourtsNear';
import { CARD_HEIGHT } from '@/components/map/cardFit';
import { MapGlass } from '@/components/map/MapGlass';
import { DISCOVER, HOME_FEED, MAP_OVERLAY } from '@/features/community/communityMapLook';
import { useBarTop, useHomeMap, useSheetMap, useTallMap, type SheetRests } from '@/features/community/tallMap';
import { useGalleryInPage, type FeedSlot, type InPageRow } from '@/features/activity/feedLooks/ActivitiesList';
import { useGalleryPosts } from '@/features/activity/feedLooks/galleryPosts';
import { ActivitiesStart } from '@/components/ActivitiesStart';
import { SIM_DRIVER, simAction, simLog } from '@/lib/simDriver';
import { CourtsNearSnapshots } from '@/components/place/CourtsNearPeek';
import { YourCourts } from '@/components/place/YourCourts';
import { EarlyInvite } from '@/components/EarlyInvite';
import { CityBoardPreview } from '@/components/CityBoardPreview';
import { PeopleYouMayKnow, usePeopleYouMayKnow } from '@/features/people/PeopleYouMayKnow';
import { useCityBoard, useCityPage } from '@/features/cityBoard/useCityBoard';
import { useCityFill } from '@/features/cityBoard/fill';
import { FollowPill } from '@/components/FollowPill';
import { takeInviteCourt } from '@/features/invite/referral';
import { useInviteCourt } from '@/features/invite/useInviteCourt';
import { notKnownAdult } from '@/features/players/age';
import { canChooseVisibility, onTeenMap } from '@/features/players/mapPrivacy';
import { isTourOpen, useTourOpen, useTourTarget } from '@/features/tour/tourStore';
import { setMapLead, type MapLead } from '@/features/tour/mapLead';
import { IN_TOWN_MILES, measureFrom } from '@/features/players/mapModel';
import { agoLabel } from '@/components/map/markers';
import { confirmUnfollow } from '@/lib/confirm';
import { NEAR_HIT_MILES, canSeeHitAt, hitSpot, openHits as openHitsOf } from '@/features/hits/visible';
import { hitArea } from '@/features/hits/flexible';
import { hitListOrder, isMyHit } from '@/features/hits/order';
import { hitTipCard, useJustPosted } from '@/features/hits/hitTips';
import { labelOf, looksPublic } from '@/features/places/courtName';
import { useCourtSearch } from '@/features/places/useCourtSearch';
import { handPlace, type FoundPlace } from '@/features/places/geocode';
import { usePlaceSearch } from '@/features/places/usePlaceSearch';
import { openCourt, playHere } from '@/features/players/courtLink';
import { formatMiles, formatSpotMiles, milesBetween, spotMilesKey } from '@/features/players/geo';
import { isRoughSpot, placeFor } from '@/features/players/positions';
import { nearestPlace } from '@/data/locations';
import { useMyCity } from '@/features/players/useMyCity';
import { useTownPlayers } from '@/features/players/nearMe';
import { useFindable } from '@/features/people/findable';
import { isOpenToHit as isOpenToHitNow } from '@/features/players/openToHit';
import { plain } from '@/features/search/words';
import { askedSection, reportSection, subscribeSectionRequest, takeAskedSection } from '@/features/navigation/swipeOrder';
import { START_SECTION, START_TAB } from '@/features/navigation/startTab';
import { setStartDrawn, useOpenSettled } from '@/features/feed/warmup';
import { FirstReveal } from '@/features/feed/FirstReveal';
import { useApp } from '@/store/AppContext';
import { useAndroidBack } from '@/lib/androidBack';
import { TextScale, colors, oneLine, radius, spacing, typography, font, useLargeText } from '@/theme';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { isSupabaseConfigured } from '@/lib/supabase';
import { LESS_AI, LESS_AI_ROUND2, LESS_AI_COURTS, corner, inputCorner } from '@/theme/look';
import { OfficialCheck } from '@/components/OfficialCheck';
import { DiscussionsSection } from '@/features/community/DiscussionsSection';
import { subscribeSheetAsk, takeSheetAsk } from '@/features/community/sheetAsk';
import { forced } from '@/features/noBoxes/demoForce';

/** The two sections, left to right. Anything that is not Discussions means Find Players, the first. */
type Section = 'players' | 'discussions';
const asSection = (value: string): Section => (value === 'discussions' ? 'discussions' : 'players');
/** Open hits shown before "More open hits": the rest are a tap away, never dropped. */
const HITS_SHOWN = 5;
/** The iPhone's first page (HOME_FEED): Open hits is one row among the activity, so two hits, the rest a tap away in place. */
const HOME_HITS_SHOWN = 2;
/**
 * The iPhone's first page (HOME_FEED): where the parts that sat under the map go among the activity, after this many of
 * its items (People you may know, the follow block, after the 2nd: the gallery's own START_AFTER). Past the feed's end:
 * at its end, in this order, as soon as the posts are in, and kept where first shown as older pages come in under them
 * (useGalleryInPage).
 */
const HOME_SLOT_AFTER = { hits: 5, courts: 9, board: 13, near: 17, new: 21 } as const;
/** The iPhone's first page (HOME_FEED): Open to hit's room under the map, above and below its rows (8 above, 2 below, as the approved big-map picture). */
const HOME_STRIP_PAD = { top: spacing.sm, bottom: 2 } as const;
/** Find Players' head column: the gap between its parts. */
const HEAD_GAP = 12;
/**
 * Community as one page (DISCOVER): the sheet's grab handle's band, and at its middle rest what shows of the first
 * activity under Open to hit: a photo card's whole header block, its band to the top of its photo (the gallery's
 * measures: band 6, padding 12, header 44, title 8 + 22, numbers 4 + 20, photo 12), so what shows above the bar ends with
 * a whole block of words and only the photo runs under the glass bar (design/home-discover's critic, Nov 28).
 */
const SHEET_HANDLE = 17;
const SHEET_FIRST = 128;
/** A finger on the map down this long (or moved, mapDrag) is a hold, never a tap: the full map does not open (iOS's own long press). */
const MAP_TAP_MS = 500;
const NO_SLOTS: FeedSlot[] = [];
const NO_ROWS: InPageRow[] = [];
/**
 * "Further away" stops here (Oct 5): a player in Boise was offered a hit in
 * Raleigh, about 2,000 miles off. Beyond it a hit is still on the full map,
 * for anyone who goes looking there.
 */
const FURTHER_MILES = 100;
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

function Discuss({ previewSection }: { previewSection?: string } = {}) {
  useSimTrace(previewSection ? 'DiscussPreview' : 'Discuss');
  // A picture of the page (a thread's swipe back), with taps that answer sooner (admins first): it loads nothing and
  // leaves out what is never in sight. The real tab under the thread already loaded it all (Nov 3 review).
  const tapFast = useTapFast();
  const pictureOnly = !!previewSection && tapFast;
  const styles = useThemedStyles(styleDefinitions);
  const { questions, users, currentUserId, currentUser, blockedIds, mutedIds, followingIds, saved, actions, detectedCoords, locationEnabled, hitRequests, lastSeen, lastSeenLoaded, onboardingComplete, mapLive, newOnCourtside, mapVisibility, teenMap, seeing, ageSaysAdult, isGuest, guestLoaded, pinnedQuestion, remoteLoaded, followedCourts, courtExtras } = useApp();
  // The section lives here, not in the address: listening to the address made
  // this whole tab re-render on every route change anywhere in the app.
  // Other pages ask for a section through requestSection before navigating;
  // the bar asks for Find Players whenever it brings you here from somewhere
  // else (askForCommunityMap), and a swipe from the Feed for Discussions.
  // It starts on Find Players: the app opens here, on the map (see startTab).
  // Unless a page asked for a section before this tab was built (a thread
  // opened from a link, then swiped back): that ask was kept for it.
  const [localSection, setLocalSection] = useState<Section>(() => asSection((!previewSection && askedSection('/discuss')) || START_SECTION));
  // Community as one page (DISCOVER): the map's page only, no Discussions here (it is Discover's).
  const section: Section = DISCOVER ? 'players' : previewSection ? asSection(previewSection) : localSection;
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
  // (One page, DISCOVER: its sheet has no strip; its pull is the full sheet's own, PaneScroller's `sheet`.)
  const pageTop = Platform.OS !== 'web' && refresh && !DISCOVER ? PULL_GAP : 0;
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
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const searchInput = useRef<TextInput | null>(null);
  // At a large phone text size the full example would be cut off in the box: a shorter one then.
  const largeText = useLargeText();
  /** Out of the search: the box cleared, the keyboard away, the page back at the top (the map). */
  const cancelSearch = () => {
    setSearch('');
    searchInput.current?.blur();
    setSearching(false);
    // To the top of the page, never into the pull strip above it (that started a refresh). (One page: the sheet's middle
    // rest, as it opens. With words in the box the sheet is down until the box is empty again, a draw from now, and the
    // page is only the results' height meanwhile: it goes there once it is back up, below.)
    if (!DISCOVER) { playersRef.current?.scrollTo({ y: pageTop, animated: true }); return; }
    const rests = sheetRestsRef.current;
    if (rests) playersRef.current?.scrollTo({ y: rests.mid, animated: true });
    else midAfterSearch.current = true;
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
  const players = useMemo(() => users
    .filter(u => u.id !== currentUserId && !blockedIds.includes(u.id) && `${u.name} ${u.handle} ${u.location}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => Number(sameCity(b)) - Number(sameCity(a))),
  [users, currentUserId, blockedIds, search, myCity]); // eslint-disable-line react-hooks/exhaustive-deps
  // The players a search lists: search's own rule for every account (teens
  // like anyone; never someone blocked either way or a suspended account),
  // found by name or @handle only, never by town, and never sorted or
  // labelled by where they live: a search says nothing about where anyone
  // is. A town typed here still finds places and courts (below). The map
  // keeps its own list above, and its own server rules.
  const { findable } = useFindable();
  // Handles are kept without their '@', so '@miraplays' looks for 'miraplays'.
  const who = search.trim().replace(/^@/, '').toLowerCase();
  const foundPlayers = who
    ? users.filter((u) => findable(u) && `${u.name} ${u.handle}`.toLowerCase().includes(who))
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
  const seenHits = useMemo(() => {
    const usersById = new Map(users.map((u) => [u.id, u]));
    return openHitsOf(hitRequests, { blockedIds, mutedIds }).filter((h) => canSeeHitAt(h, { usersById, followingIds, currentUserId, seeing }));
  }, [hitRequests, users, blockedIds, mutedIds, followingIds, currentUserId, seeing]);
  // Near first (within 25 km, the reach of hit matches), soonest first, with how far:
  // everything that close is near, so today's game beats next week's a mile closer.
  // A place only typed has no spot, so it follows by time when its poster is near (their shared spot,
  // else their profile's town within 30 miles of you, else the same city on their profile; yours always);
  // a typed place from another city waits under "Further away". Measured from you, so a player away
  // from home with Location on sees the local players' hits near, not their home town's.
  const { openHits, furtherHits } = useMemo(() => {
    // Yours, one you joined, or one by someone you follow: kept wherever it is.
    const keep = (hit: (typeof seenHits)[number]) => hit.authorId === currentUserId || hit.joinedIds.includes(currentUserId ?? '') || followingIds.includes(hit.authorId);
    // Nowhere to measure from (no city, no spot): only those, never a list
    // from every city with no distances. The "Where do you play?" card above
    // is the way to the rest.
    if (!youAt) return { openHits: seenHits.filter(keep).map((hit) => ({ hit, miles: undefined as number | undefined })), furtherHits: [] };
    const near: { hit: (typeof seenHits)[number]; miles: number | undefined }[] = [];
    const typed: typeof near = [];
    const far: typeof near = [];
    const farTyped: typeof near = [];
    const usersById = new Map(users.map((u) => [u.id, u]));
    for (const hit of seenHits) {
      // A flexible hit (no court yet) is measured to its rough area, the same way: near, further, or too far.
      const spot = hitSpot(hit) ?? hitArea(hit);
      if (!spot) {
        const seen = lastSeen[hit.authorId];
        const author = usersById.get(hit.authorId);
        // Their profile's town as a spot (picked from the search, or a city the app knows by name): a town, never where they are.
        const known = author && !author.cityAt && author.location?.trim() ? placeFor(author.location) : undefined;
        const town = author?.cityAt ?? (known ? { lat: known.lat, lng: known.lng } : null);
        // Nothing to tell by (no shared spot, no city on either profile): kept with the near ones, as before.
        const local = hit.authorId === currentUserId
          || (seen ? milesBetween(youAt, seen) <= NEAR_HIT_MILES
            : town ? milesBetween(youAt, town) <= IN_TOWN_MILES
              : !author || !myCity || !author.location?.trim() || sameCity(author));
        // Known to be in another part of the country: not "further away", just elsewhere (unless it is one to keep).
        const away = seen ? milesBetween(youAt, seen) : town ? milesBetween(youAt, town) : undefined;
        if (!local && away !== undefined && away > FURTHER_MILES && !keep(hit)) continue;
        (local ? typed : farTyped).push({ hit, miles: undefined });
        continue;
      }
      const miles = milesBetween(youAt, spot);
      // Yours, one you joined, or a friend's stays, wherever it is.
      if (miles > FURTHER_MILES && !keep(hit)) continue;
      (miles <= NEAR_HIT_MILES ? near : far).push({ hit, miles });
    }
    return { openHits: [...near, ...typed], furtherHits: [...far, ...farTyped] };
  }, [seenHits, youAt?.lat, youAt?.lng, lastSeen, users, currentUserId, myCity, followingIds]); // eslint-disable-line react-hooks/exhaustive-deps
  // The order the list shows them in (Oct 7, audit items 18 and 19): the hits you posted or are in
  // first, wherever they are (one far off no longer waits folded under "Further away"), then the
  // ones with a spot, then the full ones. Only the order: which hits show, and the map's count of
  // them, are worked out above as before.
  const { listedHits, listedFurther } = useMemo(() => {
    const hitOf = (item: (typeof openHits)[number]) => item.hit;
    return {
      listedHits: hitListOrder([...openHits, ...furtherHits.filter((x) => isMyHit(x.hit, currentUserId))], hitOf, currentUserId),
      listedFurther: hitListOrder(furtherHits.filter((x) => !isMyHit(x.hit, currentUserId)), hitOf, currentUserId),
    };
  }, [openHits, furtherHits, currentUserId]);
  const [furtherOpen, setFurtherOpen] = useState(false);
  const [moreHitsOpen, setMoreHitsOpen] = useState(false);
  const moreHits = Math.max(0, listedHits.length - HITS_SHOWN);
  const shownHits = moreHitsOpen ? listedHits : listedHits.slice(0, HITS_SHOWN);
  // The hit tips (Oct 7, audit item 3): one card in the list carries one, once it is in view, and
  // only while this page is on show with no tutorial or search over it (see HitCard's tip).
  // "On show" is asked by the tip itself (tipAt), not here: the address changes with every page
  // opened anywhere, and asking here redrew this whole tab each time, before that page could slide
  // in (Oct 10, owner: "the buttons like the settings. msg notifications, etc respond too slow").
  const justPosted = useJustPosted();
  // (Not on the iPhone's first page, HOME_FEED: there Open hits is a row deep in the activity, where a tip popping up reads as noise.)
  const hitTip = HOME_FEED ? null : hitTipCard(shownHits.map((x) => x.hit), currentUserId, justPosted, { teen: !!currentUser && notKnownAdult(currentUser), followingIds });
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
  const upToday = useUpToday({ users, lastSeen, me: currentUserId, from: nearFrom, blockedIds, myTown: (currentUser?.location ?? '').split(',')[0], friendsOnly: onTeenMap(currentUser, teenMap) || (!!currentUser && notKnownAdult(currentUser)) });
  // A teen (migration 78) has it too: only friends who follow each other with
  // them are in it, and only those friends see theirs. Under 16s too (migration 119), the same way.
  const teen = onTeenMap(currentUser, teenMap);
  const showUpToday = !!currentUser && (!notKnownAdult(currentUser) || teen);
  const toggleOpen = useOpenToHitToggle();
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
  // People you may know (admins first, PYMK_FOR_EVERYONE): null when off, resting or with nobody to show.
  const pymk = usePeopleYouMayKnow();
  // The iPhone's first page (HOME_FEED): People you may know as the activity's follow block, kept as it is between
  // unrelated draws (the model is new each time; its parts are not), so the activity's rows are not all drawn again.
  const pymkCards = pymk?.cards;
  const pymkFollow = pymk?.follow;
  const pymkHide = pymk?.hide;
  const pymkClose = pymk?.close;
  const homeFollow = useMemo(() => (HOME_FEED && pymkCards && pymkFollow && pymkHide && pymkClose
    ? <View style={styles.homeFollow}><PeopleYouMayKnow model={{ cards: pymkCards, follow: pymkFollow, hide: pymkHide, close: pymkClose }} inFeed /></View>
    : null), [pymkCards, pymkFollow, pymkHide, pymkClose, styles]);
  // With every board city listed (the ones not ranked at 0), there is always a list; with your town it leads it,
  // even in a month with none ranked yet. With no town and none ranked, only an A to Z of zeros: "You're early" keeps its place.
  const boardShown = cityBoard.status === 'loading' || (cityBoard.status === 'ready' && (cityBoard.cities.length > 0 || !!cityBoard.board?.me.cityId));
  const early = (!boardShown || forced('early')) && !!currentUser && !notKnownAdult(currentUser) && !!nearFrom && (lastSeenLoaded || !isSupabaseConfigured) && (nearPlayers.length === 0 || forced('early'));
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
  const friendsEarly = !!currentUser && notKnownAdult(currentUser) && (lastSeenLoaded || !isSupabaseConfigured) && nearPlayers.length === 0 && !friendOnMap;
  // The one thing this page leads with, for the tutorial's first tip to light (mapLead.ts).
  const lead: MapLead | null = early ? 'invite' : friendsEarly ? 'friends' : showUpToday ? (teen ? 'free-friends' : 'free') : null;
  useEffect(() => { if (!previewSection) setMapLead(lead); }, [lead, previewSection]);
  // A picture of this tab sliding in never stands in for the real one.
  const tourLead = useTourTarget('map-lead');
  const leadRef = previewSection ? undefined : tourLead;
  // A hit posted by a teen (or anyone not known to be an adult) reaches only their followers (hits/visible), so the prompt says so.
  const hitsForFriends = !!currentUser && notKnownAdult(currentUser);
  const myCityName = (currentUser?.location ?? '').split(',')[0].trim() || null;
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
    const who = users.find((u) => u.id === id);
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
  const searchWords = useMemo(() => plain(search).split(' ').filter(Boolean), [search]);
  // Android's Back on the page the app opens on: out of a search first (the
  // keyboard goes on the first Back by itself, the search on the next, as
  // Cancel does), then the sort menu (Discussions' own), then from Discussions to Find Players.
  // Only then does it leave the app. Not for a picture of this tab sliding in.
  useAndroidBack(() => {
    if (search || searching) { cancelSearch(); return true; }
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
  const homeMap = useHomeMap(HOME_FEED && !DISCOVER && !!currentUser, { rows: stripOn ? homeRowsH + HOME_STRIP_PAD.top + HOME_STRIP_PAD.bottom : 0, strip: stripOn ? homeStripH : 0, stripKnown: !stripOn || (homeStripH > 0 && homeRowsH > 0), under: homeUnder, short: mapShort, still: !!search });
  // Under the map and Open to hit, in the head: "You're at <court>?" (when Open to hit is not there to carry it), "You're
  // early" or "Bring your friends". Gone (and not mid-search): nothing under.
  const homeUnderOn = HOME_FEED && !search && ((!!currentUser && !stripOn) || early || friendsEarly);
  useEffect(() => { if (HOME_FEED && !homeUnderOn && !search) setHomeUnder(0); }, [homeUnderOn, search]);
  // Community as ONE page (DISCOVER, communityMapLook's APP_LAYOUT 'discover'; Nov 28, owner: "Discover tab and full
  // screen map"): no "Find Players | Discussions" row; under the header and the search box the map fills the page down
  // to the screen's foot, under the bar, and a SOLID sheet (the page's own ground, a hairline edge, a grab handle) rests
  // over its foot, the way Apple Maps' does (tallMap's useSheetMap, PaneScroller's `sheet`):
  //  - low: the handle and one line ("Open to hit · 5 players free in Los Angeles"), never a face over the map;
  //  - middle, the default on open: the handle, Open to hit's faces (with "You're at <court>? Light it up" over them, and
  //    "You're early" / "Bring your friends" under them, when up) and the first activity's header above the bar;
  //  - full: the friends' activity, scrolling on (People you may know and the page's other rows among it, as before).
  // Strangers' faces are only ever inside the solid sheet, with "N players free in <town>" (Apple 5.1.2(i)). A finger
  // that lands on the map never moves the sheet (mapHold); a tap on the map opens the full map exactly as before.
  // (With no city to show, the card that asks for one is short and has its buttons at its foot: no sheet then, the parts
  // stacked under it as the map-then-activity page has them, so "Add my city" is never under the sheet. `sheetOn` is for
  // what the page is given for its whole life; `sheetPage` is whether the sheet is up.)
  const sheetOn = DISCOVER && !!currentUser && !isGuest;
  const sheetPage = sheetOn && !mapCityless;
  // The low rest's one line, measured (it grows with larger text).
  const [lowLineH, setLowLineH] = useState(0);
  const sheetLowH = SHEET_HANDLE + lowLineH;
  // The middle rest: the handle, Open to hit, what sits under it, and (with nothing under it) the first activity's header.
  const sheetMidKnown = (!stripOn || homeStripH > 0) && (!homeUnderOn || homeUnder > 0);
  const sheetMidH = sheetMidKnown ? SHEET_HANDLE + (stripOn ? homeStripH : 0) + (homeUnderOn ? homeUnder + spacing.sm : SHEET_FIRST) : 0;
  const sheetMap = useSheetMap(sheetPage, { lowH: lowLineH > 0 ? sheetLowH : 0, midH: sheetMidH, still: !!search });
  // The sheet's rests while it is up (none mid-search: the results run on under the search box as before).
  const sheetRests: SheetRests | null = sheetPage && !search ? sheetMap.rests : null;
  const sheetRestsRef = useRef<SheetRests | null>(null);
  sheetRestsRef.current = sheetRests;
  const restMid = sheetRests?.mid ?? 0;
  const restFull = sheetRests?.full ?? 0;
  // Cancel out of a search with words in the box (cancelSearch): the sheet to its middle rest as soon as it is back up,
  // the frame after the page has its height again.
  const midAfterSearch = useRef(false);
  useEffect(() => {
    if (!midAfterSearch.current || restMid <= 0) return;
    midAfterSearch.current = false;
    requestAnimationFrame(() => requestAnimationFrame(() => { const r = sheetRestsRef.current; if (r) playersRef.current?.scrollTo({ y: r.mid, animated: true }); }));
  }, [restMid]);
  // The map's size: the sheet's (one page) or the map-then-activity page's.
  const mapSize = DISCOVER ? sheetMap : homeMap;
  // The search and the map, held still behind the sheet as it moves (and as an iPhone's bounce stretches the page at its
  // low rest): they move down exactly as far as the page scrolls up, until the sheet is full.
  const behindSheet = useAnimatedStyle(() => ({ transform: [{ translateY: restFull > 0 ? Math.min(restFull, playersY.value) : 0 }] }));
  // Fully up, the sheet meets the header: its corners square off and its handle goes over the last 40 points of the rise,
  // as Apple's large detent does (rounded corners and a handle flush under the header read as a seam).
  const sheetUp = useAnimatedStyle(() => {
    const t = restFull > 0 ? Math.min(1, Math.max(0, (playersY.value - (restFull - 40)) / 40)) : 0;
    return { borderTopLeftRadius: radius.lg * (1 - t), borderTopRightRadius: radius.lg * (1 - t) };
  });
  const handleUp = useAnimatedStyle(() => ({ opacity: restFull > 0 ? 1 - Math.min(1, Math.max(0, (playersY.value - (restFull - 40)) / 40)) : 1 }));
  // The low rest's line lies over Open to hit (and what is under it) on the sheet's own ground, and gives way to it over
  // the first half of the rise to the middle rest: at the low rest no face shows, not even under the glass bar.
  const lowCover = useAnimatedStyle(() => ({ opacity: restMid > 0 ? Math.min(1, Math.max(0, 1 - playersY.value / Math.max(1, restMid / 2))) : 0 }));
  // And below that line down to the screen's foot (the bar's height: sheetLowFoot), over the activity's first rows, which
  // otherwise showed under and beside the bar at the low rest wherever Open to hit is shorter than the bar is tall (or
  // not there at all). Outside the list, so it lies over the rows; it rides with the sheet and gives way as the line does.
  const lowFoot = useAnimatedStyle(() => ({
    opacity: restMid > 0 ? Math.min(1, Math.max(0, 1 - playersY.value / Math.max(1, restMid / 2))) : 0,
    transform: [{ translateY: -playersY.value }],
  }));
  // Whether the sheet is nearer its low rest (that line is what shows): what a tap and a screen reader reach there.
  const [sheetLow, setSheetLow] = useState(false);
  useAnimatedReaction(() => restMid > 0 && playersY.value < restMid / 2, (low, was) => { if (low !== was) runOnJS(setSheetLow)(low); }, [restMid]);
  // And whether it is nearer its full rest: the handle tells a screen reader which of the three rests it is at.
  const [sheetFull, setSheetFull] = useState(false);
  useAnimatedReaction(() => restFull > restMid && playersY.value > (restMid + restFull) / 2, (full, was) => { if (full !== was) runOnJS(setSheetFull)(full); }, [restMid, restFull]);
  // To one of the sheet's rests, as a drag would (the handle's tap, the low line's tap, a screen reader's swipe).
  const sheetTo = useCallback((rest: keyof SheetRests) => {
    const r = sheetRestsRef.current;
    if (r) playersRef.current?.scrollTo({ y: r[rest], animated: true });
  }, []);
  // Another page asking the sheet to a rest before coming here (sheetAsk: a session without a photo just posted). Heard
  // once the rests are known; the page is out of sight then, so it jumps.
  const sheetReady = restFull > 0;
  useEffect(() => {
    if (!sheetPage || previewSection || !sheetReady) return undefined;
    return subscribeSheetAsk((rest) => {
      takeSheetAsk();
      const r = sheetRestsRef.current;
      if (r) playersRef.current?.scrollTo({ y: r[rest], animated: false });
    });
  }, [sheetPage, previewSection, sheetReady]);
  // The rest the sheet is nearest now.
  const sheetAt = (): keyof SheetRests => {
    const r = sheetRestsRef.current;
    if (!r) return 'mid';
    const y = playersY.value;
    return Math.abs(y - r.low) <= Math.abs(y - r.mid) ? 'low' : Math.abs(y - r.mid) <= Math.abs(y - r.full) ? 'mid' : 'full';
  };
  // Over the dark map (Night, New York) the sheet's shadow is lost: a hairline in the border's tone draws its edge.
  const { dark: pageDark } = useTheme();
  // A finger that lands on the visible map never moves the sheet (the map looks pannable; a drag there did nothing for
  // the map and moved the sheet). Held from the touch down, on the animation thread, before the list can start a scroll:
  // the page's scroller stands down while it is held (PaneScroller `hold`). An upward or downward drag takes the touch
  // (so the map's own tap, which opens the full map, does not fire at the end of it); a sideways one lets go at once, so
  // swiping between the tabs from the map still works; a tap is still the map's own, untouched.
  const mapHold = useSharedValue(false);
  const mapTouch = useSharedValue({ x: 0, y: 0 });
  // What that finger did, for the map's own tap to ask (NearbyMap `tapOk`): when it landed and lifted, and whether it moved
  // past the touch slop (or something else took it). The drag taking the touch did not always stop the card's press: on a
  // normal open a drag up or down from the map still opened the full map as it lifted, 7 in 7 (simulator, Nov 28). So the
  // card asks, and only a tap opens it, exactly as before.
  const mapDrag = useSharedValue({ down: 0, up: 0, moved: false });
  const mapHoldGesture = useMemo(() => Gesture.Pan()
    .manualActivation(true)
    .onTouchesDown((e) => {
      'worklet';
      const t = e.allTouches[0];
      if (t) mapTouch.value = { x: t.absoluteX, y: t.absoluteY };
      mapHold.value = true;
      mapDrag.value = { down: Date.now(), up: 0, moved: false };
    })
    .onTouchesMove((e, manager) => {
      'worklet';
      const t = e.allTouches[0];
      if (!t) return;
      const dx = Math.abs(t.absoluteX - mapTouch.value.x);
      const dy = Math.abs(t.absoluteY - mapTouch.value.y);
      if (!mapDrag.value.moved && (dx >= 10 || dy > 8)) mapDrag.value = { ...mapDrag.value, moved: true };
      if (dx >= 10 && dx > dy) { mapHold.value = false; manager.fail(); } else if (dy > 8) manager.activate();
    })
    .onTouchesUp(() => { 'worklet'; mapHold.value = false; mapDrag.value = { ...mapDrag.value, up: Date.now() }; })
    // (Taken by something else with the finger still down, a tab swipe say: never a tap.)
    .onTouchesCancelled(() => { 'worklet'; mapHold.value = false; mapDrag.value = { ...mapDrag.value, up: Date.now(), moved: true }; })
    .onFinalize(() => { 'worklet'; mapHold.value = false; })
    // Off while there is no sheet (the card asking for a city): the page then scrolls from it as any page does.
    .enabled(sheetPage), [mapHold, mapTouch, mapDrag, sheetPage]);
  // The map's tap, asked as the finger lifts: only a tap (not moved, and lifted within MAP_TAP_MS) opens the full map.
  const mapTapOk = useCallback(() => {
    const d = mapDrag.value;
    return !d.moved && (d.up || Date.now()) - d.down < MAP_TAP_MS;
  }, [mapDrag]);
  // (The same holder whether the sheet is up or not, so the map is never built again when it comes or goes.)
  const holdOnMap = (slot: React.ReactElement) => (sheetOn ? <GestureDetector gesture={mapHoldGesture}>{slot}</GestureDetector> : slot);
  // The simulator's proof (demo builds only): "sheet at=low|mid|full" puts the sheet there; "sheetinfo" logs its numbers.
  useEffect(() => {
    if (!SIM_DRIVER || !sheetPage || previewSection) return undefined;
    const off = [
      simAction('sheet', (q) => { const r = sheetRestsRef.current; if (r) playersRef.current?.scrollTo({ y: r[(q.at === 'low' || q.at === 'full' ? q.at : 'mid') as keyof SheetRests], animated: q.animated === '1' }); }),
      simAction('sheetinfo', () => simLog(`[home] sheet ${JSON.stringify(sheetRestsRef.current)} map ${mapSize.height} low ${sheetLowH} mid ${sheetMidH} strip ${homeStripH} under ${homeUnder} barTop ${sheetMap.barTop} y ${Math.round(playersY.value)} hold ${mapHold.value}`)),
    ];
    return () => off.forEach((f) => f());
  }, [sheetPage, previewSection, mapSize.height, sheetLowH, sheetMidH, homeStripH, homeUnder, sheetMap.barTop, playersY, mapHold]);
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
        <View ref={early || friendsEarly ? undefined : leadRef} collapsable={false}>
          <UpToday compact me={currentUser} people={upToday} fill={upFill} fillTitle={homeCityName ? `Most active in ${homeCityName}` : undefined} teen={teen} locationOn={location.locationOn} checkedIn={checkIn.on} finding={location.locationOn && !ownSpot} onLocation={ownSpot || location.locationOn ? undefined : location.toggle} onCheckIn={checkIn.on ? undefined : checkIn.press} onToggle={toggleOpen} />
        </View>
      </View>
    </View>
  ) : null;
  // The iPhone's first page (HOME_FEED): Open to hit as the page's first row, right under the map (never over it: Apple
  // 5.1.2(i)), on the page's own ground, edge to edge as the map is, the map's hairline between. The same small row as
  // over the map, faces and first names, the line beside its title carrying the town ("5 free in Los Angeles":
  // belowMap); "You're at <court>? Light it up" at its top. Its height is measured on its own.
  const homeStrip = HOME_FEED && stripOn && currentUser ? (
    <View collapsable={false} style={styles.homeStrip} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== homeStripH) setHomeStripH(h); }}>
      <AtCourtPrompt onMap active={!previewSection || section === 'players'} />
      <View ref={early || friendsEarly ? undefined : leadRef} collapsable={false} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== homeRowsH) setHomeRowsH(h); }}>
        <UpToday compact belowMap saysPlayers={DISCOVER} town={homeCityName ?? myCityName ?? undefined} me={currentUser} people={upToday} fill={upFill} fillTitle={homeCityName ? `Most active in ${homeCityName}` : undefined} teen={teen} locationOn={location.locationOn} checkedIn={checkIn.on} finding={location.locationOn && !ownSpot} onLocation={ownSpot || location.locationOn ? undefined : location.toggle} onCheckIn={checkIn.on ? undefined : checkIn.press} onToggle={toggleOpen} />
      </View>
    </View>
  ) : null;
  // Community as one page (DISCOVER): the sheet's one line at its low rest, Open to hit's title and its count in words
  // ("Open to hit · 5 players free in Los Angeles"), with no face; with no Open to hit, the activity's name. Set as the
  // middle rest's row sets them: the title in the row's title type, the count muted after it (the first words to go when
  // the line is too long), so the line reads as that row's head as the one gives way to the other.
  const lowTitle = stripOn ? (!upToday.length && upFill.length && homeCityName ? `Most active in ${homeCityName}` : 'Open to hit') : 'Friends’ activity';
  const lowCount = stripOn && upToday.length ? upFreeLine(upToday, homeCityName ?? myCityName ?? undefined, true) || `${upToday.length} ${upToday.length === 1 ? 'player' : 'players'} near you` : '';
  const lowLine = lowCount ? `${lowTitle} · ${lowCount}` : lowTitle;
  // Community as one page (DISCOVER): the sheet's top, a solid panel on the page's own ground resting over the map's
  // foot: its grab handle, then Open to hit and what sits under it (the low rest's line lying over them while it is
  // low); the activity follows it in the list, each row on the same ground.
  const sheetTop = (block: React.ReactNode) => (
    <Reanimated.View style={[styles.sheetPanel, pageDark && styles.sheetEdge, { marginTop: -(sheetMap.barTop + sheetLowH + HEAD_GAP) }, sheetUp]}>
      {/* The handle: a drag anywhere on the sheet moves it; a tap here (or a screen reader's swipe up or down) moves it a rest. */}
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel="Friends’ activity"
        accessibilityValue={{ text: sheetLow ? 'Low' : sheetFull ? 'Full' : 'Middle' }}
        accessibilityHint="Swipe up or down to show more or less"
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => { const at = sheetAt(); if (e.nativeEvent.actionName === 'increment') sheetTo(at === 'low' ? 'mid' : 'full'); else sheetTo(at === 'full' ? 'mid' : 'low'); }}
        onPress={() => { const at = sheetAt(); sheetTo(at === 'low' ? 'mid' : at === 'mid' ? 'full' : 'mid'); }}
        // A finger's height to tap (the band itself is the handle's 17).
        hitSlop={{ top: 14, bottom: 13 }}
        style={styles.sheetGrab}
      >
        <Reanimated.View style={[styles.sheetHandle, handleUp]} />
      </Pressable>
      <View collapsable={false} style={{ minHeight: lowLineH }}>
        <View accessibilityElementsHidden={sheetLow} importantForAccessibility={sheetLow ? 'no-hide-descendants' : 'auto'} pointerEvents={sheetLow ? 'none' : 'auto'}>
          {homeStrip}
          {block ? <View style={styles.sheetUnder}>{block}</View> : null}
        </View>
        <Reanimated.View pointerEvents={sheetLow ? 'auto' : 'none'} accessibilityElementsHidden={!sheetLow} importantForAccessibility={sheetLow ? 'auto' : 'no-hide-descendants'} style={[styles.sheetLowCover, lowCover]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={lowLine}
            accessibilityHint="Shows who"
            onPress={() => sheetTo('mid')}
            onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== lowLineH) setLowLineH(h); }}
            style={styles.sheetLowPress}
          >
            <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.sheetLowText}>{lowTitle}{lowCount ? <Text style={styles.sheetLowCount}>{` · ${lowCount}`}</Text> : null}</Text>
          </Pressable>
        </Reanimated.View>
      </View>
    </Reanimated.View>
  );
  // Hits: someone wants a game, yours first, then near you. Posting one is right here.
  const hitsSection = () => (
    <View style={styles.hits}>
      <View style={styles.hitsHead}>
        <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.playersTitle}>Open hits</Text>
        {/* Nothing open: the section says so in one muted line under its title, the way a section opens. */}
        {listedHits.length ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersBody}>{hitsForFriends ? 'None from your friends yet.' : 'None at courts near you yet.'}</Text>}
      </View>
      {/* The way to post one (Oct 7): a field at the top of the list, not a small link beside
          the title. With nothing open and a public court close by, it starts the hit at that
          court; then the note under it says what happens next ("Pick a time" when the court
          is already picked). "Post a hit", not just "Post", for a screen reader: a post
          elsewhere is a photo or clip. */}
      {(() => {
        const court = !listedHits.length ? promptCourt : null;
        const who = hitsForFriends ? 'Friends who follow you' : 'Players';
        return (
          <PostHitField
            label={court ? `Play at ${labelOf(court)}?` : 'Looking for a hit?'}
            accessibilityLabel={court ? `Post a hit at ${labelOf(court)}` : 'Post a hit'}
            onPress={() => (court ? playHere({ id: court.id, name: labelOf(court), lat: court.lat, lng: court.lng }) : router.push('/hit-request/new'))}
            note={listedHits.length || LESS_AI ? null : `${court ? 'Pick a time' : 'Post a time and place'}. ${who} can tap I’m in, and a chat opens to sort out the rest.`}
          />
        );
      })()}
      {/* Cards fold in and out (a hit posted or called off, More open hits) and the rest glide (Oct 22 sweep, item 7). */}
      <FoldList items={shownHits} keyOf={hitKey} gap={spacing.md} render={({ hit, miles }) => <HitCard hit={hit} miles={miles} {...(hitTip?.hitId === hit.id ? { tip: hitTip.tip, tipReady: hitTipReady, tipAt: '/discuss', restKey: section } : {})} />} />
      {moreHits ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: moreHitsOpen }} onPress={() => setMoreHitsOpen((o) => !o)} hitSlop={6} style={({ pressed }) => [styles.further, pressed && { opacity: PRESS_DIM }]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.furtherText}>{moreHitsOpen ? 'Fewer open hits' : `More open hits (${moreHits})`}</Text>
          <Ionicons name={moreHitsOpen ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textMuted} />
        </Pressable>
      ) : null}
      {listedFurther.length ? (
        <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: furtherOpen }} onPress={() => setFurtherOpen((o) => !o)} hitSlop={6} style={({ pressed }) => [styles.further, pressed && { opacity: PRESS_DIM }]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.furtherText}>Further away ({listedFurther.length})</Text>
            <Ionicons name={furtherOpen ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textMuted} />
          </Pressable>
          <FoldList items={furtherOpen ? listedFurther : NO_HITS} keyOf={hitKey} gap={spacing.md} render={({ hit, miles }) => <HitCard hit={hit} miles={miles} />} />
        </>
      ) : null}
    </View>
  );
  // The iPhone's first page (HOME_FEED): Open hits as one row among the activity, read the way its rows read: the first
  // two hits on hairlines (not cards inside a section inside a feed), then one full-width row that opens the rest in
  // place (the ones further away after them, under a small label). No "Looking for a hit?" box here: Up to hit on the
  // map and the bar's + already post one. With no hit anywhere the row is left out.
  const [homeHitsOpen, setHomeHitsOpen] = useState(false);
  const homeHitsRow = () => {
    const near = homeHitsOpen ? listedHits : listedHits.slice(0, HOME_HITS_SHOWN);
    const far = homeHitsOpen || !listedHits.length ? listedFurther : NO_HITS;
    const rest = listedHits.length - near.length + listedFurther.length - far.length;
    const label = homeHitsOpen ? 'Show fewer' : listedHits.length > HOME_HITS_SHOWN ? `See all ${listedHits.length} open hits` : `See ${listedFurther.length} further away`;
    const line = (i: number) => [styles.homeHit, i > 0 && styles.homeHitLine];
    return (
      <View>
        <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.homeRowTitle}>Open hits</Text>
        {near.map(({ hit, miles }, i) => <View key={hit.id} style={line(i)}><HitCard flat hit={hit} miles={miles} /></View>)}
        {far.length ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.homeFurther, near.length > 0 && styles.homeHitLine]}>Further away</Text> : null}
        {far.map(({ hit, miles }, i) => <View key={hit.id} style={line(i)}><HitCard flat hit={hit} miles={miles} /></View>)}
        {rest > 0 || homeHitsOpen ? (
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: homeHitsOpen }} onPress={() => setHomeHitsOpen((o) => !o)} style={({ pressed }) => [styles.homeMore, pressed && styles.playerPressed]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.homeMoreText}>{label}</Text>
            <Ionicons name={homeHitsOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
          </Pressable>
        ) : null}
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
          <Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={52} ring={user.isCoach} />
          <View style={[styles.playerBody, styles.playerFollowBody, index > 0 && styles.playerLine]}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <View style={styles.playerTop}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerName} numberOfLines={1}>{user.name}</Text><OfficialCheck userId={user.id} size={14} style={{ marginLeft: -4 }} /><LevelPill profile={user.profile} userId={user.id} small /></View>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerMeta} numberOfLines={1}>{[formatSpotMiles(miles, rough), seenAt ? agoLabel(seenAt) : null, isOpenToHitNow(user) ? 'open to hit' : null].filter(Boolean).join(' · ')}</Text>
            </View>
            <FollowPill small soft={LESS_AI_ROUND2} following={followingIds.includes(user.id)} userId={user.id} onPress={() => followRow(user.id)} name={user.name.split(' ')[0]} />
          </View>
        </Pressable>
      ))}
      {/* In your town by their profile: the town where a friend's row says how far; Show all unfolds the rest. */}
      <FoldList items={nearOpen ? townNear : townNear.slice(0, NEW_SHOWN)} keyOf={townRowKey} render={({ user, town }, index) => (
        <Pressable accessibilityRole="link" accessibilityLabel={`${user.name}, ${town}, open profile`} onPress={() => router.push(`/user/${user.id}`)} style={({ pressed }) => [styles.player, pressed && styles.playerPressed]}>
          <Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={52} ring={user.isCoach} />
          <View style={[styles.playerBody, styles.playerFollowBody, (index > 0 || nearPlayers.length > 0) && styles.playerLine]}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <View style={styles.playerTop}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerName} numberOfLines={1}>{user.name}</Text><OfficialCheck userId={user.id} size={14} style={{ marginLeft: -4 }} /><LevelPill profile={user.profile} userId={user.id} small /></View>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerMeta} numberOfLines={1}>{[town, isOpenToHitNow(user) ? 'open to hit' : null].filter(Boolean).join(' · ')}</Text>
            </View>
            <FollowPill small soft={LESS_AI_ROUND2} following={followingIds.includes(user.id)} userId={user.id} onPress={() => followRow(user.id)} name={user.name.split(' ')[0]} />
          </View>
        </Pressable>
      )} />
      {townNear.length > NEW_SHOWN ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: nearOpen }} onPress={() => setNearOpen((o) => !o)} hitSlop={6} style={({ pressed }) => [styles.further, pressed && { opacity: PRESS_DIM }]}>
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
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: false }} onPress={() => setElsewhereOpen(true)} hitSlop={6} style={({ pressed }) => [styles.further, pressed && { opacity: PRESS_DIM }]}>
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
              <Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={52} ring={user.isCoach} />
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
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: newOpen }} onPress={() => setNewOpen((o) => !o)} hitSlop={6} style={({ pressed }) => [styles.further, pressed && { opacity: PRESS_DIM }]}>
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
  const homeSlots: FeedSlot[] = HOME_FEED && !search ? [
    ...(listedHits.length || listedFurther.length ? [{ key: 'hits', after: HOME_SLOT_AFTER.hits, node: homeHitsRow() }] : []),
    ...(courtsShown ? [{ key: 'courts', after: HOME_SLOT_AFTER.courts, node: <View style={styles.courtsPair}>{yourCourts(0)}{courtsBlock(0)}</View> }] : []),
    ...(boardShown ? [{ key: 'board', after: HOME_SLOT_AFTER.board, node: <CityBoardPreview /> }] : []),
    ...(nearPlayers.length || townNear.length ? [{ key: 'near', after: HOME_SLOT_AFTER.near, node: nearSection() }] : []),
    ...(newPlayers.length ? [{ key: 'new', after: HOME_SLOT_AFTER.new, node: <View>{newSection()}</View> }] : []),
  ] : NO_SLOTS;
  // A guest (guest mode, Oct 17): open hits and courts near them, never the players map or people.
  const content = (pane:string) => (pane === 'players' && isGuest ? <GuestFindPlayers /> : pane === 'players' ? <View style={{ gap: HEAD_GAP }}>
        {/* (One page, DISCOVER: the search and the map, held still behind the sheet as it moves.) */}
        <BehindSheet on={sheetOn} style={behindSheet}>
        {/* Cancel beside the box while you search, the way iPhone search boxes do: one tap clears it, puts the keyboard away and brings the map back (Oct 5, owner: "there should be an easier way to exit here"). */}
        {/* (One page: a tap in the box first lowers the sheet to its low rest, so the results start right under the box.) */}
        <View style={styles.searchRow}>
          <View style={styles.searchWrap}>
            <Ionicons name="search" size={17} color={colors.textFaint} style={styles.searchIcon} />
            <TextBox maxFontSizeMultiplier={TextScale.TITLE} ref={searchInput} accessibilityLabel="Search players, courts or places" placeholder={largeText ? 'Search players or courts' : 'Search players, courts or places'} placeholderTextColor={colors.textFaint} value={search} onChangeText={setSearch} onFocus={() => { setSearching(true); if (sheetPage) playersRef.current?.scrollTo({ y: 0, animated: true }); }} onBlur={() => setSearching(false)} returnKeyType="search" style={[styles.search, search ? styles.searchWithClear : null]} />
            {/* The (x) fades in and out rather than snapping (Oct 22 sweep, item 46). */}
            {search ? (
              <Reanimated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={styles.searchClear}>
                <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => setSearch('')}>
                  <Ionicons name="close-circle" size={18} color={colors.textFaint} />
                </Pressable>
              </Reanimated.View>
            ) : null}
          </View>
          {/* Cancel slides in beside the box as the box narrows, and out again (Oct 22 sweep, item 46: it popped in and the box jumped). */}
          <SearchCancel shown={searching || !!search} onPress={cancelSearch} />
        </View>
        {currentUser ? (pane === 'players'
          // Live while the tab is on show, beside Discussions too, so it is already drawn when it slides in.
          // Kept (hidden, not taken down) while you search, so clearing the search finds it already drawn
          // instead of building a new map in front of you (Oct 22, owner: "The map blips in").
          // Its own view always (collapsable), so hiding it only changes how it looks, never where it is mounted.
          ? holdOnMap(<View collapsable={false} pointerEvents={search ? 'none' : 'auto'} accessibilityElementsHidden={!!search} importantForAccessibility={search ? 'no-hide-descendants' : 'auto'} style={search ? styles.mapHidden : null} onLayout={HOME_FEED ? mapSize.onSlotLayout : MAP_OVERLAY ? tallMap.onSlotLayout : undefined}><NearbyMap visible={(!previewSection || section === 'players') && !search} inView={mapInView} me={currentUser} players={players} at={detectedCoords} locationOn={location.locationOn} locating={location.locating} onToggleLocation={location.toggle} onOpen={id => router.push(`/user/${id}`)} onExpand={() => router.push('/map')} grow hitCount={openHits.length} inviting={early} {...(HOME_FEED ? { edge: true, cardHeight: mapSize.height, onCityless: setMapCityless, ...(sheetPage && sheetMap.cover > 0 ? { cardCover: sheetMap.cover } : null), ...(sheetPage ? { tapOk: mapTapOk } : null) } : MAP_OVERLAY ? { edge: true, cardHeight: tallMap.height, cardCover: mapCover, foot: mapStrip, onCityless: setMapCityless } : null)} />{sheetPage ? null : homeStrip}</View>)
          // The same footprint, empty: keeps the list from jumping when the map mounts on arrival.
          : search ? null : <View style={styles.mapStandIn} />) : null}
        </BehindSheet>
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
            {!search && early ? <FirstReveal order={0}><EarlyInvite city={earlyCity} court={inviteCourt} leadRef={leadRef} /></FirstReveal> : null}
            {!search && friendsEarly ? <FirstReveal order={0}><EarlyInvite friends city={myCityName} court={null} leadRef={leadRef} /></FirstReveal> : null}
          </>;
          // The iPhone's first page (HOME_FEED): held together and measured with the gap above them, so the map leaves
          // them room above the bar.
          const block = HOME_FEED ? (homeUnderOn ? <View style={styles.homeUnder} onLayout={(e) => { const room = Math.round(e.nativeEvent.layout.height) + HEAD_GAP; if (room !== homeUnder) setHomeUnder(room); }}>{under}</View> : null) : under;
          // One page (DISCOVER): they are on the sheet, under Open to hit (never mid-search: the results follow the box).
          if (sheetPage) return search ? null : sheetTop(block);
          return block;
        })()}
        {/* Open to hit: you first (one tap, never Location; hold to pick until when and how far), then who near you is open. */}
        {currentUser && !search && showUpToday && !stripOn ? (
          // Never folded away by the phone's renderer: with players around, the tutorial's first tip lights this row.
          <FirstReveal order={0}><View ref={early || friendsEarly ? undefined : leadRef} collapsable={false}>
            {/* "Turn on Location" only while it is off: with it on and no spot yet, the row waits for one (the switch would have turned it off). */}
            <UpToday me={currentUser} people={upToday} fill={upFill} fillTitle={homeCityName ? `Most active in ${homeCityName}` : undefined} teen={teen} locationOn={location.locationOn} checkedIn={checkIn.on} finding={location.locationOn && !ownSpot} onLocation={ownSpot || location.locationOn ? undefined : location.toggle} onCheckIn={checkIn.on ? undefined : checkIn.press} onToggle={toggleOpen} />
          </View></FirstReveal>
        ) : null}
        {/* People you may know (admins first, Oct 28): people who follow you to follow back, then people you may know.
            People first: under Up to hit / "Most active in <city>", above the city board. */}
        {/* (On the iPhone's first page, HOME_FEED, it is the activity's follow block instead: HomePane.) */}
        {!search && pymk && !HOME_FEED ? <FirstReveal order={0}><PeopleYouMayKnow model={pymk} /></FirstReveal> : null}
        {/* City boards (admins first): the month's board, in the invite card's place for a quiet area.
            People first (Oct 28, owner): it sits under Up to hit / "Most active in <city>", not above it. */}
        {!search && boardShown && !HOME_FEED ? <FirstReveal order={0}><CityBoardPreview /></FirstReveal> : null}
        {/* A quiet area leads with where to play (your courts, then the others
            near you); once it has open hits, they come first, and Your courts
            follows them, since its "Hit today" badges repeat those cards. */}
        {/* (On the iPhone's first page, HOME_FEED, these and the parts below are rows among the activity: homeSlots.) */}
        {HOME_FEED ? null : courtsAt(true)}
        {/* Hits: someone wants a game, yours first, then near you. Posting one is right here. */}
        {!search && !HOME_FEED ? <FirstReveal order={openHits.length ? 1 : 3}>{hitsSection()}</FirstReveal> : null}
        {HOME_FEED ? null : courtsAt(false)}
        {search && (foundPlayers.length || courtMatches.length || placeMatches.length) ? <View style={styles.playersHead}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersTitle}>Players</Text>
          {/* Players first (Oct 22 sweep, item 6): they are known the moment you type, so nothing that arrives later lands above them. A court matched but no one did: one quiet line, not a big empty state under the court that was found. */}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersBody}>{foundPlayers.length ? `${foundPlayers.length} ${foundPlayers.length === 1 ? 'match' : 'matches'}` : `No players named “${search.trim()}”`}</Text>
        </View> : null}
        {search ? foundPlayers.map((user, index) => <Pressable key={user.id} accessibilityRole="link" onPress={() => router.push(`/user/${user.id}`)} style={({ pressed }) => [styles.player, pressed && styles.playerPressed]}>
          <Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={52} ring={user.isCoach} />
          <View style={[styles.playerBody, index > 0 && styles.playerLine]}>
            <View style={styles.playerTop}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerName} numberOfLines={1}>{user.name}</Text><OfficialCheck userId={user.id} size={14} style={{ marginLeft: -4 }} /><LevelPill profile={user.profile} userId={user.id} small /></View>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerMeta} numberOfLines={1}>@{user.handle}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textFaint} style={styles.playerChevron} />
        </Pressable>) : null}
        {/* Courts by name, under the players, once two letters are typed. Courts from further away come a beat
            later: below the players, they only ever add rows under the one you were about to tap (Oct 22 sweep, item 6). */}
        <Fold open={!!search && courtMatches.length > 0} appear gap={16}>
          <View>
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
          </View>
        </Fold>
        {/* Places by name, last: a city, an address or a park, each opening the map there. The world's answer comes
            a moment after typing stops, so it only ever unfolds at the end of the list (Oct 22 sweep, item 6). */}
        <Fold open={!!search.trim() && placeMatches.length > 0} appear gap={16}>
          <View>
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
          </View>
        </Fold>
        {search && !foundPlayers.length && !courtMatches.length && !placeMatches.length && !placeSearch.searching ? <EmptyState title={`Nothing matches “${search.trim()}”`} body={placeSearch.failed ? 'Places can’t be searched right now. Try a player’s or a court’s name.' : 'No players, courts or places found. Try a name, a city or a park.'} /> : null}
        {/* Near you: friends checked in within 30 miles (only friends since migration 189), with how far, then the players
            whose profile town is yours (migration 190), by their town only: the same "near" as the map's Near me. */}
        {!search && !HOME_FEED && (nearPlayers.length || townNear.length) ? nearSection() : null}
        {search || HOME_FEED ? null : newSection()}
      </View> : (
        // Discussions (features/community/DiscussionsSection: split out on Nov 28 so the iPhone's Discover tab can show it
        // without a second copy of this page), exactly as before.
        <DiscussionsSection tab="/discuss" preview={!!previewSection} shown={section === 'discussions'} offsetY={threadsY} />
      ));

  // On a computer the row and each section's words keep to the page's column; the sections still scroll across the whole window.
  const column = isPhone ? undefined : LAYOUT.soloColumn;
  // The iPhone's first page: one list, the search, the map and Open to hit its head, the friends' activity under them.
  // (One page, DISCOVER: the map fills the page and the rest is a sheet over its foot: `sheet`, `hold`.)
  const homePane = HOME_FEED ? (
    <HomePane key="players" memoryKey="discuss:players" active={section === 'players'} scrollRef={playersRef} offsetY={playersY} inStrip={playersStrip} onRefresh={refresh} column={column} onViewHeight={mapSize.onPaneHeight}
      feedOn={!!currentUser && !isGuest && !search && !(pictureOnly && previewSection !== 'players')} paused={!!previewSection || section !== 'players'}
      follow={homeFollow}
      slots={homeSlots}
      {...(DISCOVER ? { sheet: sheetRests, hold: sheetOn ? mapHold : undefined } : null)}
    >{pictureOnly && previewSection !== 'players' ? null : content('players')}</HomePane>
  ) : null;
  return (
    <Reanimated.View style={[styles.growHost, growStyle]}>
    <View ref={growRef} collapsable={false} style={styles.growHost}>
    <Screen memoryKey="discuss" wash scroll={false} scrollsInside padded={false} unconstrained
      title="Community"
      right={isGuest ? <GuestSignIn /> :
        // Bell, chats, search: the same order as Profile (bell, chats, then the page's own button), so both pages match.
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          {/* What's new for you (likes, follows, replies), on the page the app opens on. */}
          <NotificationButton size={25} />
          {/* Your chats. Pulled out by its padding so the icons sit evenly spaced. */}
          <InboxButton size={27} />
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={DISCOVER ? 'Search players' : 'Search discussions and players'}
            // From Find Players the search opens on players; from Discussions on everything.
            onPress={() => router.push(section === 'players' ? { pathname: '/search', params: { scope: 'players' } } : '/search')}
            hitSlop={8}
          >
            <Ionicons name="search" size={23} color={colors.text} />
          </Pressable>
        </View>
      }
    >
      {/* First, so everything else covers it: where a phone draws Courts near you's little maps, one at a time, while this page is on show (the chat's own way). */}
      {previewSection || peekLook !== 'N' ? null : <CourtsNearSnapshots />}
      {/* Community as one page (DISCOVER): the map's page alone, with no row over it (Discussions is Discover's). */}
      {DISCOVER ? <View style={styles.onePage}>{homePane}{sheetPage ? <Reanimated.View pointerEvents={sheetLow ? 'auto' : 'none'} style={[styles.sheetLowFoot, { height: sheetMap.barTop }, lowFoot]} /> : null}</View> : <>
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
          HOME_FEED ? homePane : <PaneScroller key="players" memoryKey="discuss:players" active={section === 'players'} scrollRef={playersRef} offsetY={playersY} inStrip={playersStrip} onRefresh={refresh} column={column} onViewHeight={MAP_OVERLAY ? tallMap.onPaneHeight : undefined}>{pictureOnly && previewSection !== 'players' ? null : content('players')}</PaneScroller>,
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
}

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
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel search" hitSlop={8} onPress={onPress} focusable={shown} onLayout={(e) => { width.value = e.nativeEvent.layout.width; }} style={styles.cancelButton}>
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
function HomePane({ feedOn, paused, follow, slots, onRefresh, children, sheet, ...pane }: Omit<PaneScrollerProps, 'list'> & { feedOn: boolean; paused: boolean; follow: React.ReactNode; slots: FeedSlot[] }) {
  const { remoteLoaded } = useApp();
  const styles = useThemedStyles(styleDefinitions);
  // Always 'gallery-rollup' here (Nov 28, owner: "Gallaty+ friends played"), whatever the Feed tab's Activities shows.
  const { list, showStart, nearCount, nearAuthors, ready } = useGalleryPosts(true);
  const sessions = list.length;
  const startShown = !paused && feedOn;
  // Kept as it is between unrelated draws, so the activity's rows are not all drawn again for nothing.
  const start = useMemo(() => follow ?? (showStart ? <ActivitiesStart inList topInset={0} bottomInset={spacing.lg} nearCount={nearCount} sessions={sessions} shown={startShown} onTop /> : null), [follow, showStart, nearCount, sessions, startShown]);
  // The posts are in: the store's own, not just the phone's copy from last time (the page's rows past them can show).
  const postsIn = ready && (remoteLoaded || !isSupabaseConfigured);
  const feed = useGalleryInPage({ posts: list, rollup: true, nearCount, near: nearAuthors, paused: paused || !feedOn, postsIn, start, slots });
  const { reopen } = feed;
  const pull = useMemo(() => (onRefresh ? async () => { try { return await onRefresh(); } finally { reopen(); } } : undefined), [onRefresh, reopen]);
  // Community as one page (DISCOVER, `sheet`): every row on the page's own ground, so the map behind never shows between them.
  const sheetMode = sheet !== undefined;
  const feedRender = feed.renderItem;
  const solidRender = useCallback((info: { item: InPageRow; index: number }) => <View style={styles.solidRow}>{feedRender(info as never)}</View>, [feedRender, styles]);
  const rows: PaneList<InPageRow> = { data: feedOn ? feed.data : NO_ROWS, renderItem: sheetMode ? solidRender : feed.renderItem, keyExtractor: feed.keyExtractor, onEndReached: feedOn ? feed.onEndReached : undefined, onViewableItemsChanged: feed.onViewableItemsChanged, viewabilityConfig: feed.viewabilityConfig };
  // A photo tapped full screen (the gallery's viewer, its own full-screen layer) beside the list, which never moves under it.
  return <><PaneScroller {...pane} onRefresh={pull} list={rows} {...(sheetMode ? { sheet } : null)}>{children}</PaneScroller>{feed.viewerNode}</>;
}

/** One page (DISCOVER): the search and the map, one view held still behind the moving sheet (otherwise just as they are). */
function BehindSheet({ on, style, children }: { on: boolean; style: React.ComponentProps<typeof Reanimated.View>['style']; children: React.ReactNode }) {
  return on ? <Reanimated.View style={[{ gap: HEAD_GAP }, style]}>{children}</Reanimated.View> : <>{children}</>;
}

const styleDefinitions = StyleSheet.create({
  // Community as one page (DISCOVER): the map's page under the header, no row.
  onePage: { flex: 1 },
  // The sheet's top, solid on the page's own ground, its top corners rounded as Apple Maps' are, a soft shadow onto the
  // map in the theme's own scrim colour (never a fixed black); its grab handle a small pill in the border's stronger tone.
  sheetPanel: { marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg, backgroundColor: colors.bg, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, shadowColor: colors.overlay, shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: -2 } },
  // On a dark page the shadow is lost on the dark map: a hairline in the border's tone draws its edge instead.
  sheetEdge: { borderTopWidth: StyleSheet.hairlineWidth, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  sheetGrab: { height: SHEET_HANDLE, alignItems: 'center', justifyContent: 'center', paddingTop: 4, marginHorizontal: -spacing.lg },
  sheetHandle: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong },
  // "You're early" / "Bring your friends" under Open to hit on the sheet.
  sheetUnder: { paddingTop: HEAD_GAP },
  // The low rest's line, over Open to hit on the sheet's own ground (edge to edge, as Open to hit runs), at its top.
  sheetLowCover: { position: 'absolute', top: 0, left: -spacing.lg, right: -spacing.lg, bottom: 0, paddingHorizontal: spacing.lg, backgroundColor: colors.bg },
  // Under that line at the low rest, from the bar's top to the screen's foot (its height given: the bar's), over the rows.
  sheetLowFoot: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.bg },
  sheetLowPress: { minHeight: 44, justifyContent: 'center' },
  // The title as Open to hit's own over the sheet (UpToday's compact title), the count in the body's muted words.
  sheetLowText: { ...typography.heading, color: colors.text },
  sheetLowCount: { ...typography.body, letterSpacing: 0, color: colors.textMuted },
  solidRow: { backgroundColor: colors.bg },
  // The iPhone's first page (HOME_FEED): Open to hit under the map, edge to edge on the page's own ground (the map's
  // hairline above it), a little tighter above and below than over the map, as the approved big-map picture
  // (design/home-map-feed '3': HOME_STRIP_PAD); the activity's band follows it.
  homeStrip: { marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg, paddingTop: HOME_STRIP_PAD.top, paddingBottom: HOME_STRIP_PAD.bottom, backgroundColor: colors.bg },
  // What else sits under them in the head ("You're early"…), held together to be measured.
  homeUnder: { gap: HEAD_GAP },
  // People you may know as the activity's follow block: in the page's margins, its cards' row running to the edges.
  homeFollow: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  // Open hits as a row among the activity (homeHitsRow): its title as People you may know's, the hits on hairlines
  // running to the screen's edges, the words in the page's margins, and one full-width row that opens the rest.
  homeRowTitle: { ...typography.heading, color: colors.text, marginTop: spacing.sm, marginBottom: spacing.xs },
  homeHit: { marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg },
  homeHitLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  homeFurther: { ...typography.smallStrong, color: colors.textMuted, marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: 2 },
  homeMore: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, marginHorizontal: -spacing.lg, marginBottom: -spacing.lg, paddingHorizontal: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  homeMoreText: { ...typography.bodyStrong, color: colors.text },
  // The page, as one view the check-in zoom can photograph (phone) or push in (browser).
  growHost: { flex: 1 },
  hits: { gap: spacing.md },
  courtsPair: { gap: 16 },
  hitsHead: { gap: 3, paddingTop: spacing.sm },
  // One quiet line that opens more hits: the rest of the near ones, or those beyond 25 km.
  further: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 4 },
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
  mapHidden: Platform.OS === 'web' ? { display: 'none' } : { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 },
  // Open to hit on the iPhone's Community map (MAP_OVERLAY): a panel along the map's foot, 8 in from the screen's edges.
  mapStrip: { position: 'absolute', left: spacing.sm - spacing.lg, right: spacing.sm - spacing.lg, bottom: 0, paddingHorizontal: spacing.lg - spacing.sm, paddingTop: STRIP_TOP },
  mapStripFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  // The map card's own height, so nothing jumps when the card takes its place.
  mapStandIn: { height: CARD_HEIGHT, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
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
  near: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.brandDim },
  nearText: { ...typography.caption, fontSize: 11, color: colors.brand, letterSpacing: 0 },
  playerChevron: { marginRight: spacing.lg },
  // A row with Follow at its end: the words take the room, the pill keeps the page's right margin.
  playerFollowBody: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingRight: spacing.lg },
});

export default asTabRoute<{ previewSection?: string }>(Discuss, '/discuss');
