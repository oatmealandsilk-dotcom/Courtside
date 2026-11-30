import * as haptics from '@/lib/haptics';
import { themes, useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AppState, PixelRatio, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image as PhotoImage } from 'expo-image';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import { File, Paths } from 'expo-file-system';
import Reanimated, { Easing, FadeOut, cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { router, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CardCredit, ChipsNoteLine, CitylessCard, CourtSheet, CourtsZoomNote, FilterChips, HitSheet, ListCrown, PIN_FIT_TOP, YouSheet, MapButtons, MapTopBar, PlaceSheet, PlayerSheet, PlayersPill, PlayersSheet, PreviewOverlay, WhereCard } from '@/components/map/MapChrome';
import { CardStage } from '@/components/map/CardStage';
import { warmMapEngine } from '@/components/map/engineCopy';
import { MapCanvas, type CanvasMarker, type MapCanvasHandle, type MapLoadStatus, type MapVeil } from '@/components/map/MapCanvas';
import { MAP_LOADING, softShotAllowed, MAP_REVEAL_MS, MapCardFailed, MapCardLoading, MapLoadPill } from '@/components/map/MapLoadState';
import { MIN_SHOT_BYTES, cardCaptureBroken, cardHint, hasCardShot, hasTallShot, hashText, keepTallShot, loadCardShots, peekCardShot, peekPlaceShot, peekTallShot, peopleShotsVersion, saveCardShot, saveStreetsShot, setCardHint, shotKey, useCardShots, forgetPlaces, type CardHint } from '@/components/map/cardShot';
import { useCardOnScreen, useHeldCardPlace } from '@/components/map/cardHold';
import { CARD_HEIGHT, CARD_ZOOM, cardOffset, liftedCenter, onCard } from '@/components/map/cardFit';
import { STYLE, cardLook, lookFor } from '@/components/map/look';
import { MAP_PIN_CSS, clusterTemplates, courtLift, youLift } from '@/components/map/markers';
import { mapMarkers, onTheCard } from '@/components/map/pinList';
import { glowKey, useCourtGlow } from '@/features/places/lightUp';
import { playedTodayKey } from '@/features/places/playedToday';
import { usePlayedToday } from '@/features/places/usePlayedToday';
import { livePin } from '@/features/activity/liveSession';
import type { NearbyMapProps } from '@/components/NearbyMap.types';
import { placeZoom } from '@/features/places/geocode';
import { milesBetween } from '@/features/players/geo';
import { COURTS_MIN_ZOOM, useMapModel, type Listed, type MapFilter } from '@/features/players/mapModel';
import { MAP_OLD_MIDDLE, MAP_ON_TOWN } from '@/features/community/headingTweaks';
import { askWhoSeesYou, canChooseVisibility, nearbyLock, onTeenMap, type NearbyLock } from '@/features/players/mapPrivacy';
import type { CourtRow } from '@/features/players/courts';
import type { Weather } from '@/lib/weather';
import { useCheckIn, useOpenToHitToggle, type CheckInControl, type CheckInZoomHooks } from '@/features/players/useLocationToggle';
import { useFindPlayersVisit, tipVisit, upToHitTipOn } from '@/features/players/upToHitTip';
import { useNoOneReaskDue } from '@/features/players/noOneReask';
import { tipWaiting } from '@/features/tips/tips';
import { useTourOpen } from '@/features/tour/tourStore';
import { CHECKIN_ZOOM, lightUpZoom, setLightUpZoom, swoopShape, swoopTo, useCheckInZoom, useMapSwoop } from '@/features/players/checkInZoom';
import type { LatLng } from '@/features/players/positions';
import { CHROME_AFTER_MS, CHROME_MS, COVER_MS, GROW_SWOOP_MS, GrowAwayContext, HANDOFF_MS, REVEAL_MAX_MS, REVEAL_MS, aimGrow, aimGrowAt, armGrow, armQuick, endGrow, growArmed, growCamera, growFollow, growHandOver, growHost, growPlan, growTAt, labelsOut, setGrowPlan, startGrow, startSlip, useGrowClear, useGrowPicture, type GrowPlan, type Rect } from '@/features/players/mapGrow';
import { V7, V7_WARM_MID, coverU, metresApart, useV7ChromeControl, v7Arrival, v7Arrived, v7Away, v7ChromeNow, v7Drop, v7Flying, v7ForceHand, v7Geo, v7Held, v7Hold, v7Later, v7Layer, v7Lock, v7Move, v7NextLock, v7Offer, v7OffHand, v7OnHand, v7OnLanded, v7Pushed, v7Reset, v7SetChrome, v7SetChromeControl, v7SetHanded, v7SetOverlay, v7SetPushed, v7SetRouteUp, v7SetTarget, v7Target, v7Ui, type V7Chrome, type V7Params } from '@/features/players/zoomV7';
import { zoomGo, zoomHanded, zoomMark, zoomNote as zoomWord, zoomPath, zoomTap, type ZoomReason } from '@/features/players/zoomTiming';
import { SIM_DRIVER, simAction, simLog } from '@/lib/simDriver';
import { askToHit } from '@/features/players/courtLink';
import { isOpenToHit } from '@/features/players/openToHit';
import { useOpenClock } from '@/features/players/useOpenClock';
import { useWeather } from '@/features/players/useWeather';
import { show as showToast } from '@/lib/toast';
import { confirmUnfollow } from '@/lib/confirm';
import { useApp } from '@/store/AppContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import { curtainState, useStartMapHold } from '@/features/feed/warmup';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useAndroidBack } from '@/lib/androidBack';
import { useIsFocusedLater, useIsFocusedNow } from '@/lib/useIsFocused';
import { MOVE_IN_PARAM, ZoomLink, ZoomSourceBox, ZoomTargetBox, mapBridgeLinked, mapCloseClipOn, mapSettleOn, moveInLinked, setMoveInClosing, useMapBridge, useMapZoom } from '@/features/motion/moveIn';
import { MAP_TALL_MARGIN, PAGE_PIC_MAX_MS, handMapMoveIn, mapMiddle, type PagePicture } from '@/features/players/mapMoveIn';
import { mapTimingFile, mapTimingMark, mapTimingNote, mapTimingStart } from '@/features/players/mapMoveInTiming';
import { colors, radius, spacing } from '@/theme';

const HEIGHT = CARD_HEIGHT;
/** No pins (one list, so a card without the zoom never hands on a new empty one). */
const NO_MARKERS: CanvasMarker[] = [];
/** How far in the map starts: roughly a city. */
const CITY_ZOOM = 11.5;
/** Close enough to read street names, when the map goes to someone. */
const CLOSE_ZOOM = 13.5;
/** Moving in: the card's own map takes in what changed while the full map covered it this long after it is back (the shrink landed). */
const FREEZE_AFTER_MS = 700;
/** ...or this long after a tap whose full map never covered it. */
const FREEZE_UNUSED_MS = 3000;
/** Moving in: the card's picture over the full map's middle goes once its streets have drawn and it has landed, over this long. */
const MOVE_COVER_OUT_MS = 220;
/** ...and comes back over it this quickly as it shrinks away, so it lands in the card as the card's own picture. */
const MOVE_COVER_IN_MS = 140;
/** ...and goes anyway this long after landing, drawn or not (the map's own loading look then shows). */
const MOVE_COVER_MAX_MS = 2500;
/**
 * Back on show (from the full map, or any page opened over Community): the card's picture stays over its map until its own
 * page has drawn again (it says so: MapCanvas ping) and CLOSE_SHOT_AFTER_MS more, or CLOSE_SHOT_MS at most...
 */
const CLOSE_SHOT_MS = 900;
const CLOSE_SHOT_AFTER_MS = 120;
/** ...then dissolves into the live map under it this quickly. */
const CLOSE_SHOT_OUT = FadeOut.duration(160);
/** The map's bridge (MAP_BRIDGE): once the full map has drawn its own pins under the picture, the card's pins over its middle dissolve into them this quickly. */
const BRIDGE_BAND_OUT_MS = 180;
/** ...the streets picture fades off its place names and pins over this long, and (MAP_SETTLE) it glides in to its own view this long after, over SETTLE_MS. */
const BRIDGE_NAMES_MS = 300;
// (once the streets picture has faded off it: a glide under a picture still fading would show the streets twice)
const SETTLE_AFTER_MS = BRIDGE_NAMES_MS + 20;
/** The longest the picture waits for the full map's page to say it has drawn its own pins (it answers in about 0.2 s). */
const BRIDGE_PINS_MAX_MS = 900;
const SETTLE_MS = 850;
/** Back on a full map moved in to: back to the card's view first, if it moved (this long), then the card's look over this long, then the close. */
const BACK_EASE_MS = 220;
const BACK_LOOK_MS = 90;
/**
 * ...and (MAP_CLOSE_CLIP) the map folds down to the card's strip over a picture of Community over this long, before Apple's
 * close takes it: long enough to be seen as the map shrinking back into the card (review, Nov 30: at 130 ms it never showed).
 */
const BACK_FOLD_MS = 260;
/** The open: Community's picture slides away off the map over this long, once Apple's zoom has faded the page in (unfold)... */
const UNFOLD_AFTER_MS = 60;
/** ...if Community's picture is on the page by then, or this soon after the zoom says it began (the two come together). */
const UNFOLD_ARM_LATE_MS = 40;
const UNFOLD_MS = 420;
/** ...and is let go this long after the tap at the latest, should the zoom never say it began. */
const UNFOLD_LATE_MS = 1200;
/**
 * The fold's end (MAP_CLOSE_CLIP): the page settles to how iOS draws Community under a page that has moved in, a little smaller
 * about the screen's middle and a little dimmer (measured on the simulator, iOS 27: 0.971 and about 5%), so where iOS's close
 * takes over, its Community and this page's picture of it lie on each other (review, Nov 30: they were drawn 3% apart, doubled).
 */
const COVERED_SCALE = 0.971;
/** (The theme's own scrim, `overlay`, is about half see-through: a tenth of it is that 5%.) */
const COVERED_DIM = 0.1;
/** The full map, moved in to (the card's Link: the same object always). */
const MOVE_IN_HREF = { pathname: '/map' as const, params: { [MOVE_IN_PARAM]: '1' } };

export type { NearbyMapProps };

/**
 * The browser fetches its map engine separately and starts it early (see
 * NearbyMap.web). On the phone the engine is fetched once, during the splash,
 * and kept in a file (engineCopy), so each map's web view starts with it
 * already in place instead of downloading it after the page is on screen.
 */
export function preloadNearbyMap() { void warmMapEngine(); void loadCardShots(); }
/** In the browser: once the map engine asked for is in. On the phone there is nothing to wait for. */
export function nearbyMapSettled(): Promise<void> { return Promise.resolve(); }

/**
 * A real map of who is around you and where to play, in the app's own
 * warm-paper look (the same vector map the browser draws, inside a web view —
 * not Apple's stock map). Players appear only where they last shared their
 * location, the way Snapchat's map works: no shared spot, no pin, and never
 * placed by the city on their profile.
 *
 * In the Find Players tab it is a still card: your city, its courts as quiet
 * dots and the open hits in town; any tap opens the full map. Opened, it is
 * the whole page: search (players, courts, places), filters, the courts
 * layer, hit flags, and a card for whoever or whatever you tap. Nothing else
 * lies along the bottom (Oct 8, owner): the pins carry the faces, and an
 * "All N players" pill beside Back to me opens a short tray of everyone side
 * by side, Snap Map's way (Oct 9), pulled up into the full list.
 */
export function NearbyMap(props: NearbyMapProps) {
  const { me, players, onOpen, onExpand, expanded = false, onBack, at, locationOn, locating = false, onToggleLocation, focusCourt, focusHit, focusUser, focusSpot, focusPlace, holdPins = false, hitCount, inviting = false, cardHeight, edge = false, cardCover = 0, foot: cardFoot, onCityless, onCardTown, tapOk, holdCurtain = true } = props;
  const styles = useThemedStyles(styleDefinitions);
  const { theme } = useTheme();
  // The still card takes the place names off: it sets your city's name in the middle itself.
  const look = useMemo(() => (expanded ? lookFor(themes[theme]) : cardLook(lookFor(themes[theme]))), [theme, expanded]);
  const insets = useSafeAreaInsets();
  const { width: windowW, height: windowH } = useWindowDimensions();
  // The full map runs without the floating tab bar on phones (AppShell's phoneOnlyHide, owner Oct 8), so
  // under a card only the home indicator is kept, in the card's own colour.
  const barInset = insets.bottom;
  const { followingIds, actions, mapLive, mapVisibility, teenMap, lastSeen, liveSession, courtNow, locationEnabled, remoteLoaded } = useApp();
  // Who can see you on the map (migration 63): from your card and the location button, once there is a choice to make.
  const choosing = canChooseVisibility(mapLive, me, teenMap);
  // A teen (migration 78) is shared only with friends who follow them back, and with nobody until they say so.
  const teen = onTeenMap(me, teenMap);
  const hiddenMe = choosing && (mapVisibility === 'none' || (teen && mapVisibility == null));
  // Only me (or a teen who has not chosen): nothing of where the card is gets kept on this device, its town or its pictures (cardShot).
  // Not known yet counts as Only me: on a cold open the card can paint before the account's settings arrive.
  const noneKnown = mapVisibility === 'none' || hiddenMe;
  const settingsUnknown = isSupabaseConfigured && (!remoteLoaded || (mapVisibility === undefined && mapLive !== false));
  const keepNone = noneKnown || settingsUnknown;
  // Anything kept before Only me (or the teen rule) was known goes as soon as it is.
  useEffect(() => { if (noneKnown && !settingsUnknown) forgetPlaces(me.id); }, [noneKnown, settingsUnknown, me.id]);
  // Playing a live session, checked in at its court (Oct 6): your pin says "Playing now", the court glows. Not on Only me, which nobody sees.
  const playing = livePin(liveSession, courtNow, locationEnabled && !hiddenMe);
  // Since migration 98 you share to see: what keeps "Players nearby" from you
  // (Location off, or Only me), said by the players pill, their list and the still card, with the tap that changes it.
  // The Check in button on the card and the full map (migration 189): the only way your spot is shared.
  // With the check-in zoom on (admins first, checkInZoom), once you are up the full map swoops down to you:
  // from the card it opens first (the card's own tap, onExpand), only while the card is still in view. Not inViewNow:
  // iOS's own location prompt, the first time, leaves the app 'inactive' for a moment, and that is still the card in view.
  const zoomOn = useCheckInZoom();
  // A grow under way (the page pushing in, the full map about to open over it): a tap on the card meanwhile opens no second full map.
  const growBusy = useRef(false);
  // Community's card moving in to the full map (Apple's zoom, features/motion/moveIn: MAP_ZOOM, admins first). From the
  // tap until the card is back on show and the shrink back into it has landed, nothing new reaches the card's own map
  // (its pins, a held fix): a map page that is not on screen does not draw, and a change made while the full map covered
  // it would show as the shrink lands on it (blank for a moment, or a jump). Its latest comes in once it is back (FREEZE_AFTER_MS).
  // (Kept outside React state, so the tap itself draws nothing again; `thaw` draws the card once with its latest.)
  const mapZoom = useMapZoom();
  // The map's move in made whole (MAP_BRIDGE): the card drawn tall in its own page for a picture of the screen's height of its
  // streets; the full map grows as that picture with the card's pins, lined up on the card where it is (see openCard).
  const mapBridge = useMapBridge();
  const frozen = useRef(false);
  const frozenCovered = useRef(false);
  const [, thaw] = useReducer((n: number) => n + 1, 0);
  const unfreeze = () => {
    if (!frozen.current) return;
    frozen.current = false;
    frozenCovered.current = false;
    thaw();
  };
  // The Community tab's card grows into the full map (mapGrow); what sits on it slips out of it as it does.
  const growsHere = !!props.grow && !expanded;
  // Reduce Motion (the phone's own setting): read here, before anything of the zoom (the iPhone's opens the full map straight
  // onto you then, with no layer drawn ahead).
  const still = useReducedMotion();
  // The iPhone (v7, zoomV7): the plain card stays exactly as it is (the city words in its middle, its own pins, the pill), and
  // a map drawn ahead in the zoom layer (ZoomLayer) flies the move from it. The zoom is the iPhone's only on a phone now.
  // Still v7 with Reduce Motion (never the picture path's card, fullCard), but with no layer and no move.
  const v7On = growsHere && zoomOn && Platform.OS === 'ios';
  // The card drawing the full map's own pins (v5, mapGrow: its courts, lit ones too, open hits, friends up to hit and you,
  // laid out as the full map lays them out) was the picture path's, which no phone takes any more (the website has its own,
  // NearbyMap.web). Everyone else's card is as it was (faces only).
  const fullCard = growsHere && zoomOn && !v7On;
  // As you are found: on the card that draws the full map's pins they all stay but yours (it lands on you at the end of the
  // dive), keeping their size on the screen as the page grows (its page follows the push-in: canvas lens, from growGo);
  // on any other, its pins step aside with its words (a quick fade in the map's own drawing). Back after.
  const [meOut, setMeOut] = useState(false);
  useGrowClear(growsHere, (clear) => {
    // v7: the card is under the zoom layer's window from the first frame, so its own page is left as it is (a change made
    // in it while the full map covered it left the card blank for up to 0.17 s as Back slid the page in: see cardPins).
    if (v7On) return;
    if (!fullCard) { canvas.current?.clearPins(clear); return; }
    setMeOut(clear);
    if (!clear) canvas.current?.lens(null);
  });
  // The pictures the grow opens the full map with, taken while you are being found (growReady); let go if no grow takes them.
  const prep = useRef<GrowPrep | null>(null);
  const dropPrep = () => { const p = prep.current; prep.current = null; if (p) void p.done.then(() => dropShots(p.files)); };
  useEffect(() => () => dropPrep(), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Whether the card may grow now (anything in the way of pictures of it: the plain way in).
  const canGrow = () => growsHere && !still && !keepNone && !cardCaptureBroken() && !!growHost();
  // The card's map alone, from its own drawing (no pins: they are not part of it), asked of its page (MapCanvas shoot).
  const shotWaiters = useRef<((data: string | null) => void)[]>([]);
  const mapAlone = () => new Promise<string | null>((done) => {
    const give = (data: string | null) => { clearTimeout(t); shotWaiters.current = shotWaiters.current.filter((w) => w !== give); done(data); };
    const t = setTimeout(() => give(null), MAP_ALONE_MAX_MS);
    shotWaiters.current.push(give);
    canvas.current?.shoot();
  });
  /**
   * The grow's pictures, taken early (v4): you said yes to both questions and the phone is finding you (half a second to
   * a couple, the page still but for the pill's finding light), so nothing has to be photographed once you are found.
   * The page as it is (taking it holds the phone for a moment, now, rather than mid-move) and the card's map alone, from
   * the map's own drawing (the phone is not held for that one). Kept in memory (and as files, gone after: dropShots).
   */
  const growReady = () => {
    dropPrep();
    const page = growHost();
    const card = spot.ref.current;
    const box = mapBox.current;
    if (!zoomOn || !onExpand || !canGrow() || !page || !card || !box) return;
    const files: string[] = [];
    const p: GrowPrep = { page, files, at: null, shot: null, box: null, done: Promise.resolve() };
    p.done = (async () => {
      // Asked first: the map's own page makes it, while the phone takes the other.
      const alone = mapAlone();
      try {
        const [pageAt, cardAt, boxAt] = await Promise.all([rectOf(page), rectOf(card), rectOf(box)]);
        // Found already (a quick fix): the push-in is under way, and a picture now would hold the phone mid-move. None:
        // the full map opens once the card covers the screen, with the card's map alone (growGo).
        if (fits(pageAt) && fits(cardAt) && fits(boxAt) && !growArmed()) {
          p.at = { page: pageAt, card: cardAt, box: boxAt };
          p.shot = asFile(await captureRef(page, { format: 'jpg', quality: 0.92, result: 'tmpfile' }));
          files.push(p.shot);
        }
      } catch { p.shot = null; }
      const data = await alone;
      p.box = data ? tempPicture(data) : null;
      if (p.box) files.push(p.box);
      await Promise.all(files.map((uri) => PhotoImage.prefetch(uri, 'memory').catch(() => false)));
    })();
    prep.current = p;
  };
  // The full map's first view (the card grown), its streets asked for while you are found, so it draws sooner (swoop's WARM_JS).
  const growWarm = () => {
    const page = growHost();
    const card = spot.ref.current;
    if (!zoomOn || !onExpand || !canGrow() || !page || !card) return;
    void Promise.all([rectOf(page), rectOf(card)]).then(([pageAt, cardAt]) => {
      if (!fits(pageAt) || !fits(cardAt)) return;
      const grown = growPlan({ page: pageAt, card: cardAt, screen: { w: windowW, h: windowH }, center: view.center, zoom: view.zoom });
      canvas.current?.warm(grown.center, grown.zoom);
    }).catch(() => undefined);
  };
  const swoopOnUp = (here: LatLng): boolean => {
    // Reduce Motion takes the plain way in below (the full map opens straight onto you, close in, no swoop).
    if (!expanded && v7On && !still) return v7Up(here);
    if (expanded) { swoopTo(here, false); return false; }
    const seen = curtainState() !== 'up' && onScreen && props.visible !== false && props.inView?.() !== false && AppState.currentState !== 'background' && spot.onScreen();
    if (!onExpand || !seen) return false;
    swoopTo(here, true);
    // On the Community tab the card grows into the full map (mapGrow), with the pictures taken while you were found.
    const p = prep.current;
    prep.current = null;
    if (p && canGrow()) {
      armGrow();
      growBusy.current = true;
      void growGo(p).then((how) => { growBusy.current = false; if (how === 'plain') onExpand(); });
      return true;
    }
    if (p) void p.done.then(() => dropShots(p.files));
    onExpand();
    return true;
  };
  /**
   * The grow, from the card, the moment you are found (v4: nothing waits). The live Community page starts pushing in
   * this very frame, the card's words and pins fading and what sits on it slipping out (the pill playing its quick
   * moment as it goes); the full map opens over it HANDOFF_MS later, with no slide (app/_layout's map options), its first
   * frame the pictures readied while you were found, at exactly the point the push-in has reached, which it carries on.
   * A page that moved since its picture (scrolled while finding you): the full map opens once the card covers the screen,
   * with the card's map alone. 'plain' if the card could not be measured (the caller then opens the full map the plain
   * way); 'gone' if you left the page meanwhile (another tab, the app put away): nothing opens, the page is as it was.
   */
  const growGo = async (p: GrowPrep): Promise<'grown' | 'plain' | 'gone'> => {
    const page = growHost();
    const card = spot.ref.current;
    const box = mapBox.current;
    const letGo = () => { endGrow(); void p.done.then(() => dropShots(p.files)); };
    if (!page || page !== p.page || !card || !box) { letGo(); return 'plain'; }
    let at: GrowPrep['at'];
    try {
      const [pageAt, cardAt, boxAt] = await Promise.all([rectOf(page), rectOf(card), rectOf(box)]);
      at = { page: pageAt, card: cardAt, box: boxAt };
    } catch { at = null; }
    if (!at || !fits(at.page) || !fits(at.card) || !fits(at.box)) { letGo(); return 'plain'; }
    const plan = growPlan({ page: at.page, card: at.card, screen: { w: windowW, h: windowH }, center: view.center, zoom: view.zoom });
    aimGrow(plan);
    const started = startGrow(still);
    labelsOut();
    // The card's pins keep their size on the screen as the page grows round them (its own page follows the push-in).
    if (fullCard) canvas.current?.lens(started, plan.scale);
    const here = () => growHost() === page && AppState.currentState !== 'background' && props.inView?.() !== false;
    try {
      // The pictures are in by now (taken while you were found); a check-in quicker than them waits here, the push-in going on.
      await Promise.all([Promise.race([p.done, wait(PREP_WAIT_MAX_MS)]), wait(HANDOFF_MS)]);
      // The page's picture is the page only if nothing moved since (the card where it was): else it opens once the card covers the screen.
      const pageSame = !!p.shot && !!p.at && same(p.at.page, at.page) && same(p.at.card, at.card);
      let boxShot = p.box;
      // No picture of the card's map alone (its page did not answer): the card itself now, its pins and words gone by now
      // (this one holds the phone for a moment, mid-move: only ever when the map's own drawing could not be had).
      if (!boxShot && here()) {
        const raw = asFile(await captureRef(box, { format: 'jpg', quality: 0.92, result: 'tmpfile' }));
        p.files.push(raw);
        await PhotoImage.prefetch(raw, 'memory').catch(() => false);
        boxShot = raw;
      }
      if (!pageSame) await wait(started + COVER_MS - Date.now());
      if (!here()) { letGo(); return 'gone'; }
      if (!boxShot) { letGo(); return 'plain'; }
      const shot = pageSame ? p.shot : null;
      setGrowPlan({ ...plan, shot, box: { rect: at.box, shot: boxShot, radius: Math.max(0, radius.xl - 1) }, started, courts: fullCard ? model.courtPool : undefined });
      router.push({ pathname: '/map', params: { grow: '1' } });
      // The full map lets go of the two it shows (planShots); any other taken meanwhile goes now.
      void p.done.then(() => dropShots(p.files.filter((f) => f !== shot && f !== boxShot)));
      return 'grown';
    } catch {
      letGo();
      return here() ? 'plain' : 'gone';
    }
  };
  /**
   * v8 (zoomV7): this tap's move. Measured as finding you starts; started as soon as there is somewhere to go (where the phone
   * already is, else the new reading, else the server's yes), from the tap itself; or given up, with the reason. `arrival`:
   * over once the move has been handed over or stopped, or at once if none started (the toast and the one tip wait for it).
   */
  const v7Now = useRef<V7Tap | null>(null);
  const v7Finding = () => {
    zoomMark('finding');
    const old = v7Now.current;
    if (old && !old.over && !old.started) old.arrive();
    const cardNode = spot.ref.current;
    const page = growHost();
    const pre: Promise<V7Pre | null> = cardNode && page
      ? Promise.all([rectOf(page), rectOf(cardNode)]).then(([pageAt, whole]) => {
        // The map that shows (the card less its covered foot, cardCover): the move starts from exactly that.
        const cardAt = v7Cut(whole);
        if (!fits(pageAt) || !fits(cardAt)) return null;
        v7Layer()?.aim(cardAt);
        zoomMark('aimed');
        return { pageAt, cardAt };
      }).catch(() => null)
      : Promise.resolve(null);
    let arrive = () => undefined as void;
    const arrival = new Promise<void>((done) => { arrive = done; });
    v7Now.current = { pre, started: false, over: false, trying: false, next: null, found: false, arrival, arrive };
    // Nothing new reaches the layer from here (a new list sent to its page as the move starts held up its first frames).
    v7Hold(true);
    // The pill's quick moment as it slips out (it turns green on this very tap), when a move is likely.
    if (v7Layer()?.ready()) armQuick();
    const guess = lastSeen[me.id] ?? at ?? null;
    if (guess) { v7Layer()?.warm(guess, CHECKIN_ZOOM); v7Layer()?.warm(guess, V7_WARM_MID); }
  };
  /** v8: the tap's move given up before it started (the reason goes in its timing row); nothing opens, you are simply up. */
  const v7Give = (t: V7Tap, why: ZoomReason) => {
    if (t.over) return;
    t.over = true;
    zoomPath('none', why);
    v7Hold(false);
    t.arrive();
  };
  /**
   * v8: a spot to start from (where the phone already is, the new reading, or the server's yes). The page and the card are
   * measured by now (or in a moment); a layer not drawn yet (the first tap after opening, or drawn again where the card has
   * moved to) is waited for, V7.readyWait at most. A newer spot that comes meanwhile is the one started from.
   */
  const v7Try = async (here: LatLng, mark: 'early' | 'read' | 'found') => {
    const t = v7Now.current;
    if (!t || t.started || t.over) return;
    zoomMark(mark);
    if (t.trying) { t.next = here; return; }
    t.trying = true;
    const pre = await t.pre;
    const since = Date.now();
    while (v7Now.current === t && !t.over && !v7Layer()?.ready() && Date.now() - since < V7.readyWait) await wait(16);
    t.trying = false;
    if (v7Now.current !== t || t.over || t.started) return;
    if (Date.now() - since > 20) zoomWord(`waited ${Date.now() - since}ms`);
    const to = t.next ?? here;
    t.next = null;
    v7Go(t, to, pre);
  };
  /**
   * v8, the move, all at once (nothing measured or waited for now): the layer drawn ahead shows through the card and flies
   * the whole move, the page pushing in round your spot, the tab bar sliding away, the card's words fading and what sits on it
   * slipping out (mapGrow). Nothing opens and you are simply up if the layer has not drawn, the card was not measured, is out
   * of view, or you are not on it.
   */
  const v7Go = (t: V7Tap, here: LatLng, pre: V7Pre | null) => {
    const layer = v7Layer();
    const seen = curtainState() !== 'up' && onScreen && props.visible !== false && props.inView?.() !== false && AppState.currentState !== 'background' && spot.onScreen();
    const why: ZoomReason | null = !layer ? 'noLayer' : !layer.ready() ? 'notReady' : !pre || !growHost() ? 'measure' : !seen ? 'notSeen' : null;
    if (why || !layer || !pre) { v7Give(t, why ?? 'measure'); return; }
    const { pageAt, cardAt } = pre;
    // You on the card (window points): its middle shows its town at its zoom (with its foot covered, the middle of the map
    // that shows, which is the city itself: v7Center).
    const mid = v7Center ?? view.center;
    const z0 = CARD_ZOOM;
    const wx = (ll: LatLng) => ((ll.lng + 180) / 360) * 512 * 2 ** z0;
    const wy = (ll: LatLng) => { const k = Math.sin((Math.max(-85, Math.min(85, ll.lat)) * Math.PI) / 180); return (0.5 - Math.log((1 + k) / (1 - k)) / (4 * Math.PI)) * 512 * 2 ** z0; };
    const K = { x: cardAt.x + cardAt.w / 2, y: cardAt.y + cardAt.h / 2 };
    const q0 = { x: K.x + wx(here) - wx(mid), y: K.y + wy(here) - wy(mid) };
    // The push-in grows round your own spot (kept in from the card's edges, so it covers the screen soon), as far as the card
    // needs to cover the screen and a touch more (its corners and edge go off the screen).
    const M = V7.margin;
    const P = { x: Math.min(Math.max(q0.x, cardAt.x + M), cardAt.x + cardAt.w - M), y: Math.min(Math.max(q0.y, cardAt.y + M), cardAt.y + cardAt.h - M) };
    // Off the card (Oct 30): the move starts from P, the nearest spot on it, and the map drifts to you as it pushes in
    // (the page's from); too far off for that (V7.offMax), you are simply up, as before.
    let from: LatLng | undefined;
    if (q0.x < cardAt.x || q0.x > cardAt.x + cardAt.w || q0.y < cardAt.y || q0.y > cardAt.y + cardAt.h) {
      const off = Math.hypot(q0.x - P.x, q0.y - P.y);
      if (off > V7.offMax) { zoomWord(`off ${Math.round(off)}pt`); v7Give(t, 'offCard'); return; }
      const n = 512 * 2 ** z0;
      const fx = wx(mid) + (P.x - K.x);
      const fy = wy(mid) + (P.y - K.y);
      const r = Math.PI - (2 * Math.PI * fy) / n;
      from = { lat: (180 / Math.PI) * Math.atan(Math.sinh(r)), lng: (fx / n) * 360 - 180 };
      zoomWord(`drift ${Math.round(off)}pt`);
    }
    const S = 1.03 * Math.max(P.x / (P.x - cardAt.x), (windowW - P.x) / (cardAt.x + cardAt.w - P.x), P.y / (P.y - cardAt.y), (windowH - P.y) / (cardAt.y + cardAt.h - P.y));
    const t0 = Date.now() + V7.lead;
    const p: V7Params = { t0, D: V7.D, ease: V7.ease, z0, z1: CHECKIN_ZOOM, S, P, W: windowW, H: windowH, K, city: mid, you: here, from, uc: 0, tg: 0, landLead: V7.landLead, me: t.me !== undefined ? t.me : v7MeAt(here), trace: SIM_DRIVER };
    p.uc = coverU(p);
    p.tg = p.uc * V7.D + V7.glide;
    t.started = true;
    v7Reset(t0 + V7.D - V7.landLead + V7.ringMs);
    v7SetTarget(here);
    void v7Arrival()?.then(t.arrive);
    // Only the web view and the UI thread are told now, and nothing redraws on the JS thread this turn (the tab bar's slide
    // is the UI thread's own, the pages that listen hear of it on the next turn): a redraw now held the move's start back.
    // In step with the map (v7Lock): its frames' timing comes from the page once the move is handed to it.
    const lock = v7NextLock();
    v7Lock.value = { at: 0, slot: lock, last: 0 };
    zoomWord(lock < 0 ? 'lockOff' : `lock${lock}`);
    layer.go(p);
    v7Ui.value = { n: 0, gap: 0, last: 0, first: -1, at: 0, gaps: [] };
    v7Geo.value = { kx: K.x, ky: K.y, px: P.x, py: P.y };
    v7Move.value = { on: 1, t0, D: V7.D, x1: V7.ease[0], y1: V7.ease[1], x2: V7.ease[2], y2: V7.ease[3], dz: CHECKIN_ZOOM - z0, S, hidden: 0, cMs: V7.chromeMs };
    aimGrowAt(pageAt, P, S);
    labelsOut();
    startSlip();
    setTimeout(armGrow, 0);
    zoomGo(t0);
    zoomPath('grown');
    // The streets where it lands, asked for at once.
    layer.warm(here, CHECKIN_ZOOM);
    layer.warm(here, V7_WARM_MID);
    v7Later(() => zoomMark('cover'), t0 + p.uc * V7.D - Date.now());
    // Once the camera has landed (your pin landing, the buttons in), the full map opens under the layer at the landing view,
    // with the card's courts: its web view is made off the move (made mid-move it stalled the layer's frames).
    const courts = model.courtPool;
    v7OnLanded(() => {
      if (t.over || v7Pushed()) return;
      const to = v7Target() ?? here;
      const plan = growPlan({ page: pageAt, card: cardAt, screen: { w: windowW, h: windowH }, center: to, zoom: CHECKIN_ZOOM });
      setGrowPlan({ ...plan, center: to, zoom: CHECKIN_ZOOM, started: t0, courts, v7: true });
      v7SetPushed();
      router.push({ pathname: '/map', params: { grow: '1' } });
      zoomMark('push');
    });
  };
  /** v8: your own pin as the full map draws it (its look and its tag), at `at`, for the layer to land as the camera settles. */
  const v7MeAt = (spotAt: LatLng): CanvasMarker | null => {
    if (hiddenMe) return null;
    // Only the courts round you count for it (the one you stand on): the rest of the list is never made.
    const near = model.courts.filter((c) => milesBetween(c, spotAt) < 0.2);
    const list = mapMarkers({ model: { ...model, mePos: spotAt, courts: near, hits: [] }, expanded: true, me, shown: [], selectedId: null, selectedCourtId: null, selectedHitId: null, hidden: false, playing, glow: null });
    return list.find((m) => m.id === 'me') ?? null;
  };
  /** v8: where the phone already is (a reading under 2 minutes old): the move starts from there, now. */
  const v7Early = (here: LatLng) => { void v7Try(here, 'early'); };
  /**
   * v8: the new reading. Not started yet: it starts from here. Under way: it lands here instead if this is more than
   * V7.retargetM from where it was going (moved during the move's tail, never while the card's edge is on screen).
   */
  const v7Read = (here: LatLng) => {
    const t = v7Now.current;
    if (!t || t.over) return;
    if (!t.started) { void v7Try(here, 'read'); return; }
    zoomMark('read');
    const was = v7Target();
    if (!was) return;
    const off = metresApart(was, here);
    if (off <= V7.retargetM) return;
    v7SetTarget(here);
    v7Layer()?.retarget(here);
    zoomWord(`retarget ${Math.round(off)}m`);
  };
  /** v8: the server said yes. Under way: it lands on this reading. Not started (the layer was drawing): it may start now. */
  const v7Up = (here: LatLng): boolean => {
    zoomMark('found');
    const t = v7Now.current;
    if (!t || t.over) return false;
    t.found = true;
    if (t.started) { v7Read(here); return true; }
    void v7Try(here, 'found');
    return true;
  };
  /**
   * v8: it could not put you up after all. Not started: nothing opens. Under way: the move stops and the page goes back (the
   * button then shakes, the toast says why); the full map already open under it takes over instead (it says you are not up).
   */
  const v7Failed = () => {
    const t = v7Now.current;
    if (!t || t.over) return;
    if (!t.started) { v7Give(t, 'server'); return; }
    t.over = true;
    zoomWord('serverNo');
    if (v7Pushed() && v7ForceHand()) return;
    v7Layer()?.stop();
  };
  /** v8: the tap is over, however it went: a move that never started (and is not waiting for the layer) is given up. */
  const v7Over = () => {
    const t = v7Now.current;
    if (!t || t.started || t.trying || t.over) return;
    v7Give(t, t.found ? 'notReady' : 'server');
  };
  const v7Landing = (): Promise<void> | null => v7Now.current?.arrival ?? null;
  /**
   * A court lit from the Community page ("You're at <court>? · Light it up", Oct 30): the same move as Up to hit, from the
   * card down to the court, the full map taking over there. Your pin lands as the full map shows it: where you are, if you
   * are up to hit; none if not (a court lit shows the court, not you).
   */
  const v7LightUp = (court: LatLng): Promise<void> => {
    zoomTap();
    v7Finding();
    const t = v7Now.current;
    if (!t) return Promise.resolve();
    t.me = checkIn.on && model.mePos ? v7MeAt(model.mePos) : null;
    v7Up(court);
    return t.arrival;
  };
  const lightUpNow = useRef(v7LightUp);
  lightUpNow.current = v7LightUp;
  const lightUpZoomOn = v7On && !still;
  useEffect(() => {
    if (!lightUpZoomOn) return undefined;
    const fn = (court: LatLng) => lightUpNow.current(court);
    setLightUpZoom(fn);
    return () => { if (lightUpZoom() === fn) setLightUpZoom(null); };
  }, [lightUpZoomOn]);
  // Which of the zoom's hooks Up to hit has here: the Community card's move (v7 on the iPhone), the full map's round arrow
  // (its swoop to you), or none (the For you copy of the card: you are simply up, as with the zoom off; a phone never slides
  // the map in for it).
  // With Reduce Motion the Community card opens the full map straight onto you (swoopOnUp's plain way).
  const zoomHooks: CheckInZoomHooks | undefined = !zoomOn ? undefined
    : v7On ? (still ? { up: swoopOnUp, instant: true } : { instant: true, finding: v7Finding, early: v7Early, read: v7Read, up: swoopOnUp, failed: v7Failed, over: v7Over, landed: v7Landing })
      : expanded || growsHere ? { up: swoopOnUp, finding: growWarm, allowed: growReady, over: dropPrep }
        : undefined;
  const checkIn = useCheckIn(expanded ? 'map' : 'card', zoomHooks);
  // The timing log's tap (v7, zoomTiming): a row begins as the card's Up to hit is turned on.
  const checkInNow = useRef(checkIn);
  checkInNow.current = checkIn;
  const v7Press = useRef(() => { const c = checkInNow.current; if (!c.on && !c.busy) zoomTap(); c.press(); }).current;
  const v7CheckIn = useMemo<CheckInControl>(() => ({ ...checkIn, press: v7Press }), [checkIn.on, checkIn.busy, checkIn.span, checkIn.until, checkIn.failed]); // eslint-disable-line react-hooks/exhaustive-deps
  const cardCheckIn = v7On ? v7CheckIn : checkIn;
  // The simulator's proof (simDriver, demo builds only): its "uth" is a tap of this card's Up to hit.
  const cardPressNow = useRef(cardCheckIn.press);
  cardPressNow.current = cardCheckIn.press;
  useEffect(() => (growsHere ? simAction('uth', () => cardPressNow.current()) : undefined), [growsHere]);
  const lock = nearbyLock({ mapLive, me, mapVisibility, locationOn: !!locationOn, hasSpot: !!lastSeen[me.id] });
  const unlock = lock === 'hidden' ? () => { void askWhoSeesYou('manage'); } : onToggleLocation;
  // The "Open to hit today" switch on your card: a teen who never said who sees them is asked first.
  const toggleOpen = useOpenToHitToggle();
  // Your own pin, tapped: the card with your open-to-hit switch.
  const [meOpen, setMeOpen] = useState(false);
  // Everyone around, opened from the "All N players" pill: a short tray of faces side by side (Oct 9), pulled up into the full list.
  // A player's card opened from it comes back to it on closing.
  const [listOpen, setListOpen] = useState(false);
  // The tray opened into the full list (listStops): a player's card opened from it comes back to the list; the pill opens the tray again.
  const [listTall, setListTall] = useState(false);
  // How far along the tray's faces were scrolled: a player's card opened from it comes back to the same place; the pill starts it again.
  const trayAt = useRef(0);
  // Where the list may reach: the full map's height, and the foot of the filters (it stops under them, so they still work).
  const [mapH, setMapH] = useState(0);
  const [chipsEnd, setChipsEnd] = useState(0);
  // Your ring (and your card's switch) go out by themselves at the time you picked.
  useOpenClock([me.openToHitUntil]);
  const openToHit = isOpenToHit(me);
  // The still card (Oct 22, owner: "The map blips in 50% of the time … can we just pre load the map?").
  // Its map has drawn, with the app's pins and look on it: it takes taps, and its cover can go.
  const [cardUp, setCardUp] = useState(false);
  // The picture covering it (cardShot) has loaded and is on screen.
  const [photoIn, setPhotoIn] = useState(false);
  // Off screen, the map's load clocks wait (useMapLoad).
  const onScreen = useIsFocusedLater();
  // Scrolled off the screen (reading the list under it) counts as out of view too.
  const spot = useCardOnScreen();
  /** Whether the card is in view right now: the curtain not over it, its tab and section on show, on the screen, the app in front. */
  const inViewNow = () => curtainState() !== 'up' && onScreen && props.visible !== false && props.inView?.() !== false && AppState.currentState === 'active' && spot.onScreen();
  // Up to hit's one tip (upToHitTip): the Community card counts its visits, and on the 2nd or 3rd, to someone who has
  // never tapped Up to hit (nor been on the map), not on No one, not in the tutorial, it points at the pill.
  const tourOpen = useTourOpen();
  const uthVisit = useFindPlayersVisit(growsHere && onScreen && props.visible !== false && !tourOpen);
  const uthTip = growsHere && upToHitTipOn(me) && tipVisit(uthVisit) && onScreen && props.visible !== false && !tourOpen
    && mapVisibility !== 'none' && !settingsUnknown && !lastSeen[me.id] && tipWaiting('up-to-hit');
  // The No one re-ask (noOneReask): for someone on No one (or who said Not now), later, as trust builds; same card, same rules.
  const reaskDue = useNoOneReaskDue(me, settingsUnknown || !canChooseVisibility(mapLive, me, teenMap) ? undefined : mapVisibility);
  const reask = growsHere && reaskDue && onScreen && props.visible !== false && !tourOpen && tipWaiting('no-one-reask');
  // Where the card is centred stays put while it is seen (cardHold): a fix landing then waits until it is out of view.
  const place = useHeldCardPlace(expanded, at, !!locationOn, locating, () => frozen.current || ((cardUp || photoIn) && inViewNow()));
  // The town the card showed last time, with Location on and no fix yet (mapModel): read until it has shown something.
  const shotsVersion = useCardShots();
  const hint = useRef<CardHint | null>(null);
  if (!expanded && !cardUp && !photoIn) hint.current = cardHint(me.id);
  // headingTweaks 1B: the Community card (edge) centred on the town its label names, not near you; 1C: the town you are
  // in by your street address (Cary in Cary, never the big city next door), centred toward its middle within reach of you.
  // (The same `seen` as the held fix's: a town's late answer, its name or its middle, waits while the card is seen too.)
  const model = useMapModel(me, players, place.at, focusCourt, !expanded, focusHit, focusUser, focusSpot, place.locationOn, focusPlace, hint.current, { full: fullCard || v7On, seed: expanded ? props.growFrom?.courts : null, onTown: edge && MAP_ON_TOWN, ownTown: edge && MAP_OLD_MIDDLE, seen: () => frozen.current || ((cardUp || photoIn) && inViewNow()) });
  // The full map's side of the check-in zoom: your pin waits, and lands as the camera settles on you.
  const swoop = useMapSwoop(expanded && zoomOn, !!model.mePos);
  // A fix held back while the card is seen (cardHold): what the card says comes from the place it shows, not the new fix,
  // so the card and the place it shows never disagree (its open hits, and the "You're early" line under it, wait too).
  const holding = !expanded && (place.locationOn !== !!locationOn || place.at?.lat !== at?.lat || place.at?.lng !== at?.lng);
  const invitingShown = useRef(inviting);
  if (!holding) invitingShown.current = inviting;
  // The still card on the start page holds the opening curtain until it shows its map (see warmup); the
  // feed's copy of the card never does (it is not what the app opens on).
  const painted = useStartMapHold(holdCurtain && !expanded && (!!model.city || model.cityPending));
  // Until its map has drawn, the card is covered: by a picture of how it last drew, when there is
  // one for exactly this look (cardShot), so it already shows its streets and the live map takes
  // over underneath with nothing changing; otherwise by its loading sketch, which fades off once,
  // slowly (starting at once even under a curtain still lifting, so it never lingers), never part way through a swipe. If the map never
  // comes after every retry, only "Map didn't load · Tap to try again" (Oct 5, owner).
  // The cover is over the map rather than the map being see-through: the map's web view keeps
  // drawing at full strength underneath (a phone may hold back a web view it cannot see).
  const [mapStatus, setMapStatus] = useState<MapLoadStatus>('loading');
  const [coverGone, setCoverGone] = useState(false);
  const coverIn = useSharedValue(1);
  const coverFade = useAnimatedStyle(() => ({ opacity: coverIn.value }));
  // Anything else picked (a search result, a pin) takes the place of your own card.
  useEffect(() => { if (model.selected || model.selectedCourt || model.selectedHit || model.place) setMeOpen(false); }, [model.selected, model.selectedCourt, model.selectedHit, model.place]);
  const { home, start } = model;
  // The iPhone's Community map (edge, COMMUNITY_MAP_LOOK 'overlay'): its foot covered by Open to hit and the bar (cardCover),
  // the still card is centred a little south, so the city sits in the middle of the map that shows, not of the whole card.
  const cardCity = model.city && cardCover ? liftedCenter(model.city, cardCover / 2) : model.city;
  // Up to hit's zoom (v7) starts from the map that shows: that part of the card, its middle on the city itself.
  const v7Center = cardCover && model.city ? model.city : null;
  const v7Cut = (r: Rect): Rect => (cardCover ? { ...r, h: r.h - cardCover } : r);
  // The full map opens where you are; the still card on your town (location on) or your profile's city.
  // Opened by the card growing into it (mapGrow): exactly where the grown card shows, so the hand-over cannot be seen.
  const growFrom = expanded ? props.growFrom ?? null : null;
  // Moved in from the Community card (Apple's zoom): exactly where the card was, its centre and zoom (mapMoveIn).
  const moveIn = expanded && !growFrom ? props.moveIn ?? null : null;
  // ...over the bridge (MAP_BRIDGE): the card's streets the screen's height and the card's own pins, lined up on the card.
  const bridge = moveIn?.bridge ?? null;
  const view = growFrom ? { center: growFrom.center, zoom: growFrom.zoom } : moveIn ? { center: moveIn.center, zoom: moveIn.zoom } : expanded ? { center: start.center, zoom: start.zoom ?? CITY_ZOOM } : { center: cardCity ?? start.center, zoom: CARD_ZOOM };
  // The still card's "N players around" counts only the faces on it (onCard), so the number and the map agree.
  const [cardW, setCardW] = useState(0);
  // With its foot covered (cardCover), the faces in the map that shows: its middle is the city, its height the card's less the cover.
  const cardCenter = model.city ?? start.center;
  const cardPlayers = model.inCity;
  const onCardCount = useMemo(
    () => (expanded ? 0 : cardPlayers.filter((p) => onCard(cardCenter, p.at, cardW || windowW - 2 * spacing.lg, (cardHeight ?? HEIGHT) - cardCover)).length),
    [expanded, cardPlayers, cardCenter.lat, cardCenter.lng, cardW, windowW, cardHeight, cardCover], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Zoomed out past about a city: the court pins step aside (pinList), and a note says so.
  const [far, setFar] = useState(() => view.zoom < COURTS_MIN_ZOOM);
  const weather = useWeather(home);
  const cityName = model.cityName;
  // The simulator's proof (simDriver, demo builds only): the town the Community card shows, each time it changes.
  useEffect(() => { if (SIM_DRIVER && growsHere) simLog(`[card] ${cityName}`); }, [cityName, growsHere]);
  // headingTweaks 1C: the page told the town the still card names, so Open to hit's line under it names the same one
  // ("Near you", no town: none, and the line keeps its own).
  const cardTownNow = !expanded && model.city && cityName !== 'you' ? cityName : null;
  useEffect(() => { onCardTown?.(cardTownNow); }, [cardTownNow]); // eslint-disable-line react-hooks/exhaustive-deps
  const canvas = useRef<MapCanvasHandle | null>(null);
  // A fix arriving after the map is up moves the map to it.
  const lastHome = useRef(home);
  useEffect(() => {
    if (lastHome.current.lat === home.lat && lastHome.current.lng === home.lng) return;
    lastHome.current = home;
    // Opened on a tagged court or a hit, or looking at a place searched for, the map stays there; the still card stays on your city.
    // Up to hit finding you with the zoom on: the swoop is the move (one move, never this one first).
    if (expanded && model.homeKnown && !swoop.busy && !focusCourt && !focusHit && !focusSpot && !model.place && !model.selected) canvas.current?.flyTo(home, CITY_ZOOM, 600);
  }, [home]); // eslint-disable-line react-hooks/exhaustive-deps
  // The still card follows a change of city on the profile.
  // Out of view once it has drawn (the only time a held move lands, cardHold), the card is covered again
  // and the map jumps; the cover goes once the new place has drawn. In view (Location just switched on
  // from the card), the map simply goes there, as you asked.
  const cityKey = cardCity ? `${cardCity.lat},${cardCity.lng}` : '';
  const jumpGuard = useRef<ReturnType<typeof setTimeout> | null>(null);
  const coverAgainRef = useRef<(lost?: boolean) => void>(() => undefined);
  const showCardRef = useRef<(drawn?: boolean) => void>(() => undefined);
  useEffect(() => {
    if (expanded || !model.city) return;
    if (cardUp && !inViewNow()) {
      coverAgainRef.current();
      canvas.current?.jump(cardCity ?? model.city, CARD_ZOOM);
      // Never left covered: a page that does not say it has drawn the new place within 8 s is shown as it is.
      if (jumpGuard.current) clearTimeout(jumpGuard.current);
      jumpGuard.current = setTimeout(() => { jumpGuard.current = null; showCardRef.current(false); }, 8000);
      return;
    }
    canvas.current?.flyTo(cardCity ?? model.city, CARD_ZOOM, 0);
  }, [cityKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (jumpGuard.current) clearTimeout(jumpGuard.current); }, []);
  // Picking someone, a court, a hit, or typing a city takes the map there.
  // Keyed on who or what is picked, not the object: it is rebuilt on every data change, which must not pull the map back.
  useEffect(() => { if (model.selected) canvas.current?.flyTo(model.selected.at, CLOSE_ZOOM); }, [model.selected?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // A court's card is tall (who may play, right now, what players say): its court lands above it, not under it.
  useEffect(() => { if (model.selectedCourt) canvas.current?.flyTo(model.selectedCourt, CLOSE_ZOOM, 500, -courtLift(windowH)); }, [model.selectedCourt?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (model.selectedHit) canvas.current?.flyTo(model.selectedHit.at, CLOSE_ZOOM, 500, -courtLift(windowH)); }, [model.selectedHit?.hit.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Your card up: your pin glides into the clear strip above it, so the ring switching on is there to see.
  useEffect(() => { if (meOpen && model.mePos) canvas.current?.flyTo(model.mePos, undefined, 500, -youLift(windowH)); }, [meOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  // A place picked from the search: exactly as close as it needs (placeZoom), out as well as in, so its court pins show;
  // set in the clear above its list of courts, the way a court sits above its card.
  useEffect(() => { if (model.place) canvas.current?.flyTo(model.place, placeZoom(model.place, COURTS_MIN_ZOOM), 700, -courtLift(windowH), true); }, [model.place]); // eslint-disable-line react-hooks/exhaustive-deps
  // You are up, with the zoom on: down to street level over you (made by the page once its map is up: MapCanvas).
  // A full map just opened starts once its page has drawn where it is, or 0.7 s after its style is in at most.
  // Opened by the card growing into it: the swoop waits for the grown card to hand over (below), then is shorter.
  const swoopRun = useRef(swoop.run);
  swoopRun.current = swoop.run;
  // `grown`: after a grow, the ease that carries on at the push-in's own speed (growHandOver); the camera dives on at once
  // (now): the push-in was its start, and the map has drawn what is on screen.
  const startSwoop = (grown?: [number, number, number, number]) => {
    const run = swoopRun.current;
    if (!run) return;
    const shape = swoopShape();
    canvas.current?.swoop({ ...shape, ...(grown ? { ms: GROW_SWOOP_MS, ease: grown, now: true } : null), id: run.id, lat: run.to.lat, lng: run.to.lng, zoom: CHECKIN_ZOOM, still, wait: 700 });
  };
  const growing = useRef(!!growFrom);
  useEffect(() => { if (!growing.current) startSwoop(); }, [swoop.run?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // The grow's hand-over (mapGrow), on the full map it opened: it opened over the live page part way into the push-in, with
  // the pictures of it on top at exactly the point the push-in had reached, and they carry the push-in on (it is never
  // started again here) while the map loads under them; once the card covers the screen and the map has drawn, the
  // pictures dissolve as the camera dives on at the push-in's own speed (one move; they keep moving as they go, never a
  // still layer), and the map's buttons slide in (never fade: they are glass).
  const [growShot, setGrowShot] = useState(!!growFrom && !growFrom.v7);
  const [growDue, setGrowDue] = useState(false);
  const [growLate, setGrowLate] = useState(false);
  const growPicture = useGrowPicture();
  // v7: the buttons are already in when the full map takes over (their copies slid in over the layer as it landed).
  // Moved in (Apple's zoom): they slide in once the page has landed, never scaled up with it. Over the bridge they are on
  // the page from its first frame, in place: the zoom adds no scale there (the page grows from the card's own size), so
  // they come in with the page as it grows round them.
  const chromeIn = useSharedValue((growFrom && !growFrom.v7) || (moveIn && !bridge) ? 0 : 1);
  const topAway = -(insets.top + 150);
  const bottomAway = insets.bottom + 170;
  const topSlide = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - chromeIn.value) * topAway }] }));
  const bottomSlide = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - chromeIn.value) * bottomAway }] }));
  // Moved in from the Community card (Apple's zoom): until the page has landed and its streets have drawn, the card's own
  // picture over its middle (where the card lines up) on the map's paper, so the move starts on exactly the card and nothing
  // pops in under it; then that picture dissolves (a leaf layer: never a parent of the buttons) and the buttons slide in.
  // Shrinking away, it shrinks as the map it is (with Back, the page has left the app's hands before iOS shrinks it), into
  // the card's own picture (closeShot); a swipe from the edge: below (moveSwipe).
  const moveSteady = props.moveSteady !== false;
  const [moveLanded, setMoveLanded] = useState(false);
  const [moveLate, setMoveLate] = useState(false);
  const moveCover = useSharedValue(moveIn ? 1 : 0);
  const movePaper = useSharedValue(moveIn ? 1 : 0);
  const moveCoverStyle = useAnimatedStyle(() => ({ opacity: moveCover.value }));
  const movePaperStyle = useAnimatedStyle(() => ({ opacity: movePaper.value }));
  useEffect(() => {
    if (!moveIn || !moveSteady || moveLanded) return;
    setMoveLanded(true);
    if (bridge) return;
    // Reduce Motion (iOS cross-fades the page in then): the buttons are simply there, never sliding in.
    chromeIn.value = still ? 1 : withTiming(1, { duration: CHROME_MS, easing: Easing.out(Easing.cubic) });
  }, [moveIn, moveSteady, moveLanded]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!moveLanded) return undefined;
    const t = setTimeout(() => setMoveLate(true), MOVE_COVER_MAX_MS);
    return () => clearTimeout(t);
  }, [moveLanded]);
  const moveDrawn = mapStatus === 'painted' || mapStatus === 'failed' || moveLate;
  // A swipe from the edge brings no picture back: under a finger the page may be let go, and iOS says so only once it has
  // settled back (half a second on), so the picture lay over a map that had moved on under it, a hard seam across the
  // streets (review, Nov 30). A close the app hears before the page goes (never a finger's) still brings it back, and
  // should the page ever be at rest again after that, it goes at once.
  const moveSwipe = props.moveSwipe === true;
  const moveClosed = useRef(false);
  useEffect(() => {
    if (!moveIn) return;
    if (moveSteady && moveClosed.current) {
      moveClosed.current = false;
      cancelAnimation(moveCover);
      moveCover.value = 0;
    } else if (moveSteady && moveLanded && moveDrawn && !bridge) {
      moveCover.value = withTiming(0, { duration: MOVE_COVER_OUT_MS });
      movePaper.value = withTiming(0, { duration: MOVE_COVER_OUT_MS });
    } else if (!moveSteady && moveLanded && !moveSwipe && !bridge) {
      moveClosed.current = true;
      moveCover.value = withTiming(1, { duration: MOVE_COVER_IN_MS });
    }
  }, [moveIn, moveSteady, moveLanded, moveDrawn, moveSwipe]); // eslint-disable-line react-hooks/exhaustive-deps

  // The bridge (MAP_BRIDGE). The full map opens under the card's streets the screen's height (a picture, the card's own map's,
  // in memory only) with the card's own picture over the card's place (its pins), lined up on the card where the card is, and
  // its own map starting exactly there in the card's look with the card's own pins (MapCanvas firstLook, calmStart, offsetY0).
  // Nothing waits for the page to land: the moment its map has drawn (two frames on, so it is on the screen) it makes all of
  // its own pins under the streets picture (its place names are drawn there already), and once its page has drawn them the
  // picture fades off the same streets, so its names and pins are what comes in, the card's pins dissolve into its own, and
  // (MAP_SETTLE) it glides in to its own closer view. A finger on the map first: all of that at once.
  // (The fade is the picture's, never the map's own: the map's page is held still for a moment as its pins are made, and a
  // fade of its own ran out unseen meanwhile, then names and pins jumped in; simulator, Nov 30.)
  // What the Community page draws rests on these (each the same object until it changes; the theme and you too): Back's fold
  // uses the picture of Community taken at the tap only while every one is still the very one it was then (pageStale).
  const appAll = useApp();
  const pageSigNow = useRef<readonly unknown[]>([]);
  pageSigNow.current = [appAll.users, appAll.posts, appAll.questions, appAll.sessions, appAll.conversations, appAll.notifications, appAll.hitRequests, appAll.currentUser, appAll.blockedIds, appAll.mutedIds, appAll.followingIds, appAll.mapLive, appAll.mapVisibility, appAll.teenMap, appAll.seeing, appAll.locationEnabled, appAll.pinnedQuestion, appAll.followedCourts, appAll.liveSession, theme];
  const [bridgeUp, setBridgeUp] = useState(!!bridge);
  const [bridgePic, setBridgePic] = useState(!!bridge);
  const bridgeShow = useSharedValue(1);
  const bridgeFadeStyle = useAnimatedStyle(() => ({ opacity: bridgeShow.value }));
  const [cardPinsOn, setCardPinsOn] = useState(!!bridge);
  const [settling, setSettling] = useState(false);
  const camMoved = useRef(false);
  const bridgeTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => { bridgeTimers.current.forEach(clearTimeout); }, []);
  const dropBridge = (soft: boolean) => {
    if (!bridge || !bridgeUp || closingNow.current) return;
    if (SIM_DRIVER) simLog(`[move-in] bridge swap ${soft ? 'painted' : 'now'}`);
    mapTimingMark('swap', 'open');
    if (!soft) mapTimingNote(mapStatus === 'failed' ? 'failed' : 'finger');
    setBridgeUp(false);
    glideOff.current = false;
    // A swipe from the edge begun before its page could hear it (its page drops what it is sent until it is ready): the
    // card's look now, before its own pins go to it, or they came in on the page under the finger (simulator, Nov 30).
    if (swipeLook.current) canvas.current?.cardLook(true, 0);
    if (!soft || still) { bridgeOff(); return; }
    const reveal = () => {
      bridgeShow.value = withTiming(0, { duration: BRIDGE_NAMES_MS }, (done) => { if (done) runOnJS(setBridgePic)(false); });
      moveCover.value = withTiming(0, { duration: BRIDGE_BAND_OUT_MS });
    };
    if (!mapSettleOn()) {
      // Its own pins (every court and player) made under the streets picture while nothing of them shows; once its page has
      // drawn them (ping: it is held still while it makes them, so a fade of its own ran out unseen and they jumped in;
      // simulator, Nov 30), the picture fades off its place names and pins together and the card's pins dissolve into its own.
      showPins();
      pinsDrawn.current = () => {
        pinsDrawn.current = null;
        if (closingNow.current) return;
        if (SIM_DRIVER) simLog('[move-in] bridge pins drawn');
        reveal();
      };
      return;
    }
    // MAP_SETTLE: the picture fades off its place names, then the glide with only the card's pins, then the rest of its pins
    // where it lands: making them before or during the glide held the page still for 0.3 s in the middle of it (simulator,
    // Nov 30), a jump. The streets where it lands are asked for now, so the glide does not wait on them.
    canvas.current?.warm(start.center, start.zoom ?? CITY_ZOOM);
    reveal();
    setSettling(true);
    const to = { center: start.center, zoom: start.zoom ?? CITY_ZOOM };
    // (Not under a finger swiping it away, nor once Back has it: it stays on the card's view then.)
    bridgeTimers.current.push(setTimeout(() => {
      if (glideOff.current || swipeLook.current || closingNow.current) return;
      if (SIM_DRIVER) simLog('[move-in] settle');
      mapTimingMark('settle', 'open');
      camMoved.current = true;
      canvas.current?.ease(to.center, to.zoom, SETTLE_MS, 0);
    }, SETTLE_AFTER_MS));
    // Where it lands, its names and other pins come in softly (review, Nov 30: they arrived with their own quick entrance).
    bridgeTimers.current.push(setTimeout(() => { if (glideOff.current) return; showPins(BRIDGE_NAMES_MS); setSettling(false); }, SETTLE_AFTER_MS + SETTLE_MS + 40));
  };
  // Its own pins (every court and player) and its place names, in place of the card's.
  const pinsShown = useRef(false);
  const showPins = (softMs = 0) => {
    if (pinsShown.current) return;
    pinsShown.current = true;
    // (Not while the card's look is on, for a swipe from the edge or Back: its names come back with its own look.)
    if (!swipeLook.current && !closingNow.current) canvas.current?.names(true, softMs);
    // Soft: each pin it makes for them fades in over that long (none under the streets picture, which fades off them itself).
    if (softMs > 0 && !still) canvas.current?.softPins(softMs);
    setCardPinsOn(false);
    mapTimingMark('filled', 'open');
    bridgeTimers.current.push(setTimeout(() => mapTimingFile('open'), 300));
  };
  // The bridge gone at once (a finger on the map, a map late to draw, Reduce Motion): the picture, the card's pins over its
  // place and any glide still to come; its own pins at once.
  const glideOff = useRef(false);
  const bridgeOff = () => {
    pinsDrawn.current = null;
    glideOff.current = true;
    cancelAnimation(bridgeShow);
    bridgeShow.value = 0;
    setBridgePic(false);
    cancelAnimation(moveCover);
    moveCover.value = 0;
    setSettling(false);
    showPins();
  };
  // The full map's own pins sent to its page (cardPinsOn off): asked for a frame after them, its answer is the page having drawn them.
  const pinsDrawn = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (cardPinsOn || !pinsDrawn.current) return undefined;
    const go = () => { frameWait.current = null; pinsDrawn.current?.(); };
    frameWait.current = go;
    canvas.current?.ping();
    const late = setTimeout(go, BRIDGE_PINS_MAX_MS);
    return () => clearTimeout(late);
  }, [cardPinsOn]); // eslint-disable-line react-hooks/exhaustive-deps
  // A finger on the map: the bridge goes at once, and a glide stops there (the page stops it; one still to start never starts).
  const settlingNow = useRef(settling);
  settlingNow.current = settling;
  const dropBridgeNow = useRef(dropBridge);
  dropBridgeNow.current = dropBridge;
  const bridgeUpNow = useRef(bridgeUp);
  bridgeUpNow.current = bridgeUp;
  const bridgePicNow = useRef(bridgePic);
  bridgePicNow.current = bridgePic;
  // Its timing row (admins first: mapMoveInTiming), from the tap.
  useEffect(() => {
    if (!bridge || !moveIn) return undefined;
    mapTimingStart('open', moveIn.at);
    type Listen = (name: string, fn: (e?: { data?: { closing?: boolean } }) => void) => () => void;
    const listen = (navigation as unknown as { addListener?: Listen }).addListener;
    const offs = [
      listen?.call(navigation, 'transitionStart', (e) => { if (!e?.data?.closing) { mapTimingMark('start', 'open'); unfoldGo(); } }),
      listen?.call(navigation, 'transitionEnd', (e) => { if (!e?.data?.closing) mapTimingMark('landed', 'open'); }),
    ];
    return () => offs.forEach((off) => off?.());
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (bridge && mapStatus === 'painted') mapTimingMark('painted', 'open'); }, [mapStatus]); // eslint-disable-line react-hooks/exhaustive-deps
  // Slow to draw (a slow network): the picture stays, "Loading map…" over it (MOVE_COVER_MAX_MS on), until the map has drawn,
  // could not, or a finger comes down on it: going early left a blank page until the streets came (simulator, Nov 30).
  useEffect(() => {
    if (!bridge || !bridgeUp) return undefined;
    const drawnNow = mapStatus === 'painted' || mapStatus === 'failed';
    if (!drawnNow) return undefined;
    let r2 = 0;
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => dropBridgeNow.current(mapStatus === 'painted')); });
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
  }, [bridge, bridgeUp, mapStatus]);

  // MAP_CLOSE_CLIP: a picture of Community as it is under the full map (taken in the card's tap, before Apple's zoom starts:
  // shootPage; memory only, gone with this page), for Back to fold the map down onto: the map closes down to the card's strip
  // over it, so what iOS then shrinks back into the card is Community and the card's own strip, which is what is under it.
  // Only while that picture is still what Community shows (pageStale): no picture, or one that may be out of date: Apple's own.
  const [pagePic, setPagePic] = useState<PagePicture | null>(null);
  // Both halves of it drawn on the page (expo-image's onDisplay), so a fold never slides an empty frame over the map.
  const pagePicUp = useRef(0);
  const onPageHalf = () => {
    pagePicUp.current = Math.min(2, pagePicUp.current + 1);
    if (SIM_DRIVER) simLog(`[move-in] community picture on the page (${pagePicUp.current} of 2)`);
    if (pagePicUp.current >= 2) unfoldArm();
  };
  // The open: as Apple's zoom fades the page in over Community (a few frames), Community's words showed through the map
  // (review, Nov 30). So the page starts with Community's own picture over all but the card's strip (the fold, closed, a
  // touch dimmer as iOS dims Community under it), and once it has faded in that slides away, up and down: the map grows out
  // of the card's strip to the screen's top and foot, its buttons coming in with it as they are uncovered. Only if both
  // halves are drawn before the zoom starts; otherwise as before.
  // (iOS says the zoom has begun and that the picture is on the page in the same moment, in either order: drawn within a frame
  // or so of it is drawn in its first frames, while the page has hardly begun to fade in. Any later: as before.)
  const unfoldT = useSharedValue(0);
  const zoomAt = useRef(0);
  const unfoldArmed = useRef(false);
  const unfoldRun = (late: number) => {
    unfoldT.value = withDelay(Math.max(0, UNFOLD_AFTER_MS - late), withTiming(0, { duration: UNFOLD_MS, easing: Easing.bezier(0.4, 0, 0.2, 1) }));
  };
  const unfoldArm = () => {
    if (unfoldArmed.current || closingNow.current) return;
    const late = zoomAt.current ? Date.now() - zoomAt.current : 0;
    if (late > UNFOLD_ARM_LATE_MS) { if (SIM_DRIVER) simLog(`[move-in] unfold missed (${late} ms after the zoom began)`); return; }
    unfoldArmed.current = true;
    unfoldT.value = 1;
    if (SIM_DRIVER) simLog(`[move-in] unfold armed${zoomAt.current ? ` ${late} ms after the zoom began` : ''}`);
    if (zoomAt.current) unfoldRun(late);
  };
  const unfoldGo = () => {
    if (zoomAt.current) return;
    zoomAt.current = Date.now();
    if (!unfoldArmed.current) return;
    if (SIM_DRIVER) simLog('[move-in] unfold go');
    unfoldRun(0);
  };
  // (In case the zoom never says it has begun: it is not left over the map.)
  useEffect(() => { if (!bridge) return undefined; const t = setTimeout(unfoldGo, UNFOLD_LATE_MS); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const foldT = useSharedValue(0);
  useEffect(() => {
    if (!bridge?.page || !mapCloseClipOn()) return undefined;
    let alive = true;
    void bridge.page.then((pic) => { if (alive && pic && !pageLost.current) setPagePic(pic); });
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The picture is let go for good once a page has gone over the full map (a player's, a court's: what was done there may
  // show on Community), and whenever pictures with people on them are (who may be seen changed, Location off, signing out).
  const pageLost = useRef(false);
  const pageFocusSeen = useRef(false);
  const shownHere = moveInLinked('map') ? useIsFocusedNow() : false;
  useEffect(() => {
    if (!bridge) return;
    if (shownHere) { pageFocusSeen.current = true; return; }
    if (!pageFocusSeen.current || closingNow.current) return;
    pageLost.current = true;
    pagePicUp.current = 0;
    setPagePic(null);
  }, [shownHere]); // eslint-disable-line react-hooks/exhaustive-deps
  // Why the picture is not to be used now (null: it may be): out of date, or anything it rests on has changed since the tap
  // (review, Nov 30: a block, Location, a refresh of Open to hit or Friends' activity while the map was up showed the old
  // Community for 0.3 s on Back, then iOS's close met the real one).
  const pageStale = (): string | null => {
    if (!bridge || !moveIn) return 'none';
    if (pageLost.current) return 'covered';
    if (Date.now() - moveIn.at > PAGE_PIC_MAX_MS) return 'old';
    if (bridge.pagePeople !== peopleShotsVersion()) return 'people';
    const was = bridge.pageSig;
    const now = pageSigNow.current;
    if (!was || was.length !== now.length) return 'unknown';
    for (let i = 0; i < was.length; i += 1) if (was[i] !== now[i]) return `changed ${i}`;
    if (pagePicUp.current < 2) return 'not drawn';
    return null;
  };
  const foldTop = bridge?.top ?? 0;
  const foldBottom = bridge ? bridge.top + bridge.seen : windowH;
  const curtainTop = useAnimatedStyle(() => ({ transform: [{ translateY: Math.max(foldT.value, unfoldT.value) * foldTop - windowH }] }));
  const unfoldDim = useAnimatedStyle(() => ({ opacity: COVERED_DIM * unfoldT.value }));
  // As it folds, its pictures settle to iOS's own look of Community under a page (COVERED_SCALE about the screen's middle,
  // COVERED_DIM, the page's paper round the edges): iOS's close then starts from just that, with nothing drawn twice. The
  // card's strip, as the picture has it, comes over the map in the fold's first third (the map's own page is left alone: see
  // closeMoveIn), so what the fold ends on is Community's picture whole.
  const foldLayer = useAnimatedStyle(() => ({ transform: [{ scale: 1 - (1 - COVERED_SCALE) * foldT.value }] }));
  const foldCard = useAnimatedStyle(() => ({ opacity: Math.min(1, foldT.value * 3) }));
  const foldRing = useAnimatedStyle(() => ({ opacity: foldT.value }));
  const foldDim = useAnimatedStyle(() => ({ opacity: COVERED_DIM * foldT.value }));
  const curtainTopIn = useAnimatedStyle(() => ({ transform: [{ translateY: windowH - Math.max(foldT.value, unfoldT.value) * foldTop }] }));
  const curtainBottom = useAnimatedStyle(() => ({ transform: [{ translateY: windowH - Math.max(foldT.value, unfoldT.value) * (windowH - foldBottom) }] }));
  const curtainBottomIn = useAnimatedStyle(() => ({ transform: [{ translateY: -(windowH - Math.max(foldT.value, unfoldT.value) * (windowH - foldBottom)) }] }));

  // Back on a full map moved in over the bridge: the page is let go by the app the moment it is closed (iOS then shrinks a
  // still picture of it), so what it should look like as it shrinks back into the card is done first: back on the card's view
  // if it moved (BACK_EASE_MS), then the card's look (no place names, only the card's pins) with the card's own picture over
  // the card's place, all as quickly as it can be seen (BACK_LOOK_MS); then it closes, and nothing of the full map is left
  // to dissolve over the card afterwards. The tab bar waits until Community is at rest again (MAP_CLOSE_CLIP).
  const closingNow = useRef(false);
  const closeMoveIn = () => {
    if (!bridge || !moveIn) { onBack?.(); return; }
    if (closingNow.current) return;
    closingNow.current = true;
    mapTimingStart('back');
    const close = (after: number) => bridgeTimers.current.push(setTimeout(() => {
      if (mapCloseClipOn()) setMoveInClosing(true);
      if (SIM_DRIVER) simLog('[move-in] back go');
      mapTimingMark('go', 'back');
      onBack?.();
      // Still here a moment later (nothing closed it): its own look again.
      bridgeTimers.current.push(setTimeout(() => { if (closingNow.current && shownNowRef.current) undoClose(); }, 500));
    }, after));
    const stale = mapCloseClipOn() && pagePic ? pageStale() : 'none';
    const fold = mapCloseClipOn() && !!pagePic && !stale;
    if (SIM_DRIVER) simLog(`[move-in] back moved=${camMoved.current ? 1 : 0}${mapCloseClipOn() ? ` fold ${fold ? 'yes' : `no (${stale})`}` : ''}`);
    if (fold) {
      // The fold: from its first frame, everything it draws is a picture (Community's, the card's over its place), so the map's
      // own page is left exactly as it is, not glided back nor put in the card's look (asking that of its page as the fold began
      // held the screen still, and the fold was never seen: simulator, Nov 30).
      mapTimingNote('fold');
      foldT.value = still ? 1 : withTiming(1, { duration: BACK_FOLD_MS, easing: Easing.bezier(0.45, 0, 0.2, 1) });
      close(still ? 0 : BACK_FOLD_MS + 20);
      return;
    }
    if (mapCloseClipOn() && pagePic && stale) mapTimingNote('stale');
    if (camMoved.current && !still) mapTimingNote('moved');
    const go = () => {
      canvas.current?.cardLook(true, still ? 0 : BACK_LOOK_MS);
      cancelAnimation(moveCover);
      moveCover.value = still ? 1 : withTiming(1, { duration: BACK_LOOK_MS });
      close(still ? 0 : BACK_LOOK_MS + 20);
    };
    if (!camMoved.current || still) { go(); return; }
    canvas.current?.back(moveIn.center, moveIn.zoom, bridge.offsetY, BACK_EASE_MS, () => go());
  };
  // The simulator's proof only: Back pressed by the Mac through the app's own command file (the test runner's own tap holds
  // the app's screen still for a moment on a loaded Mac, so a short move right after it never showed on its video).
  const closeMoveInNow = useRef(closeMoveIn);
  closeMoveInNow.current = closeMoveIn;
  useEffect(() => (SIM_DRIVER && bridge ? simAction('mapback', () => { simLog('[move-in] back by command'); closeMoveInNow.current(); }) : undefined), []); // eslint-disable-line react-hooks/exhaustive-deps
  const undoClose = () => {
    closingNow.current = false;
    if (bridgeUpNow.current) dropBridgeNow.current(false);
    else if (bridgePicNow.current || !pinsShown.current) bridgeOff();
    cancelAnimation(moveCover);
    moveCover.value = 0;
    cancelAnimation(foldT);
    foldT.value = 0;
    canvas.current?.cardLook(false, 0);
    setMoveInClosing(false);
  };
  // A swipe from the edge (the finger may yet let go). Under the finger nothing changes (review, Nov 30: going to the card's
  // look as it came down blinked every court and place name off, and on again on let go): the full map as it is, which iOS
  // shrinks into the card if the swipe goes all the way. Only while the bridge's streets picture still stands for the map
  // (its own not yet drawn) does the card's look hold, so the map taking over under the finger changes nothing either; let go,
  // its own look comes in then.
  const swipeLook = useRef(false);
  useEffect(() => {
    if (!bridge || !moveIn) return;
    if (moveSwipe && !swipeLook.current) {
      if (!bridgeUpNow.current) return;
      swipeLook.current = true;
      canvas.current?.cardLook(true, 0);
    } else if (!moveSwipe && moveSteady && swipeLook.current) {
      swipeLook.current = false;
      canvas.current?.cardLook(false, still ? 0 : 150);
    }
  }, [bridge, moveSwipe, moveSteady]); // eslint-disable-line react-hooks/exhaustive-deps
  // Timed from the moment the push-in started (the moment you were found), not from this page opening.
  useEffect(() => {
    if (!growFrom || growFrom.v7) return undefined;
    const since = Date.now() - growFrom.started;
    const due = setTimeout(() => setGrowDue(true), Math.max(0, COVER_MS - since));
    const late = setTimeout(() => setGrowLate(true), Math.max(0, REVEAL_MAX_MS - since));
    return () => { clearTimeout(due); clearTimeout(late); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Over once (the dissolve done, or the page left part way): the page under it back as it was, the tab bar to it, and the
  // pictures gone from the phone.
  const growOver = useRef(!growFrom);
  const growEnd = () => {
    if (growOver.current) return false;
    growOver.current = true;
    endGrow();
    dropShots(planShots(growFrom));
    return true;
  };
  const growDone = () => {
    if (!growEnd()) return;
    setGrowShot(false);
    props.onGrown?.();
  };
  // v7 (zoomV7): this map opened under the zoom layer at the landing view. Once it has drawn and the layer's camera has
  // landed it takes over in one frame (the two are the same picture but for your pin): the layer goes, your pin lands, the
  // map's buttons slide in. Drawn or not, it takes over V7.handMax after the landing (its own loading look then shows), and
  // at once if the app is put away.
  const v7Handed = useRef(false);
  // v8: until it has taken over, this map's buttons show what their copies over the layer show (ChromeData), so the two are
  // one picture; its own from then on (any difference then is this map's own data arriving, as on any opening).
  const [v7Live, setV7Live] = useState(!growFrom?.v7);
  const chromeControl = useV7ChromeControl(!!growFrom?.v7 && !v7Live) as CheckInControl | null;
  const v7Hand = (forced: boolean) => {
    if (!growFrom?.v7 || v7Handed.current) return;
    v7Handed.current = true;
    v7OffHand();
    v7SetHanded();
    v7Layer()?.handed();
    zoomHanded(forced);
    growing.current = false;
    growEnd();
    setV7Live(true);
    swoop.done(swoopRun.current?.id);
    // The layer is kept (aimed back at the card once it is on show again); the card's next offer reaches it then.
    v7Hold(false, false);
    v7Arrived();
    props.onGrown?.();
  };
  const v7HandNow = useRef(v7Hand);
  v7HandNow.current = v7Hand;
  const mapStatusNow = useRef(mapStatus);
  mapStatusNow.current = mapStatus;
  useEffect(() => {
    if (!growFrom?.v7) return undefined;
    v7OnHand((forced) => v7HandNow.current(forced));
    let late: ReturnType<typeof setTimeout> | null = null;
    // Not drawn V7.handMax after the landing: it takes over then only if its page gave up; one still loading is given until
    // V7.handMaxLoading (the layer meanwhile shows the very same view, finished, so taking over early would only show this
    // map's own loading look in its place).
    const offLanded = v7OnLanded(() => {
      late = setTimeout(() => {
        if (mapStatusNow.current === 'failed') { v7HandNow.current(true); return; }
        late = setTimeout(() => v7HandNow.current(true), V7.handMaxLoading - V7.handMax);
      }, V7.handMax);
    });
    // However the layer's camera goes, never later than this after the move was due to land.
    const latest = setTimeout(() => v7HandNow.current(true), growFrom.started + V7.D + V7.handMaxLoading + 1000 - Date.now());
    const app = AppState.addEventListener('change', (st) => { if (st === 'background') v7HandNow.current(true); });
    return () => {
      offLanded();
      if (late) clearTimeout(late);
      clearTimeout(latest);
      app.remove();
      // Left before it took over: the layer is put away (kept, aimed back at the card later).
      if (!v7Handed.current) { v7Handed.current = true; v7OffHand(); v7SetHanded(); v7Layer()?.handed(); zoomHanded(true); v7Hold(false, false); v7Arrived(); }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!growFrom?.v7 || mapStatus !== 'painted') return;
    zoomMark('drawn');
    v7SetRouteUp();
  }, [mapStatus]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!growFrom || growFrom.v7 || !growing.current || !growDue || (mapStatus === 'loading' && !growLate)) return;
    growing.current = false;
    // The camera starts exactly where the pushed-in card is looking now (growCamera: past the plan, as the page carries on
    // past covering the screen; on the phone's one clock, as the map's page has been following it), and dives on at the
    // speed the push-in has.
    const hand = growHandOver(growFrom, CHECKIN_ZOOM);
    const cam = growCamera(growFrom, Math.pow(growFrom.scale, growTAt(Date.now() - growFrom.started)));
    // v5: the map's page lies over the pictures, its pins showing all along; its streets now come in over them (unveil),
    // and the pictures go once they have.
    canvas.current?.unveil();
    canvas.current?.flyTo(cam.center, cam.zoom, 0, 0, true);
    startSwoop(hand.ease);
    const done = setTimeout(growDone, REVEAL_MS + 80);
    growDoneTimer.current = done;
    chromeIn.value = withDelay(CHROME_AFTER_MS, withTiming(1, { duration: CHROME_MS, easing: Easing.out(Easing.cubic) }));
  }, [growDue, growLate, mapStatus]); // eslint-disable-line react-hooks/exhaustive-deps
  // Left part way (Back mid-grow, or mid-dissolve).
  const growDoneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (growDoneTimer.current) clearTimeout(growDoneTimer.current); growEnd(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The map's page over the pictures (MapCanvas veil): see-through, pins only, following the push-in until it takes over.
  const [veil] = useState<MapVeil | null>(() => {
    if (!growFrom || !growFrom.box) return null;
    const f = growFollow(growFrom);
    const r = growFrom.box.rect;
    // The fixed point the page grows round, on the screen (the page's own coordinates plus where the page is).
    const ox = growFrom.page.x + (f.ax + (growFrom.card.x - growFrom.page.x + growFrom.card.w / 2));
    const oy = growFrom.page.y + (f.ay + (growFrom.card.y - growFrom.page.y + growFrom.card.h / 2));
    return { follow: f, card: { x: r.x, y: r.y, w: r.w, h: r.h, r: growFrom.box.radius, ox, oy } };
  });

  // The card drawing the full map's pins: everyone the full map places (its own list, unfiltered as it opens).
  const shown = expanded ? model.shown : fullCard ? model.ranked : cardPlayers;
  const selectedId = model.selected?.user.id ?? null;
  const selectedCourtId = model.selectedCourt?.id ?? null;
  const selectedHitId = model.selectedHit?.hit.id ?? null;
  // The pins' clock: a player's open-to-hit time running out takes their green ring off (and midnight
  // moves a hit's "Tomorrow" to "Today") by itself. The player list is kept while unchanged, so the
  // pins are no longer rebuilt on every redraw of the tab under them and need telling when time passes.
  const pinClock = useOpenClock(shown.map((p) => p.user.openToHitUntil));
  // Courts light up by what is on there right now (Light up, admins first; null: as before).
  const glow = useCourtGlow(model, expanded, shown, playing?.courtId, fullCard ? { full: true, seen: inViewNow } : undefined);
  const glowNow = glowKey(glow);
  // Played here today (playedToday; off until approved; null: as before).
  const today = usePlayedToday(model, expanded, fullCard ? { full: true, seen: inViewNow } : undefined);
  const todayNow = playedTodayKey(today);
  // Everything drawn on the map, the same list the browser's map draws (pinList).
  const markers = useMemo<CanvasMarker[]>(
    () => {
      // v7: your pin has landed in the zoom layer already, so here it is simply there (never held, never landed again).
      if (!fullCard) return mapMarkers({ model, expanded, me, shown, selectedId, selectedCourtId, selectedHitId, hidden: hiddenMe || !checkIn.on, playing, glow, today, meHold: growFrom?.v7 ? null : swoop.meHold, land: growFrom?.v7 ? 0 : swoop.land });
      // The card drawing the full map's pins: the full map's own list, nothing picked; your pin out once the push-in starts.
      return onTheCard(mapMarkers({ model, expanded: true, me, shown, selectedId: null, selectedCourtId: null, selectedHitId: null, hidden: hiddenMe || !checkIn.on, playing, glow, today, meHold: meOut ? 'out' : null }));
    },
    [model.courts, model.ringed, model.cardCourts, model.cardRinged, model.hits, shown, selectedId, selectedCourtId, selectedHitId, expanded, me, theme, openToHit, model.mePos, hiddenMe, checkIn.on, playing?.courtId, playing?.courtName, pinClock, glowNow, todayNow, swoop.meHold, swoop.land, fullCard, meOut], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // What "+N" pins look like, in this theme's colours.
  const tpl = useMemo(() => clusterTemplates(), [theme]); // eslint-disable-line react-hooks/exhaustive-deps
  // v7: nothing reaches the card's own page from the moment you are found until it is on show again after the move (nor while
  // it is out of sight otherwise): a new list sent while the full map covered it left the card blank for up to 0.17 s as
  // Back slid the page in, while its page drew again (simulator). It gets the latest as it is on show again.
  const cardPins = useRef(markers);
  // The blank card on the way back (admins on an iPhone, live since Up to hit's zoom, v7: ship check, Nov 30): v7 holds the
  // card's pins while a page covers Community and let them all go the moment it was back on show, so its page was handed a
  // new list to draw just as Back slid Community in, and it showed blank grey for up to 0.2 s, then its map popped in.
  // Only where that lives (v7 or the move in: an admin on an iPhone); everyone else's card is exactly as before (review).
  const backFix = v7On || (growsHere && mapZoom);
  // There, the card's pins wait while it is covered and a moment after it is back (FREEZE_AFTER_MS). Only once the card
  // has been on show and drawn.
  const shownOnce = useRef(false);
  const backHold = useRef(false);
  const pinsWait = backFix && shownOnce.current && (!onScreen || backHold.current);
  if ((!v7On || (onScreen && !v7Flying() && !v7Held())) && !frozen.current && !pinsWait) cardPins.current = markers;
  useEffect(() => {
    if (!backFix) { backHold.current = false; return undefined; }
    if (!onScreen) { if (shownOnce.current) backHold.current = true; return undefined; }
    if (cardUp) shownOnce.current = true;
    if (!backHold.current) return undefined;
    const t = setTimeout(() => { backHold.current = false; thaw(); }, FREEZE_AFTER_MS);
    return () => clearTimeout(t);
  }, [onScreen, cardUp, backFix]); // eslint-disable-line react-hooks/exhaustive-deps
  // Moving in: frozen from the tap; once the full map has covered the card and it is back on show, its latest comes in
  // after the shrink has landed (FREEZE_AFTER_MS). A push that never covered it: let go at FREEZE_UNUSED_MS (openCard).
  // Covered (nobody sees the card), by the full map or any page: a picture of exactly what it shows goes over its map for the
  // way back (closeShot: the one the full map moved in with, or the kept or in-memory picture of these very pins), and goes
  // once its own page has drawn again (ping). None: as before. Only where the blank card lives (backFix); everyone else as
  // before: nothing over the card, ever, but the move in's own picture (which only an admin's tap makes).
  const frameWait = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (expanded || !growsHere) return undefined;
    if (!backFix && !frozen.current) return undefined;
    if (!onScreen) {
      if (frozen.current) frozenCovered.current = true;
      const kept = key && !keepNone ? peekCardShot(key, markerHash) : null;
      const pic = frozen.current && moveShot.current ? moveShot.current
        : !cardUp || !drawn || !coverGone ? null
          : kept?.kind === 'card' ? kept.uri : memShot.current?.sig === memSig ? memShot.current.uri : null;
      if (pic) setCloseShot(pic);
      return undefined;
    }
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (frozen.current && frozenCovered.current) timers.push(setTimeout(unfreeze, FREEZE_AFTER_MS));
    if (closeShotNow.current) {
      let over = false;
      const go = (why: string) => {
        if (over) return;
        over = true;
        frameWait.current = null;
        if (SIM_DRIVER) simLog(`[card] back on show: picture off (${why})`);
        timers.push(setTimeout(() => setCloseShot(null), why === 'drawn' ? CLOSE_SHOT_AFTER_MS : 0));
      };
      frameWait.current = () => go('drawn');
      canvas.current?.ping();
      timers.push(setTimeout(() => go('late'), CLOSE_SHOT_MS));
    }
    return () => { timers.forEach(clearTimeout); frameWait.current = null; };
  }, [onScreen]); // eslint-disable-line react-hooks/exhaustive-deps
  // One full map per tap: a quick second tap while it opens opens no second one (moving in only).
  const movedAt = useRef(0);
  // Moving in, on the way back: the card's own map draws nothing while iOS shrinks the full map back into it (a web view
  // in the page being returned to stays blank until the move has ended: simulator proof, Nov 30), so the card's picture
  // (the one handed to the full map at the tap) lies over its map from the moment the full map covers the card until a
  // moment after the card is back (CLOSE_SHOT_MS), then dissolves into the live map under it. None kept: as before.
  const moveShot = useRef<string | null>(null);
  const [closeShot, setCloseShot] = useState<string | null>(null);
  const closeShotNow = useRef(closeShot);
  closeShotNow.current = closeShot;
  // v7: the full map's own pins (its courts, lit ones too, open hits, friends up to hit; your pin waits to land), for the
  // zoom layer to switch to as the card covers the screen. The card keeps its own.
  const glowFull = useCourtGlow(model, false, v7On ? model.ranked : [], playing?.courtId, v7On ? { full: true, seen: inViewNow } : undefined);
  const glowFullNow = glowKey(glowFull);
  // And its "Played here today" glow (playedToday), as the full map draws it.
  const todayFull = usePlayedToday(model, false, v7On ? { full: true, seen: inViewNow } : undefined);
  const todayFullNow = playedTodayKey(todayFull);
  const fullMarkers = useMemo<CanvasMarker[]>(
    () => (v7On ? onTheCard(mapMarkers({ model, expanded: true, me, shown: model.ranked, selectedId: null, selectedCourtId: null, selectedHitId: null, hidden: hiddenMe || !checkIn.on, playing, glow: glowFull, today: todayFull, meHold: 'out' })) : NO_MARKERS),
    [v7On, model.courts, model.ringed, model.hits, model.ranked, me, theme, model.mePos, hiddenMe, checkIn.on, playing?.courtId, playing?.courtName, pinClock, glowFullNow, todayFullNow], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // v7: the zoom layer (ZoomLayer) is drawn ahead from this card while it is drawn and on show: its pins and the full map's,
  // the full map's look, its town and where it is on the screen (measured each time). Out of view a while, it is let go.
  const v7Shown = v7On && !still && cardUp && coverGone && onScreen && props.visible !== false;
  // Only once the card has been on show a moment (V7.settleMs): never while the page is still sliding in.
  const [v7Warm, setV7Warm] = useState(false);
  useEffect(() => {
    if (!v7Shown) { setV7Warm(false); return undefined; }
    const t = setTimeout(() => setV7Warm(true), V7.settleMs);
    return () => clearTimeout(t);
  }, [v7Shown]);
  const fullLook = useMemo(() => lookFor(themes[theme]), [theme]);
  useEffect(() => {
    if (!growsHere) return undefined;
    // No zoom, or Reduce Motion (the full map opens straight onto you): no layer drawn ahead.
    if (!v7On || still) { v7Drop(); return undefined; }
    if (!v7Warm) { v7Away(); return undefined; }
    const node = spot.ref.current;
    if (!node) return undefined;
    let live = true;
    void rectOf(node).then((whole) => {
      // The map that shows (its covered foot left out, cardCover) and its middle; square corners for the edge-to-edge card.
      const rect = v7Cut(whole);
      if (!live || !fits(rect)) return;
      v7Offer({ markers, fullMarkers, tpl, fullLook, city: v7Center ?? view.center, zoom: CARD_ZOOM, rect, radius: edge ? 0 : radius.xl, border: themes[theme].border, bg: themes[theme].bgElevated });
    }).catch(() => undefined);
    return () => { live = false; };
  }, [growsHere, v7On, still, v7Warm, markers, fullMarkers, tpl, fullLook, theme, view.center.lat, view.center.lng, cardCover, edge]); // eslint-disable-line react-hooks/exhaustive-deps
  // The card gone (its tab let go): the layer goes with it.
  useEffect(() => () => { if (growsHere) v7Drop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The card's picture (cardShot): for exactly this look (who, theme, centre, size, lock, Reduce Motion);
  // one with its pins only while they are exactly the ones about to be drawn (the marker list's hash).
  const scale = PixelRatio.get();
  const cardWidth = cardW || Math.round(windowW - 2 * spacing.lg);
  // Moving in (moveIn): the full map's middle that the card's map lines up with (it opens centred where the card was).
  const cardMiddle = useMemo(() => mapMiddle(windowW, windowH, cardWidth, cardHeight ?? HEIGHT), [windowW, windowH, cardWidth, cardHeight]);
  // The map's look itself is in the key, so a picture is never shown over a map that draws differently now (an update).
  const lookSig = useMemo(() => hashText(JSON.stringify(cardLook(lookFor(themes[theme]))) + STYLE + MAP_PIN_CSS), [theme]);
  // Never for a card centred on your own spot (far from any town the app knows): nothing of where you are is kept.
  const key = !expanded && model.city && !model.cityExact ? shotKey({ user: me.id, theme, look: lookSig, lat: (cardCity ?? model.city).lat, lng: (cardCity ?? model.city).lng, zoom: CARD_ZOOM, w: cardWidth, h: cardHeight ?? HEIGHT, scale, lock: lock ?? 'open', still }) : '';
  // Of the pins the card draws (they may wait a moment behind the live list: cardPins).
  const markerHash = useMemo(() => (expanded ? '' : hashText(JSON.stringify({ items: cardPins.current, tpl }))), [expanded, cardPins.current, tpl]); // eslint-disable-line react-hooks/exhaustive-deps
  // The loading look's extras (MAP_LOADING): your face with Location on ('B'); any picture kept of this place, softened ('D').
  const loadingMe = MAP_LOADING === 'B' && !expanded && place.locationOn && model.mePos ? me : null;
  const loadingSoft = MAP_LOADING === 'D' && softShotAllowed(me) && !expanded && model.city && !model.cityExact ? peekPlaceShot(me.id, model.city.lat, model.city.lng, theme) : null;
  const keyNow = useRef(key);
  const keepNoneNow = useRef(keepNone);
  keepNoneNow.current = keepNone;
  keyNow.current = key;
  const hashNow = useRef(markerHash);
  hashNow.current = markerHash;
  const pickCover = (): Cover => {
    const shot = expanded ? null : peekCardShot(key, markerHash);
    return shot ? { uri: shot.uri, kind: shot.kind, hash: markerHash } : { uri: null, kind: 'sketch', hash: markerHash };
  };
  const [cover, setCover] = useState<Cover>(pickCover);
  // A better cover for the look now (the city settled, the pins in, the pictures read), swapped only
  // while nobody can see the card: what is on screen never changes under someone's eyes.
  useEffect(() => {
    if (expanded || cardUp) return;
    const next = pickCover();
    if (next.uri === cover.uri && next.kind === cover.kind) return;
    if (inViewNow()) return;
    setPhotoIn(false);
    setCover(next);
  }, [key, markerHash, shotsVersion, cardUp]); // eslint-disable-line react-hooks/exhaustive-deps
  /**
   * The map is going again (a fresh page, a new place): covered again at once. A new place, only ever while
   * out of sight. A page the phone stopped or whose drawing it took back (`lost`) may be noticed with the card
   * in view: the surface under it is blank already, so its picture goes straight over it, never the sketch.
   */
  const [lostCover, setLostCover] = useState(false);
  const lostNow = useRef(false);
  // A lost page is never left covered: one that has not drawn within 8 s is shown as it is (its map is up,
  // the streets on their way) or, with no map at all yet, says "Map didn't load · Tap to try again".
  // A page still talking (loading slowly) is given more time, up to 45 s, before it is called a failure;
  // the load's own clocks (useMapLoad) can say so sooner.
  const [lostFailed, setLostFailed] = useState(false);
  const lostGuard = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (lostGuard.current) clearTimeout(lostGuard.current); }, []);
  // Whether the card on show was drawn (onPainted), not just shown by a guard on a half-drawn page:
  // only a drawn card is photographed (cardShot), and a guard-shown one can still say it failed.
  const [drawn, setDrawn] = useState(false);
  coverAgainRef.current = (lost = false) => {
    stopWait.current();
    if (lostGuard.current) { clearTimeout(lostGuard.current); lostGuard.current = null; }
    setLostFailed(false);
    if (lost) {
      const from = Date.now();
      const check = () => {
        lostGuard.current = null;
        if (canvas.current?.isUp()) { showCardRef.current(false); return; }
        if ((canvas.current?.quiet() ?? Infinity) < 5000 && Date.now() - from < 45000) { lostGuard.current = setTimeout(check, 4000); return; }
        setLostFailed(true);
      };
      lostGuard.current = setTimeout(check, 8000);
    }
    lostNow.current = lost;
    setLostCover(lost);
    setDrawn(false);
    setCardUp(false);
    setCoverGone(false);
    coverIn.value = 1;
    setPhotoIn(false);
    setCover(pickCover());
  };
  const stopWait = useRef<() => void>(() => undefined);
  useEffect(() => () => stopWait.current(), []);
  /** The map has drawn: the cover goes, as quietly as it can. */
  const showCard = (real = true) => {
    // Already shown by a guard, and now it has really drawn: nothing to reveal, it just counts as drawn.
    if (cardUp && real) {
      if (jumpGuard.current) { clearTimeout(jumpGuard.current); jumpGuard.current = null; }
      setDrawn(true);
      setLostFailed(false);
      return;
    }
    if (jumpGuard.current) { clearTimeout(jumpGuard.current); jumpGuard.current = null; }
    if (lostGuard.current) { clearTimeout(lostGuard.current); lostGuard.current = null; }
    setLostFailed(false);
    lostNow.current = false;
    setLostCover(false);
    setDrawn(real);
    setCardUp(true);
    stopWait.current();
    const curtain = curtainState();
    // A picture of exactly this card: the map under it is the same, so it just goes.
    const same = cover.kind === 'card' && photoIn && cover.hash === hashNow.current;
    // Nobody looking (the curtain still over it, the section or tab off to the side, the app away): no fade to catch, it is just there.
    if (same || curtain === 'up' || !onScreen || props.visible === false || props.inView?.() === false || AppState.currentState !== 'active') {
      coverIn.value = 0;
      setCoverGone(true);
      painted?.();
      return;
    }
    painted?.();
    const fade = () => { coverIn.value = withTiming(0, { duration: MAP_REVEAL_MS, easing: Easing.inOut(Easing.quad) }, (done) => { if (done) runOnJS(setCoverGone)(true); }); };
    // The curtain still fading (a slow open): the cover's fade starts at once under it rather than waiting
    // for the curtain to end, so the sketch never lingers behind it; both are soft, nothing pops.
    fade();
  };
  showCardRef.current = showCard;
  // Given up on: "Map didn't load" fades in over the cover (and back off for a retry), at once out of sight.
  const failed = !expanded && (mapStatus === 'failed' || lostFailed) && (!cardUp || !drawn);
  const failIn = useSharedValue(0);
  const failFade = useAnimatedStyle(() => ({ opacity: failIn.value }));
  // After "Tap to try again" its words stay until it has faded off, so nothing goes in one frame.
  const [failShown, setFailShown] = useState(false);
  useEffect(() => {
    if (expanded) return;
    const to = failed ? 1 : 0;
    if (failed) setFailShown(true);
    const off = () => { if (!failed) setFailShown(false); };
    if (inViewNow()) failIn.value = withTiming(to, { duration: MAP_REVEAL_MS, easing: Easing.inOut(Easing.quad) }, (done) => { if (done) runOnJS(off)(); });
    else { failIn.value = to; off(); }
  }, [failed]); // eslint-disable-line react-hooks/exhaustive-deps
  // Keeping the card's picture fresh: once it has drawn and been still a moment in view, the map alone
  // (from the page) and the card with its pins (a photograph of the map, never of what is over it).
  const mapBox = useRef<View | null>(null);
  const shotFor = useRef<string | null>(null);
  useEffect(() => {
    if (expanded || keepNone || !cardUp || !drawn || !coverGone || !key) return undefined;
    let tries = 0;
    const t = setInterval(() => {
      tries += 1;
      if (tries > 8) { clearInterval(t); return; }
      if (!inViewNow() || curtainState() !== 'down') return;
      if (!hasCardShot(key, 'streets')) { shotFor.current = key; canvas.current?.shoot(); return; }
      clearInterval(t);
      // Never a picture with your own pin in it (the card drawing the full map's pins shows where you are): its streets only.
      if (cardCaptureBroken() || hasCardShot(key, 'card', markerHash) || !mapBox.current || markers.some((m) => m.id === 'me')) return;
      const k = key, h = markerHash;
      captureRef(mapBox.current, { format: 'jpg', quality: 0.92, result: 'base64' })
        .then((b64) => { if (k === keyNow.current && h === hashNow.current && !keepNoneNow.current) saveCardShot(k, h, b64); })
        .catch(() => undefined);
    }, 1200);
    return () => clearInterval(t);
  }, [expanded, keepNone, cardUp, drawn, coverGone, key, markerHash]); // eslint-disable-line react-hooks/exhaustive-deps
  // Moving in (MAP_ZOOM): what grows out of the card must be the card's own picture, never a blank page (simulator proof,
  // Nov 30, the reel). When no kept picture is exactly what the card shows (Only me or a teen who has not chosen, whose
  // card keeps nothing on this device; a card on your own spot or with your own pin; an old one), a picture of the card
  // as it shows now is taken and held in memory only, never stored: let go with the card, and taken again whenever what
  // it shows changes. With none yet (a tap in its first moment), the card opens the full map as before (openCard).
  const memShot = useRef<{ sig: string; uri: string } | null>(null);
  const memSig = `${theme}|${lookSig}|${view.center.lat.toFixed(5)},${view.center.lng.toFixed(5)}|${cardWidth}x${cardHeight ?? HEIGHT}@${scale}|${lock ?? 'open'}|${still ? 1 : 0}|${markerHash}`;
  const memSigNow = useRef(memSig);
  memSigNow.current = memSig;
  const keptCard = !keepNone && !!key && hasCardShot(key, 'card', markerHash);
  // On show this very moment (never once a page has started to cover it: a map page under another draws nothing, and
  // its picture came out black, simulator proof, Nov 30), before and after the picture is taken. Heard only when the
  // card can move in at all (moveInLinked: a module constant, so the hooks' order never changes): otherwise the card
  // would redraw in the very tap that opens any page from Community, which useIsFocusedLater spares it (Oct 25).
  const shownNow = moveInLinked('map') ? useIsFocusedNow() : false;
  const shownNowRef = useRef(shownNow);
  shownNowRef.current = shownNow;
  useEffect(() => {
    if (expanded || !growsHere || !onExpand || !mapZoom || !moveInLinked('map') || keptCard || !cardUp || !drawn || !coverGone) return undefined;
    if (memShot.current?.sig === memSig) return undefined;
    let tries = 0;
    const t = setInterval(() => {
      tries += 1;
      if (tries > 8) { clearInterval(t); return; }
      if (!shownNowRef.current || !inViewNow() || curtainState() !== 'down' || !mapBox.current || cardCaptureBroken()) return;
      clearInterval(t);
      const sig = memSig;
      captureRef(mapBox.current, { format: 'jpg', quality: 0.9, result: 'data-uri' })
        .then((uri) => {
          // Still what the card shows, still on show, and not blank (a blank photograph is a few kilobytes).
          const ok = sig === memSigNow.current && shownNowRef.current && inViewNow() && (uri.length - uri.indexOf(',') - 1) * 0.75 >= MIN_SHOT_BYTES;
          if (ok) memShot.current = { sig, uri };
          if (SIM_DRIVER) simLog(`[move-in] card picture in memory ${ok ? 'kept' : 'dropped'} ${Math.round(uri.length * 0.75 / 1024)} KB`);
        })
        .catch(() => undefined);
    }, 1200);
    return () => clearInterval(t);
  }, [expanded, growsHere, mapZoom, keptCard, cardUp, drawn, coverGone, memSig, shownNow]); // eslint-disable-line react-hooks/exhaustive-deps
  // The map's bridge (MAP_BRIDGE): the card's page is drawn the screen's height and more (MAP_TALL_MARGIN each way), centred on
  // the card, only its middle showing (MapCanvas `tall`: nothing about the card's own frame changes). Fixed as its page is made:
  // the switch reaching this person later takes effect when the card's page is next made anyway, never by making it again.
  const bridgeCard = growsHere && !expanded && !!onExpand && moveInLinked('map') && mapBridgeLinked() && mapZoom && mapBridge;
  const tallH = Math.round(windowH + 2 * MAP_TALL_MARGIN);
  const cardTall = useMemo(() => (bridgeCard ? { W: Math.round(windowW), H: tallH } : null), [bridgeCard, windowW, tallH]);
  // A picture of all of those streets (no pins: they are not part of the map's drawing), held in memory only (cardShot's
  // keepTallShot: never stored, let go on sign-out, when who may be seen changes and with Location off), taken once the card
  // has drawn and is on show and still, and again whenever what it shows changes. None yet: the card opens as before.
  const tallSig = `${theme}|${lookSig}|${view.center.lat.toFixed(5)},${view.center.lng.toFixed(5)}|${Math.round(windowW)}x${tallH}@${scale}|${lock ?? 'open'}|${still ? 1 : 0}`;
  const tallSigNow = useRef(tallSig);
  tallSigNow.current = tallSig;
  const tallFor = useRef<string | null>(null);
  const [tallVersion, setTallVersion] = useState(0);
  useEffect(() => {
    if (!bridgeCard || !cardUp || !drawn || !coverGone || !shownNow || hasTallShot(tallSig)) return undefined;
    let tries = 0;
    const t = setInterval(() => {
      tries += 1;
      if (tries > 8) { clearInterval(t); return; }
      if (!shownNowRef.current || !inViewNow() || curtainState() !== 'down') return;
      tallFor.current = tallSig;
      canvas.current?.tallShot();
    }, 1200);
    return () => clearInterval(t);
  }, [bridgeCard, cardUp, drawn, coverGone, shownNow, tallSig, tallVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const cardTallNow = useRef(cardTall);
  cardTallNow.current = cardTall;
  const onTallShot = (data: string, w: number, h: number) => {
    const sig = tallFor.current;
    tallFor.current = null;
    // Still what the card shows, and still on show; and drawn at the very size the bridge lines up on (a page made before
    // the switch reached this person, or before the window changed, is not: review, Nov 30).
    const t = cardTallNow.current;
    const sized = !!t && Math.abs(w - t.W) <= 1 && Math.abs(h - t.H) <= 1;
    const ok = !!sig && sig === tallSigNow.current && shownNowRef.current && sized;
    if (SIM_DRIVER) simLog(`[move-in] tall picture ${ok ? 'kept' : 'dropped'} ${Math.round(data.length * 0.75 / 1024)} KB ${w}x${h}${sized ? '' : ' (not this size)'}`);
    if (!ok || !sig) return;
    keepTallShot(sig, data);
    // Decoded ahead into memory only (never the disk), so the full map shows it from its first frame.
    const t0 = Date.now();
    void PhotoImage.prefetch(data, 'memory').then((done) => { if (SIM_DRIVER) simLog(`[move-in] tall picture ready ${done ? 1 : 0} ${Date.now() - t0}ms`); }).catch(() => undefined);
    setTallVersion((v) => v + 1);
  };
  // Where the card's map is on the screen, measured as a finger goes down on it (no drawing: a ref): the bridge lines the
  // full map up on exactly that. Also where Apple's zoom lines the full map's middle up with the card, should the full map's
  // own mark of it (ZoomTargetBox) be gone by the time it closes.
  const pressAt = useRef<{ x: number; y: number; w: number; h: number; at: number } | null>(null);
  const [alignAt, setAlignAt] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const measureCard = () => {
    const box = mapBox.current;
    if (!bridgeCard || !box) return;
    box.measureInWindow((x, y, w, h) => {
      if (!(w > 0 && h > 0)) return;
      pressAt.current = { x, y, w, h, at: Date.now() };
      if (!alignAt || Math.abs(alignAt.x - x) > 0.5 || Math.abs(alignAt.y - y) > 0.5 || Math.abs(alignAt.width - w) > 0.5 || Math.abs(alignAt.height - h) > 0.5) setAlignAt({ x, y, width: w, height: h });
    });
  };
  // The full map closing back into the card (MAP_CLOSE_CLIP) is over once Community has come back to rest (the tab bar waits till then).
  const navigation = useNavigation();
  useEffect(() => {
    if (!growsHere) return undefined;
    type Listen = (name: string, fn: (e?: { data?: { closing?: boolean } }) => void) => () => void;
    const parent = (navigation as unknown as { getParent?: () => { addListener?: Listen } | undefined }).getParent?.();
    const off = parent?.addListener?.('transitionEnd', (e) => {
      if (e?.data?.closing) return;
      setMoveInClosing(false);
      mapTimingMark('closed', 'back');
      mapTimingFile('back');
    });
    return () => off?.();
  }, [growsHere, navigation]);
  // Where the card was, for next time (mapModel's hint): only a centre from a real fix.
  useEffect(() => {
    if (!expanded && !keepNone && cardUp && place.locationOn && place.at && model.city && !model.cityExact) setCardHint(me.id, { lat: model.city.lat, lng: model.city.lng, name: cityName });
  }, [expanded, keepNone, cardUp, cityKey, cityName]); // eslint-disable-line react-hooks/exhaustive-deps

  const mapView = (
    <MapCanvas
      ref={canvas}
      active={onScreen && props.visible !== false}
      center={view.center}
      zoom={view.zoom}
      look={look}
      interactive={expanded}
      markers={bridge && cardPinsOn ? bridge.markers : cardPins.current}
      tpl={tpl}
      // The full map's first pins come in as one wave (once any sheet over it has gone); a tap on "+N" zooms in clear of the bars and the cards.
      // Opened by the card growing into it: its pins are the card's, there from its first moment (over the pictures), never a wave.
      // Moved in over the bridge (MAP_BRIDGE): the card's own pins, simply there from its first moment; its others come in once it has taken over.
      popIn={expanded && !growFrom && !bridge}
      now={!!growFrom || !!bridge}
      calmStart={!!bridge}
      firstLook={bridge ? 'card' : undefined}
      fastPaint={!!bridge}
      offsetY0={bridge?.offsetY ?? 0}
      tall={cardTall}
      onTallShot={bridgeCard ? onTallShot : undefined}
      onFrame={() => frameWait.current?.()}
      // A finger on the map itself (never Back or the search over it): the bridge goes at once, a glide stops and the rest comes in.
      onTouch={bridge ? () => { if (closingNow.current) return; if (bridgeUpNow.current) dropBridgeNow.current(false); else if (bridgePicNow.current || settlingNow.current || pinsDrawn.current) bridgeOff(); } : undefined}
      veil={veil}
      full={fullCard}
      // v7: the card's and the full map's pulses keep the wall clock's phase, as the zoom layer's do (MapCanvas phaseLock).
      phaseLock={v7On || (expanded && zoomOn)}
      onPainted={expanded ? undefined : () => showCard()}
      onShot={expanded ? undefined : (data) => {
        // The check-in zoom's grow asked for the card's map alone (growReady), and the card's picture cover maybe too.
        shotWaiters.current.slice().forEach((give) => give(data));
        const k = shotFor.current; shotFor.current = null; if (k && k === keyNow.current && !keepNoneNow.current) saveStreetsShot(k, data);
      }}
      // The phone stopped the page (or took back its drawing) while the app was away: covered again before anyone looks.
      onLost={expanded ? undefined : () => { if (cardUp) coverAgainRef.current(true); }}
      // Given up on: the opening curtain stops waiting for it, and the card (or the full map's pill) says so.
      onStatus={(status) => { setMapStatus(status); if (!expanded && status === 'failed') painted?.(); }}
      holdPins={expanded && holdPins && !growFrom && !(bridge && cardPinsOn)}
      // Zooming to fit a "+N": the top's two rows (and a face's reach) kept clear, as in a browser (PIN_FIT_TOP).
      pad={{ top: insets.top + PIN_FIT_TOP, bottom: 250, left: 50, right: 50 }}
      onTap={(id) => {
        // The still card is one button: any tap on it opens the full map.
        if (!expanded) { onExpand?.(); return; }
        // The same light tick as the map's other taps (Oct 22 sweep).
        haptics.tap();
        if (id === 'me') { model.select(null); model.selectCourt(null); model.selectHit(null); setMeOpen(true); }
        else if (id.startsWith('c:')) { setMeOpen(false); model.selectCourt(id.slice(2)); }
        else if (id.startsWith('h:')) { setMeOpen(false); model.selectHit(id.slice(2)); }
        else if (id.startsWith('p:')) { setMeOpen(false); model.select(id.slice(2)); }
      }}
      // A tap on the map puts away whatever is up (the list of players too), back to the bare map.
      onMapTap={() => { model.select(null); model.selectCourt(null); model.selectHit(null); setMeOpen(false); setListOpen(false); }}
      // Courts and their rings for where the map came to rest, zoomed in on a town (both check the zoom); and who is in view.
      onMove={(c, zoom, bounds) => { if (!expanded) return; if (bridge) camMoved.current = true; model.loadRings(c, zoom); if (model.courtsOn) void model.loadCourts(c, zoom); model.loadPlayersIn(bounds); }}
      farBelow={COURTS_MIN_ZOOM}
      onFar={expanded ? setFar : undefined}
      // Only with the zoom on: the page's word is for this swoop alone, and the map is exactly as before without it.
      onSwooped={expanded && zoomOn ? (_arrived, id) => swoop.done(id) : undefined}
    />
  );

  // The full map: Android's Back closes the card that is up (yours, a player's,
  // a court's, a hit's, a place's, the list of players), then clears a search, and only then leaves the map.
  useAndroidBack(() => {
    if (meOpen) { setMeOpen(false); return true; }
    if (model.selected) { model.select(null); return true; }
    if (model.selectedCourt) { model.selectCourt(null); return true; }
    if (model.selectedHit) { model.selectHit(null); return true; }
    if (model.place) { model.clearPlace(); return true; }
    if (listOpen) { setListOpen(false); return true; }
    if (model.query.trim()) { model.setQuery(''); return true; }
    return false;
  }, expanded);

  // headingTweaks 1C: where the card's pins sit, from its middle, so the town's name block there moves clear of them.
  const pinsFrom = cardCity ?? model.city;
  const pinsAt = useMemo(
    () => (edge && MAP_OLD_MIDDLE && !expanded && !fullCard && pinsFrom ? cardPlayers.map((p) => cardOffset(pinsFrom, p.at)) : undefined),
    [edge, expanded, fullCard, cardPlayers, pinsFrom?.lat, pinsFrom?.lng], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // What sits on the card (its words, Up to hit, the weather): one set of props, the card's and (v7) the zoom layer's copy.
  const overlayProps = { avoid: pinsAt, cityName, count: onCardCount, placeCount: model.cardCourts.length, hitCount: hitCount !== undefined && model.cardFromYou && !holding ? hitCount : model.cardHits.length, weather, checkIn: onToggleLocation ? cardCheckIn : undefined, lock, inviting: invitingShown.current, uthTip, reask, chip: fullCard, label: edge };
  useEffect(() => { if (v7Warm) v7SetOverlay({ ...overlayProps, uthTip: false, reask: false }); });
  // v8: the full map's buttons as they will be when it opens, for the copies over the layer (and the full map itself until it
  // has taken over); held still from the tap. The Up to hit control is the card's own, live.
  useEffect(() => {
    if (!v7Warm) return;
    const c: ChromeData = { cityName, homeKnown: model.homeKnown, weather, filter: 'all', courtsOn: true, courtsLoading: false, zoomNote: false, tray: model.tray, nearestCourts: model.nearestCourts, lock, nearTown: model.nearTown };
    v7SetChrome(c as unknown as V7Chrome);
    v7SetChromeControl(cardCheckIn);
  });
  // The iPhone's Community map (edge): while the card asks for a city instead (no map), the page shows Open to hit in its usual place.
  const cityless = !expanded && !model.city && !model.cityPending;
  useEffect(() => { onCityless?.(cityless); }, [cityless]); // eslint-disable-line react-hooks/exhaustive-deps
  // The iPhone's Community map (edge): the card square to the screen's edges, and what lies over its foot (Open to hit),
  // beside the card rather than in it, so its taps and its sideways scroll are its own, never the card's. Always in the
  // same holder with edge (Open to hit there or not), so the card's map is never built again when it comes or goes.
  const withFoot = (card: React.ReactElement) => (edge ? <View>{card}{cardFoot}</View> : card);
  if (!expanded && !model.city) {
    // A city still being looked up holds the card's place, looking as the map will while it loads; no city at all asks for one.
    return model.cityPending ? withFoot(<View style={[styles.card, cardHeight ? { height: cardHeight } : null, edge && styles.cardEdge]}><MapCardLoading /></View>) : <CitylessCard onOpenMap={onExpand} />;
  }
  if (!expanded) {
    // Given up on, the card is one button that tries again; otherwise it opens the full map (a tap only, when the page
    // tells taps from drags: `tapOk`).
    // Community's card (grow): its map moves in to the full map (moveIn, MAP_ZOOM) for those it is on; for everyone else, and
    // with the switch off, exactly as before. Only a tap opens it (tapOk), never a drag that started on it.
    const moveCard = growsHere && !!onExpand;
    const cardH = cardHeight ?? HEIGHT;
    const openCard = (zoom: boolean): boolean => {
      if (failed) { setLostFailed(false); canvas.current?.retry(); return false; }
      if (!onExpand || growBusy.current || (tapOk && !tapOk())) return false;
      if (!mapZoom) { onExpand(); return true; }
      // Never on top of Up to hit's own move (v7), nor twice from one double tap.
      if (v7Flying() || Date.now() - movedAt.current < 1000) return false;
      // What the card shows now, pins and all: the picture kept for exactly this, or the one held in memory (memShot).
      // A streets-only picture would drop the pins as the move starts, and none at all would grow a blank page: then the
      // full map opens as before (review, Nov 30).
      const kept = key && !keepNone ? peekCardShot(key, markerHash) : null;
      const shot = kept?.kind === 'card' ? kept.uri : memShot.current?.sig === memSig ? memShot.current.uri : null;
      if (!shot) {
        if (SIM_DRIVER) simLog('[move-in] map tap: no picture of the card yet, opens as before');
        onExpand();
        return false;
      }
      // The bridge (MAP_BRIDGE): the card's streets the screen's height, where the card is to the point, within reach of them.
      // Anything missing (its tall picture not taken yet, the card too far from the screen's middle): the full map opens as before.
      let bridgeHand: Parameters<typeof handMapMoveIn>[0]['bridge'];
      if (bridgeCard) {
        const tall = peekTallShot(tallSig);
        const at = pressAt.current && Date.now() - pressAt.current.at < 4000 ? pressAt.current : null;
        const offsetY = at ? at.y + at.h / 2 - windowH / 2 : Infinity;
        if (!tall || !at || Math.abs(offsetY) > MAP_TALL_MARGIN) {
          if (SIM_DRIVER) simLog(`[move-in] map tap: no bridge (${!tall ? 'no tall picture' : !at ? 'not measured' : `off middle ${Math.round(offsetY)}`}), opens as before`);
          onExpand();
          return false;
        }
        bridgeHand = { top: at.y, seen: Math.max(0, at.h - cardCover), offsetY, tall, tallH, markers: cardPins.current };
        // Back's fold (MAP_CLOSE_CLIP): Community as it is now, while nothing on it moves yet, and what it rests on.
        const host = mapCloseClipOn() ? growHost() : null;
        if (host) { bridgeHand.page = shootPage(host); bridgeHand.pageSig = pageSigNow.current; bridgeHand.pagePeople = peopleShotsVersion(); }
      }
      movedAt.current = Date.now();
      // The full map opens on exactly what the card shows, its picture over the middle until its own streets have drawn.
      handMapMoveIn({ center: view.center, zoom: CARD_ZOOM, w: bridgeHand ? pressAt.current!.w : cardWidth, h: bridgeHand ? pressAt.current!.h : cardH, shot, bridge: bridgeHand });
      moveShot.current = shot;
      frozen.current = true;
      frozenCovered.current = false;
      setTimeout(() => { if (!frozenCovered.current) unfreeze(); }, FREEZE_UNUSED_MS);
      if (SIM_DRIVER) simLog(`[move-in] map tap zoom=${zoom ? 1 : 0} shot=${kept?.kind === 'card' ? 'card' : 'memory'}${bridgeHand ? ` bridge top=${Math.round(bridgeHand.top)} oy=${Math.round(bridgeHand.offsetY)}` : ''}`);
      // On an iPhone without Apple's zoom: a quick fade (moveInAnimation), never the slide. With it, the card's Link opens it.
      if (!zoom) router.push({ pathname: '/map', params: { [MOVE_IN_PARAM]: '1' } });
      return true;
    };
    const cardPress = (
      <Pressable
        accessibilityRole={failed || onExpand ? 'button' : undefined}
        accessibilityLabel={failed ? "The map didn't load. Tap to try again" : 'Map of courts, open hits and friends up to hit'}
        onPress={moveCard ? undefined : failed ? () => { setLostFailed(false); canvas.current?.retry(); } : onExpand ? () => { if (!growBusy.current && (!tapOk || tapOk())) onExpand(); } : undefined}
        disabled={!failed && !onExpand}
        onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w > 0 && w !== cardW) setCardW(w); }}
        onPressIn={bridgeCard ? measureCard : undefined}
        ref={spot.ref}
        style={[styles.card, cardHeight ? { height: cardHeight } : null, edge && styles.cardEdge]}
      >
        {/* Not yet drawn: covered, not tappable, and not read out (the city and its players come with the map). */}
        <View pointerEvents={cardUp ? 'auto' : 'none'} accessibilityElementsHidden={!cardUp} importantForAccessibility={cardUp ? 'auto' : 'no-hide-descendants'} style={StyleSheet.absoluteFill}>
          {/* The map alone, photographed for the card's picture (never what lies over it). */}
          <View ref={mapBox} collapsable={false} style={StyleSheet.absoluteFill}>{mapView}</View>
          {/* Where the full map moves in from (moveIn: the map's box, never Up to hit's pill or the words over it), lined up
              with the full map's middle; a see-through place over the map, so the card's map stays on show (ZoomSourceBox). */}
          {/* Over the bridge (MAP_BRIDGE): the place reaches from the card's top to the screen's foot, so Apple's zoom grows the
              page from there up, its foot (the players pill, Back to me) in it from the first frame, never clipped off below it
              (review, Nov 30: a grey band under a short, round-cornered page, and the pill arriving after the rest). */}
          {moveCard ? <ZoomSourceBox kind="map" alignmentRect={bridgeCard && alignAt ? { ...alignAt, height: windowH - alignAt.y } : cardMiddle} height={bridgeCard && alignAt ? windowH - alignAt.y : undefined} /> : null}
          {/* Moving in, on the way back: the card's picture over its map while the full map shrinks back into it (closeShot). */}
          {closeShot ? (
            <Reanimated.View exiting={CLOSE_SHOT_OUT} pointerEvents="none" style={StyleSheet.absoluteFill}>
              <PhotoImage source={{ uri: closeShot }} contentFit="fill" transition={0} cachePolicy="memory" style={StyleSheet.absoluteFill} />
            </Reanimated.View>
          ) : null}
          {/* Over the map until it has drawn: the card's picture (cardShot), under the city's name and counts, which are live. */}
          {!coverGone && cover.uri ? (
            <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, coverFade]}>
              <PhotoImage
                source={{ uri: cover.uri }}
                contentFit="fill"
                transition={0}
                cachePolicy="memory"
                style={StyleSheet.absoluteFill}
                // On screen: the curtain may lift onto it, a card that already shows its streets.
                onLoad={() => {
                  // Only taken while nobody can see the swap (under the curtain, or out of view): one that
                  // arrives late, in view, is let go, and the sketch stays for its one slow fade.
                  // Back over a blank surface (the page was lost), it is taken in view too: blank to picture, not map to sketch.
                  if (curtainState() !== 'up' && inViewNow() && !lostNow.current) { setCover({ uri: null, kind: 'sketch', hash: markerHash }); return; }
                  setPhotoIn(true);
                  painted?.();
                }}
                onError={() => setCover({ uri: null, kind: 'sketch', hash: markerHash })}
              />
            </Reanimated.View>
          ) : null}
          <GrowAwayContext.Provider value={growsHere}>
            <PreviewOverlay {...overlayProps} />
            <CardCredit lift={cardCover} />
          </GrowAwayContext.Provider>
        </View>
        {/* No picture (or not loaded yet): the loading sketch over all of it, the city's name and counts too (they come with the map), fading off it once. */}
        {!coverGone && (!cover.uri || !photoIn) && !(lostCover && cover.uri) ? (
          <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.cover, coverFade]}>
            <MapCardLoading me={loadingMe} soft={loadingSoft} moving={onScreen && !failed && props.visible !== false} />
          </Reanimated.View>
        ) : null}
        {/* Given up on: one quiet message over everything, which the card's tap tries again. */}
        <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, failFade]}>
          {failed || failShown ? <View style={[StyleSheet.absoluteFill, styles.cover]}><MapCardFailed /></View> : null}
        </Reanimated.View>
      </Pressable>
    );
    return withFoot(moveCard ? <ZoomLink kind="map" on={mapZoom} href={MOVE_IN_HREF} open={openCard}>{cardPress}</ZoomLink> : cardPress);
  }

  // Which card is up: yours, a player's, a court's, a hit's, a place's, the list of players, or none
  // (the bare map, only its buttons; or, not knowing where you are, the card asking).
  const stageKey = meOpen ? 'me'
    : model.selected ? `p:${model.selected.user.id}`
      : model.selectedCourt ? `c:${model.selectedCourt.id}`
        : model.selectedHit ? `h:${model.selectedHit.hit.id}`
          : model.place ? `place:${model.place.id}`
            : !model.homeKnown ? 'where'
              : listOpen ? 'list' : 'bare';
  const bare = stageKey === 'bare';
  // Under a card, its own colour runs on beneath the home indicator, so no map shows below it; it
  // lies over the card's foot, so the card's shadow never darkens it into a band (Oct 7), and it rises and
  // sinks with its card. With nothing up the map runs to the bottom edge, and only the buttons keep clear
  // of the bar (or, with no bar, of the home indicator).
  const foot = (card: React.ReactNode) => (barInset ? <View pointerEvents="box-none">{card}<View pointerEvents="none" style={[styles.foot, { height: barInset }]} /></View> : card);
  // Locked (checked with the server first), it says why in a note that stays to be read.
  const message = async (id: string) => {
    const lock = await actions.messageLock(id);
    if (lock) { showToast({ title: lock, icon: 'lock-closed-outline', long: true }); return; }
    router.push(`/messages/${actions.openConversationWith(id)}`);
  };
  // Into one of your groups (the sheet says if they can't be).
  const addToGroup = (id: string) => router.push({ pathname: '/pick-group', params: { user: id } });
  // The map's buttons, riding on whatever is up along the bottom; on the players list, they fade as it rises (ListCrown).
  // Made for each layer from its own key, so one on its way out keeps the buttons it had: only the bare map's carry the
  // players pill (Oct 10: made from what was up now, a closing card's buttons grew the pill as it sank, the ⓘ jumping up over it).
  // Near me (Oct 27, owner: "Near me should show people that have their location set in the area, like the city")
  // opens the players list: its town's players are listed there by their town, never put on the map (Apple
  // 5.1.2(i): pins stay friends only). Whatever card was up gives way to the list.
  // Every people chip does the same (Oct 28, owner: "The near me my level coaches etc. should be the same sideways
  // icons like following currently is"): Following, Open to hit, Near me, My level and Coaches each open the tray of
  // faces at rest, the full list a pull or See all away; All keeps the bare map and its pill.
  const pickFilter = (next: MapFilter) => {
    model.setFilter(next);
    if (next === 'all') return;
    setMeOpen(false);
    model.select(null);
    model.selectCourt(null);
    model.selectHit(null);
    model.clearPlace();
    setListTall(false);
    trayAt.current = 0;
    setListOpen(true);
  };
  // v8: opened by the zoom and not yet taken over, the buttons show their copies' picture (fz: ChromeData), never their own yet.
  const fz = growFrom?.v7 && !v7Live ? (v7ChromeNow() as unknown as ChromeData | null) : null;
  const buttons = (pill: boolean) => <View pointerEvents="box-none" style={styles.crown}><MapButtons lead={pill ? <PlayersPill items={fz ? fz.tray : model.tray} query={model.query} filter={fz ? fz.filter : model.filter} courts={fz ? fz.nearestCourts : model.nearestCourts} lock={fz ? fz.lock : lock} nearTown={fz ? fz.nearTown : model.nearTown} onOpen={() => { setListTall(false); trayAt.current = 0; setListOpen(true); }} /> : undefined} onRecentre={() => { model.select(null); model.selectCourt(null); model.selectHit(null); model.clearPlace(); canvas.current?.flyTo(model.homeView.center, model.homeView.zoom ?? CITY_ZOOM, 600); }} /></View>;
  // Zoomed out past about a city with the courts on: "Zoom in to see courts" (not over a court's card, nor a search).
  // Not while the bridge is up or the map is about to glide in (MAP_SETTLE): the map is coming closer, the courts with it.
  const zoomNote = model.courtsOn && far && !model.selectedCourt && !model.query.trim() && !bridgeUp && !settling;
  return (
    <View style={styles.fill} onLayout={(e) => setMapH(Math.round(e.nativeEvent.layout.height))}>
      {/* Opened by the card growing into it: the picture of the Community page, carrying on the push-in under the map's */}
      {/* page (see-through, its pins showing on the card's spots: MapCanvas veil) until its streets have come in over it; */}
      {/* over the card in it, the card's map alone (its words, buttons and your pin gone by then: mapGrow). */}
      {/* A page that moved since its picture: the card's map alone, which covers the screen by the time this opens. */}
      {growShot && growFrom ? (
        <Reanimated.View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Reanimated.View style={[{ position: 'absolute', left: growFrom.page.x, top: growFrom.page.y, width: growFrom.page.w, height: growFrom.page.h }, growPicture]}>
            {growFrom.shot ? <PhotoImage source={{ uri: growFrom.shot }} contentFit="fill" transition={0} cachePolicy="memory" style={StyleSheet.absoluteFill} /> : null}
            {growFrom.box ? (
              <View style={{ position: 'absolute', left: growFrom.box.rect.x - growFrom.page.x, top: growFrom.box.rect.y - growFrom.page.y, width: growFrom.box.rect.w, height: growFrom.box.rect.h, borderRadius: growFrom.box.radius, overflow: 'hidden' }}>
                <PhotoImage source={{ uri: growFrom.box.shot }} contentFit="fill" transition={0} cachePolicy="memory" style={StyleSheet.absoluteFill} />
              </View>
            ) : null}
          </Reanimated.View>
        </Reanimated.View>
      ) : null}
      {/* Where the card is, for Apple's zoom to line the page up on (no scaling: the page grows round the card from its own size);
          under everything, never a target for a finger. */}
      {bridge && moveIn ? <ZoomTargetBox kind="map" rect={{ left: 0, top: bridge.top, width: moveIn.w, height: windowH - bridge.top }} /> : null}
      {mapView}
      {moveIn && !bridge ? <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: look.background?.fill ?? colors.bgElevated }, movePaperStyle]} /> : null}
      {/* A swipe from the left edge closes it (iOS's own, the zoom's): the map never takes a finger that starts right at the edge,
          or it pans the map instead (simulator, Nov 30: an edge swipe over the map mostly moved the map, the first move in too). */}
      {bridge ? <View collapsable={false} style={styles.edgeGuard} /> : null}
      {/* The bridge: the card's streets the screen's height, centred where the card's map is (until the map has drawn them; then
          it fades off the same streets, their place names coming in from under it). */}
      {bridge && moveIn && bridgePic ? (
        <Reanimated.View pointerEvents="none" style={[styles.moveBand, { left: 0, top: bridge.top + moveIn.h / 2 - bridge.tallH / 2, width: windowW, height: bridge.tallH }, bridgeFadeStyle]}>
          <PhotoImage source={{ uri: bridge.tall }} contentFit="fill" transition={0} cachePolicy="memory" style={StyleSheet.absoluteFill} />
        </Reanimated.View>
      ) : null}
      {/* Over the bridge, a point short of its foot: a capture's last row of pixels can come out dark, a line across the streets. */}
      {moveIn?.shot ? (
        <Reanimated.View pointerEvents="none" style={[styles.moveBand, bridge ? { left: 0, top: bridge.top, width: moveIn.w, height: moveIn.h - 1 } : bandAt(mapMiddle(windowW, windowH, moveIn.w, moveIn.h)), moveCoverStyle]}>
          <PhotoImage source={{ uri: moveIn.shot }} contentFit="fill" transition={0} cachePolicy="memory" style={bridge ? { position: 'absolute', left: 0, top: 0, width: moveIn.w, height: moveIn.h } : StyleSheet.absoluteFill} />
        </Reanimated.View>
      ) : null}
      <Reanimated.View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + spacing.sm }, growFrom || moveIn ? topSlide : null]}>
        {/* Two rows (Oct 11, owner: "Two rows weather in search"): Back, the search and Location, the city and its weather in the bar itself; then the filter chips. */}
        <MapTopBar onBack={bridge ? closeMoveIn : onBack} query={model.query} onQuery={model.setQuery} checkIn={onToggleLocation ? (fz && chromeControl ? chromeControl : checkIn) : undefined} results={model.courtResults} onPickCourt={model.pickCourt} places={model.placeSearch} onPickPlace={model.pickPlace} players={model.query.trim() ? model.tray.length : 0} cityName={fz ? (fz.homeKnown ? fz.cityName : '') : model.homeKnown ? cityName : ''} weather={fz ? (fz.homeKnown ? fz.weather : null) : model.homeKnown ? weather : null} copy={!!fz} />
        <View onLayout={(e) => { const { y, height } = e.nativeEvent.layout; setChipsEnd(Math.round(y + height)); }}>
          <FilterChips filter={fz ? fz.filter : model.filter} onFilter={pickFilter} onAgain={(key) => { if (key !== 'all') pickFilter(key); }} courtsOn={fz ? fz.courtsOn : model.courtsOn} onCourts={model.toggleCourts} courtsLoading={fz ? fz.courtsLoading : model.courtsLoading} />
        </View>
        {/* Only while zoomed out: "Zoom in to see courts", under the chips. */}
        <ChipsNoteLine>
          {(fz ? fz.zoomNote : zoomNote) ? <CourtsZoomNote /> : null}
        </ChipsNoteLine>
        {/* Slow to come, or didn't: a small pill under the chips, clear of the pins around you. */}
        {/* The check-in zoom on its way down: the map is up, its streets come as it lands, so no "Loading map…" meanwhile. */}
        <MapLoadPill status={fz || (bridgeUp && !moveLate) || (swoop.busy && mapStatus === 'loading') ? 'painted' : mapStatus} onRetry={() => canvas.current?.retry()} />
        {/* Not checked in: one quiet ask, each time the map opens (Not now: gone for today). */}
        {/* The one-tap Check in bar over the map is gone (Oct 27, owner: "I don't like how there's two check in things take out the one on bottom of map"): the Check in button is the one way in. */}
      </Reanimated.View>
      <Reanimated.View pointerEvents="box-none" style={[styles.bottom, growFrom || moveIn ? bottomSlide : null]}>
        {/* What is up along the bottom (a card, or nothing) glides in and out, the map's buttons riding on top of it: CardStage. */}
        <CardStage
          cardKey={stageKey}
          kind={bare || stageKey === 'where' ? 'tray' : 'card'}
          crown={(key) => (key === 'list' ? <ListCrown>{buttons(false)}</ListCrown> : buttons(key === 'bare'))}
        >
          {bare ? (
            // Nothing up: only the room the buttons above keep clear of the home indicator (no tab bar on the full map).
            <View pointerEvents="none" style={{ height: Math.max(insets.bottom, spacing.md) }} />
          ) : foot(stageKey === 'where' ? (
            <WhereCard locating={locating} onLocation={onToggleLocation} />
          ) : stageKey === 'list' ? (
            <PlayersSheet items={model.tray} cityName={cityName} onSelect={model.select} onProfile={onOpen} nearTown={model.nearTown} query={model.query} filter={model.filter} courts={model.nearestCourts} onPickCourt={model.selectCourt} lock={lock} onUnlock={unlock} onClose={() => setListOpen(false)} openTall={listTall} onTall={setListTall} room={{ height: mapH, top: chipsEnd, foot: barInset }} stripAt={trayAt} />
          ) : meOpen ? (
            <YouSheet me={me} open={openToHit} teen={teen} onToggle={(on) => { void toggleOpen(on); }} onProfile={() => { setMeOpen(false); router.push('/(tabs)/profile'); }} onClose={() => setMeOpen(false)} seenBy={mapVisibility} onSeenBy={choosing ? () => { void askWhoSeesYou('manage'); } : undefined} />
          ) : model.selected ? (
            <PlayerSheet placed={model.selected} following={followingIds.includes(model.selected.user.id)} onClose={() => model.select(null)} onProfile={() => onOpen(model.selected!.user.id)} onMessage={() => message(model.selected!.user.id)} onAskToHit={actions.canMessage(model.selected.user.id) ? () => askToHit([model.selected!.user.id]) : undefined} onAddToGroup={() => addToGroup(model.selected!.user.id)} onFollow={() => { const who = model.selected!.user; if (followingIds.includes(who.id)) confirmUnfollow(who, () => actions.toggleFollow(who.id)); else actions.toggleFollow(who.id); }} />
          ) : model.selectedCourt ? (
            <CourtSheet court={model.selectedCourt} miles={milesBetween(home, model.selectedCourt)} ringed={model.ringed.has(model.selectedCourt.id)} today={!!today?.has(model.selectedCourt.id)} onClose={() => model.selectCourt(null)} />
          ) : model.selectedHit ? (
            <HitSheet hit={model.selectedHit.hit} miles={milesBetween(home, model.selectedHit.at)} onClose={() => model.selectHit(null)} />
          ) : model.place ? (
            <PlaceSheet place={model.place} rows={model.placeRows} loading={model.placeLoading} failed={model.placeFailed} onPickCourt={model.pickCourt} onRetry={model.retryPlace} onClose={model.clearPlace} played={model.ringFor} />
          ) : null)}
        </CardStage>
      </Reanimated.View>
      {/* MAP_CLOSE_CLIP: Community's picture, folding in from the top and the bottom down to the card's strip as Back closes the
          map (off the screen until then: a transform only, at rest away). */}
      {bridge && pagePic ? (
        <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.foldLayer, foldLayer]}>
          {/* The card's strip, as Community's picture has it (its map and pins, and the words over them). */}
          <Reanimated.View style={[styles.moveBand, { left: 0, right: 0, top: foldTop, height: Math.max(0, foldBottom - foldTop) }, foldCard]}>
            <PhotoImage source={{ uri: pagePic.uri }} contentFit="fill" transition={0} cachePolicy="memory" style={{ position: 'absolute', left: pagePic.x, top: pagePic.y - foldTop, width: pagePic.w, height: pagePic.h }} />
          </Reanimated.View>
          <Reanimated.View pointerEvents="none" style={[styles.curtain, { height: windowH }, curtainTop]}>
            <Reanimated.View style={[StyleSheet.absoluteFill, curtainTopIn]}>
              <PhotoImage source={{ uri: pagePic.uri }} contentFit="fill" transition={0} cachePolicy="memory" onDisplay={onPageHalf} style={{ position: 'absolute', left: pagePic.x, top: pagePic.y, width: pagePic.w, height: pagePic.h }} />
              <Reanimated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, unfoldDim]} />
            </Reanimated.View>
          </Reanimated.View>
          <Reanimated.View pointerEvents="none" style={[styles.curtain, { height: windowH }, curtainBottom]}>
            <Reanimated.View style={[StyleSheet.absoluteFill, curtainBottomIn]}>
              <PhotoImage source={{ uri: pagePic.uri }} contentFit="fill" transition={0} cachePolicy="memory" onDisplay={onPageHalf} style={{ position: 'absolute', left: pagePic.x, top: pagePic.y, width: pagePic.w, height: pagePic.h }} />
              <Reanimated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, unfoldDim]} />
            </Reanimated.View>
          </Reanimated.View>
        </Reanimated.View>
      ) : null}
      {/* ...the page's paper round the edges it draws in from, and all of it a touch dimmer (COVERED_DIM). */}
      {bridge && pagePic ? <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.foldRing, { borderColor: colors.bg }, foldRing]} /> : null}
      {bridge && pagePic ? <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, foldDim]} /> : null}
    </View>
  );
}

type Cover = { uri: string | null; kind: 'card' | 'streets' | 'sketch'; hash: string };

/** A rectangle (x, y, width, height) as a layer's place. */
const bandAt = (r: { x: number; y: number; width: number; height: number }) => ({ left: r.x, top: r.y, width: r.width, height: r.height });

/** v8: where the page and the card were as you tapped (window points). */
interface V7Pre { pageAt: Rect; cardAt: Rect }
/** v8: one tap's move (NearbyMap's v7Now). */
interface V7Tap {
  pre: Promise<V7Pre | null>;
  /** Set going (the layer flying), or given up (`over`); `trying`: waiting for the measures or the layer, `next` the newest spot meanwhile. */
  started: boolean;
  over: boolean;
  trying: boolean;
  next: LatLng | null;
  /** The server has said yes. */
  found: boolean;
  /** Your pin as the layer lands it, when it is not the one at where the move goes (a court lit: the full map's own, or none). */
  me?: CanvasMarker | null;
  /** Over once the move has been handed over or stopped, or none started. */
  arrival: Promise<void>;
  arrive: () => void;
}
/** v8: the full map's buttons as they will be when it opens (zoomV7's V7Chrome, in this file's own types). */
interface ChromeData { cityName: string; homeKnown: boolean; weather: Weather | null; filter: MapFilter; courtsOn: boolean; courtsLoading: boolean; zoomNote: boolean; tray: Listed[]; nearestCourts: CourtRow[]; lock: NearbyLock; nearTown: string }

/**
 * v8: the full map's buttons as they will be when it opens (its top bar, its filters, and along the bottom the players pill
 * and Back to me, at rest), drawn by the zoom layer over its map as the move lands (ZoomLayer). They slide in with `slide`
 * (0 off the screen, 1 in place: the full map's own slide, never a fade: their fill is the map's see-through one, MapGlass),
 * laid out exactly as the full map lays out its own, from the same parts, so when it takes over nothing moves. Never
 * touched, and no tips.
 */
export function ZoomChromeCopy({ p, slide }: { p: V7Chrome; slide: SharedValue<number> }) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const control = useV7ChromeControl(true) as CheckInControl | null;
  const d = p as unknown as ChromeData;
  const topAway = -(insets.top + 150);
  const bottomAway = insets.bottom + 170;
  const topSlide = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - slide.value) * topAway }] }));
  const bottomSlide = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - slide.value) * bottomAway }] }));
  const none = () => undefined;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Reanimated.View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + spacing.sm }, topSlide]}>
        <MapTopBar onBack={none} query="" onQuery={none} checkIn={control ?? undefined} players={0} cityName={d.homeKnown ? d.cityName : ''} weather={d.homeKnown ? d.weather : null} copy />
        <View>
          <FilterChips filter={d.filter} onFilter={none} courtsOn={d.courtsOn} onCourts={none} courtsLoading={d.courtsLoading} />
        </View>
        <ChipsNoteLine>
          {d.zoomNote ? <CourtsZoomNote /> : null}
        </ChipsNoteLine>
        <MapLoadPill status="painted" onRetry={none} />
      </Reanimated.View>
      <Reanimated.View pointerEvents="box-none" style={[styles.bottom, bottomSlide]}>
        <CardStage cardKey="bare" kind="tray" crown={() => <View pointerEvents="box-none" style={styles.crown}><MapButtons lead={<PlayersPill items={d.tray} query="" filter={d.filter} courts={d.nearestCourts} lock={d.lock} nearTown={d.nearTown} onOpen={none} />} onRecentre={none} /></View>}>
          <View pointerEvents="none" style={{ height: Math.max(insets.bottom, spacing.md) }} />
        </CardStage>
      </Reanimated.View>
    </View>
  );
}

/** The grow's pictures on the phone (mapGrow) that the full map shows: gone once it has taken over. */
const planShots = (p: GrowPlan | null) => (p ? [p.shot, p.box?.shot] : []);
/** Gone from the phone (temporary files either way): a picture taken of a view, or one written from the map's own drawing. */
function dropShots(uris: (string | null | undefined)[]) {
  for (const uri of uris) {
    if (!uri) continue;
    try { releaseCapture(uri.replace(/^file:\/\//, '')); } catch { /* not one of the picture tool's */ }
    try { const f = new File(uri); if (f.exists) f.delete(); } catch { /* a temporary file either way */ }
  }
}

/** The grow's pictures, readied while you are being found (growReady), for the moment you are up (growGo). */
interface GrowPrep {
  /** The page they were taken of. */
  page: View;
  /** Where the page, the card and its map were as they were taken (window coordinates). */
  at: { page: Rect; card: Rect; box: Rect } | null;
  /** The page, and the card's map alone (files), or null where it could not be had. */
  shot: string | null;
  box: string | null;
  /** Every file taken, to let go of. */
  files: string[];
  /** Done (however it went). */
  done: Promise<void>;
}
/** How long the card's map is given to send its own drawing; and how long, once you are found, the pictures are waited for. */
const MAP_ALONE_MAX_MS = 1500;
const PREP_WAIT_MAX_MS = 1200;
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, Math.max(0, ms)));
/** Where a view is on the screen; a view gone meanwhile never answers, so it is given up on after a moment. */
const rectOf = (v: View) => Promise.race([
  new Promise<Rect>((done) => v.measureInWindow((x, y, w, h) => done({ x, y, w, h }))),
  wait(500).then((): Rect => { throw new Error('not measured'); }),
]);
const fits = (r: Rect) => r.w > 0 && r.h > 0;
/**
 * The map's close (moveIn's MAP_CLOSE_CLIP): the Community page as it is now, with where it lies on the screen, as a JPEG data
 * URI held in memory only (never written anywhere); none if it cannot be had. Taken in the card's tap, before Apple's zoom
 * starts: a picture taken while the zoom ran made the screen draw Community at rest for two frames in the middle of the
 * move (simulator, Nov 30: the zoom began, Community snapped back, then the zoom again).
 */
function shootPage(host: View): Promise<PagePicture | null> {
  const t0 = Date.now();
  return Promise.all([rectOf(host), captureRef(host, { format: 'jpg', quality: 0.9, result: 'data-uri' })])
    .then(([r, uri]): PagePicture | null => {
      if (SIM_DRIVER) simLog(`[move-in] community picture ${Date.now() - t0}ms ${Math.round(uri.length * 0.75 / 1024)} KB at ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.w)}x${Math.round(r.h)}`);
      if (!fits(r) || (uri.length - uri.indexOf(',') - 1) * 0.75 < MIN_SHOT_BYTES) return null;
      void PhotoImage.prefetch(uri, 'memory').catch(() => false);
      return { uri, x: r.x, y: r.y, w: r.w, h: r.h };
    })
    .catch(() => null);
}
const same = (a: Rect, b: Rect) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.w - b.w) < 1 && Math.abs(a.h - b.h) < 1;
const asFile = (raw: string) => (raw.startsWith('file:') ? raw : `file://${raw}`);
/** The card's map alone, as its page drew it (a JPEG data URL), written to a temporary file the full map can show at once. */
function tempPicture(dataUrl: string): string | null {
  try {
    const file = new File(Paths.cache, `grow-${Date.now()}-${Math.round(Math.random() * 1e6)}.jpg`);
    file.create();
    file.write(dataUrl.replace(/^data:image\/\w+;base64,/, ''), { encoding: 'base64' });
    return file.uri;
  } catch {
    return null;
  }
}

const styleDefinitions = StyleSheet.create({
  card: { height: HEIGHT, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border },
  // The iPhone's Community map (edge): out to the screen's edges (past the page's side margins), square, a hairline above and below.
  cardEdge: { marginHorizontal: -spacing.lg, borderRadius: 0, borderLeftWidth: 0, borderRightWidth: 0, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  // The card's own colour, solid, over the map while it loads.
  cover: { backgroundColor: colors.bgElevated },
  fill: { flex: 1, backgroundColor: colors.bgElevated, overflow: 'hidden' },
  // Moved in: where the card's picture sits over the full map's middle (mapMoveIn's mapMiddle).
  moveBand: { position: 'absolute', overflow: 'hidden' },
  // The left edge of a full map moved in to: iOS's swipe back, never the map's pan (EDGE_GUARD wide).
  edgeGuard: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 20 },
  // Back's fold (MAP_CLOSE_CLIP): Community's picture, clipped to the part above (or below) the card's strip.
  curtain: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  // ...its pictures as one, settling a little smaller as it folds; the paper round them (wider than they draw in); the dim.
  foldLayer: { overflow: 'visible' },
  foldRing: { borderLeftWidth: 8, borderRightWidth: 8, borderTopWidth: 16, borderBottomWidth: 16 },

  top: { position: 'absolute', left: 0, right: 0, top: 0, gap: 2 },
  checkInBar: { marginHorizontal: spacing.md, marginTop: spacing.sm },
  // The map's buttons, riding on whatever is up along the bottom.
  crown: { marginBottom: spacing.md },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, justifyContent: 'flex-end' },
  // Under a card: the card's colour beneath the tab bar, a point up over the card's foot so no seam shows.
  foot: { backgroundColor: colors.surface, marginTop: -1 },
});
