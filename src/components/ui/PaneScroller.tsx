import { PaneShownContext } from '@/lib/loopShown';
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Keyboard, Platform, RefreshControl, ScrollView, StyleSheet, Text, View, type FlatList, type ListRenderItem, type ViewToken, type ViewabilityConfig, type ViewabilityConfigCallbackPairs, type ViewStyle } from 'react-native';
import Reanimated, { type SharedValue, cancelAnimation, runOnJS, runOnUI, scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

import * as haptics from '@/lib/haptics';
import { PullDisc, usePullDisc } from '@/components/PullDisc';
import { NATIVE_PULL, REFRESH_NEW } from '@/features/topAlert/topAlertLook';
import { PULL_DISARM, PULL_DISC, PULL_GAP, PULL_LAND_SLACK, PULL_LINE, PULL_MIN_SPIN, PULL_RETURN, WEB_PULL_LINE, fingerFor, pullFetch, pullRowLift, pullRowOpacity, rubberBand } from '@/lib/pullRefresh';
import { isPageDragging, sectionPan, subscribePageDragging } from '@/features/navigation/swipeLock';
import { KeyboardScrollContext, useKeyboardFollow } from '@/lib/keyboardScroll';
import { KEYBOARD_ROOM, useKeyboardRoom } from '@/lib/keyboardRoom';
import { TAB_FOR_KEY, subscribeScrollToTop } from '@/features/navigation/scrollToTop';
import { barCompact, glideBar } from '@/features/navigation/barShrink';
import { useTabActive } from '@/features/navigation/tabFocus';
import { useBarInset } from '@/features/navigation/barInset';
import { useResponsive } from '@/lib/useResponsive';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale, colors, spacing, typography } from '@/theme';
import { scrollMemory } from './scrollMemory';
import { useFloatTop, useTopFadeHeight } from '@/features/topBar/topFade';
import { COLLAPSE, clamp01, useSlimTop, useWebSettle, webNode } from '@/features/topBar/TopBar';

const IOS = Platform.OS === 'ios';
const WEB = Platform.OS === 'web';
/** The gap under the section row, above a section's first part (it scrolls away with the content). */
export const PANE_TOP = 10;
// Roughly how far a page coasts after letting go, per point-per-millisecond of speed (as Screen).
const COAST = 499;
/** A move made by code that never quite arrives (clamped at an end) stops being quiet after this long. */
const QUIET_MS = 900;
/** Vertical-only touches in a browser, beneath the scroller, so a sideways swipe stays the pager's (see Screen). */
const verticalOnlyTouch = WEB ? ({ touchAction: 'pan-y' } as unknown as ViewStyle) : null;
/** REFRESH_LOOK 'new' in a browser: today's pull, a plain spinner in place of the ring (see topAlertLook). */
const WEB_PLAIN_PULL = REFRESH_NEW && WEB;

/**
 * One refresh at a time for every section of a page: pulling the second
 * section while the first one's fetch runs waits on that same fetch.
 */
let inflight: Promise<unknown> | null = null;

export interface PaneScrollerProps {
  /** Where this section was left is kept under this name (scrollMemory), e.g. 'discuss:players'. */
  memoryKey: string;
  /** Whether this section is the one on show in its pager. */
  active: boolean;
  /** Pull down past the top to run this; a small "Updated" note confirms it. `false` back means it failed. */
  onRefresh?: () => Promise<boolean | void> | boolean | void;
  /** Hands the caller the scroller. */
  scrollRef?: React.MutableRefObject<ScrollView | null>;
  /** Kept up to date with how far down this section is. */
  offsetY?: SharedValue<number>;
  /** True while this section sits in its pull strip (a pull held open): the pager holds still then. */
  inStrip?: SharedValue<boolean>;
  /** On a computer: the width the section's content keeps to, centred in a scroller as wide as the window. */
  column?: number;
  /** Told the section's own height on the screen each time it is laid out (the iPhone's Community map runs down to its foot). */
  onViewHeight?: (height: number) => void;
  /**
   * A long list under the section's own content (the iPhone app's Community map, HOME_LOOK 'map-feed': the friends'
   * activity under the map): the section becomes a list that draws only the rows near the screen, the content
   * (children) its head, drawn once and kept (never built again as rows come and go). Given or not for the section's
   * whole life: switching between the two forms would build the content again.
   */
  list?: PaneList;
  /**
   * The room above the section's first part (it scrolls away with the content), when a page asks for other than
   * PANE_TOP (the iPhone's Community, headingTweaks TOP_TIGHT: 0, its room all under the title instead, so scrolled
   * content is cut that far under the title as on every other page).
   */
  top?: number;
  children: ReactNode;
}

/** The rows of a PaneScroller's list (see `list`), under its content, edge to edge. */
export interface PaneList<T = any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  data: readonly T[];
  renderItem: ListRenderItem<T>;
  keyExtractor: (item: T, index: number) => string;
  /** The end is within a screen and a half: the next page. */
  onEndReached?: () => void;
  /** Which rows are on screen (one handler and one setting for the list's whole life, as FlatList asks). */
  onViewableItemsChanged?: (info: { viewableItems: ViewToken<T>[]; changed: ViewToken<T>[] }) => void;
  viewabilityConfig?: ViewabilityConfig;
  /**
   * Several settings each with its handler, in place of the one above (FlatList takes one form or the other): the
   * gallery's "seen" rows and, on an iPhone, the clip card that plays by itself. Given or not for the list's whole life.
   */
  viewabilityPairs?: ViewabilityConfigCallbackPairs;
  /**
   * Told when a finger takes the list (true) and when it comes to rest (false: the finger up with no coast, or the coast
   * over): the clip card that plays by itself starts only at rest, never mid-scroll (its player's first moments hold the
   * phone). Given or not for the list's whole life. With `motionReports`, while it moves it is told again every
   * MOTION_EVERY_MS with how (PaneMotion: speed, way, finger or coast), and a lift that will coast says so at once, never
   * rest in between; without, only the finger and the coast's start and end, as before Dec 1.
   */
  onMoving?: (moving: boolean, motion?: PaneMotion) => void;
  /** `onMoving` is told how the list moves as it moves (may change; only those who use it pay for it: admins' autoplay). */
  motionReports?: boolean;
}

/**
 * How the list is moving, with `onMoving`'s true: told as a finger takes it or a coast starts, and again every
 * MOTION_EVERY_MS while it moves (and at once when it crosses the fast line), so the page can tell a fling from a slow
 * drag, and a finger held still (no report for a while) from a scroll.
 */
export interface PaneMotion {
  /** Points a second, smoothed over the last few frames. */
  speed: number;
  /** Moving towards the end of the list (down the page): its way since it last turned by more than MOTION_TURN points. */
  down: boolean;
  /** A finger is on the list (false: a coast). */
  finger: boolean;
  /** Flying: faster than MOTION_FAST, until it is back under MOTION_SLOW. */
  fast: boolean;
}
/** How often a moving list says how it moves (`onMoving`), at most. */
const MOTION_EVERY_MS = 90;
/** Faster than this (points a second) is a fling; it counts as slow again under MOTION_SLOW. */
const MOTION_FAST = 900;
const MOTION_SLOW = 700;
/** A way taken only once the list has gone back this far from its furthest point (a finger's recoil of a point or two is not a turn). */
const MOTION_TURN = 12;

/**
 * One section's own vertical page, for a tab whose sections slide side by
 * side under a row that stays put (Community: Find Players | Discussions).
 * Each section scrolls on its own and keeps its own place, so a swipe or a
 * tab tap between them moves nothing but the panes sideways: nothing to hold,
 * clamp or move on landing (Oct 22, owner: "It should be a smooth swipe.
 * Nothing framing in or out").
 *
 * The scroller is Screen's own, section by section: the pull-to-refresh strip
 * and disc, the "Updated" note, the browser's pull, the keyboard's room and
 * the reveal of a focused box, and the bottom bar's tuck. What differs:
 *  - only the section on show, in the tab on show, tucks the bar, and never
 *    mid section swipe;
 *  - every move made by code (putting it back where it was left, a scroll to
 *    the top, the tutorial's nudge, the end of a pull's way back) is quiet:
 *    it never tucks the bar, until the page has actually got there;
 *  - a section not on show only obeys a jump to its top (the tab being left,
 *    or the bar bringing you to the map), never a glide meant for the other.
 */
export function PaneScroller({ memoryKey, active, onRefresh, scrollRef, offsetY, inStrip, column, onViewHeight, list: rows, top, children }: PaneScrollerProps) {
  const styles = useThemedStyles(styleDefinitions);
  const barInset = useBarInset();
  const insets = useSafeAreaInsets();
  const { isPhone } = useResponsive();
  const tabActive = useTabActive();
  // While a sideways swipe is under way, this scroller stands down.
  const swiping = useSyncExternalStore(subscribePageDragging, isPageDragging, () => false);
  const scroller = useRef<ScrollView | null>(null);
  // Captured once, so the starting place is set before the first paint rather than scrolled to after.
  const initial = useRef(scrollMemory.get(memoryKey) ?? 0);
  const here = useRef(initial.current);
  // The strip only exists on the phone, and only while the page can refresh (and never with the phone's own pull, REFRESH_LOOK).
  const strip = !WEB && onRefresh && !NATIVE_PULL ? PULL_GAP : 0;
  const restored = useRef(initial.current === 0);
  const [viewH, setViewH] = useState(0);
  // With the keys up an iPhone lets a page scroll past its end, so the stop at the top stands down meanwhile (as Screen).
  const [keysUp, setKeysUp] = useState(false);
  useEffect(() => {
    if (!IOS || strip <= 0) return undefined;
    setKeysUp(Keyboard.isVisible());
    const up = Keyboard.addListener('keyboardWillShow', () => setKeysUp(true));
    const down = Keyboard.addListener('keyboardWillHide', () => setKeysUp(false));
    return () => { up.remove(); down.remove(); setKeysUp(false); };
  }, [strip]);
  const wideNative = !isPhone && !WEB;
  const room = !isPhone ? (wideNative ? insets.bottom : 0) : barInset;
  // Android only: the keyboard's room, past what the page already keeps.
  const keyboardRoom = useKeyboardRoom(room);
  const updated = useRef(new Animated.Value(0)).current;
  const refreshNowRef = useRef<() => Promise<void>>(async () => undefined);
  const busy = useRef(false);
  const gap = useSharedValue(0);
  const disc = usePullDisc();
  const canRefresh = useRef(false);
  canRefresh.current = Boolean(onRefresh);
  // The slim top (topBarLook 'slim', Screen's): the section runs up under it, starting where today's top ended. The
  // section on show moves it (`p`); the others are kept in step with it while they are near their own tops, so a swipe
  // between them never changes the top.
  const slimTop = useSlimTop();
  const slimH = slimTop?.height ?? 0;
  const noP = useSharedValue(0);
  const noY = useSharedValue(0);
  const sP = slimTop?.p ?? noP;
  const sY = slimTop?.y ?? noY;
  const slimOn = !!slimTop;
  // The faded top (topFade, Screen's): the section runs up under it too, starting where today's top ended; it never moves.
  const fadeH = useTopFadeHeight();
  const roomTop = slimOn ? slimH : fadeH;
  // The floating top (topFade '7', Screen's): the section on show tells it how far down it is, so the title goes up with
  // it (a page that works this out itself, Discover, gives Screen its own and there is none here).
  const floatTop = useFloatTop();
  const floatOn = !!floatTop;
  const noFloat = useSharedValue(0);
  const fY = floatTop?.y ?? noFloat;
  // Where this section was at its last report while on show (-1: not on show since, or not yet reported).
  const pPrev = useSharedValue(-1);
  const isActive = useSharedValue(active);
  useState(() => {
    // The section on show as the page is built sets the top where it was left.
    if (slimTop && active) { slimTop.p.value = clamp01(initial.current / COLLAPSE); slimTop.y.value = initial.current; }
    if (floatTop && active) floatTop.y.value = initial.current;
    return 0;
  });

  // Whether this section's scrolls count for the bar's tuck: on show, in the tab on show.
  const live = useSharedValue(active && tabActive);
  useEffect(() => { live.value = active && tabActive; }, [active, tabActive, live]);
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    isActive.value = active;
    pPrev.value = -1;
    if (active && slimTop) slimTop.y.value = Math.max(0, scrollY.value - strip);
    if (active && floatTop) floatTop.y.value = Math.max(0, scrollY.value - strip);
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  const lastY = useSharedValue(-1);
  const scrollY = useSharedValue(initial.current + strip);
  const list = useAnimatedRef<Reanimated.ScrollView>();
  const dragging = useSharedValue(false);
  const armed = useSharedValue(false);
  const holding = useSharedValue(false);
  const settling = useSharedValue(false);
  const glide = useSharedValue(0);
  const gliding = useSharedValue(false);
  // A move made by code is under way to here (-1: none), since this moment.
  const quietTo = useSharedValue(-1);
  const quietSince = useSharedValue(0);
  // Where the page was when a section swipe took the finger (-1: no swipe): it is held there.
  const panY = useSharedValue(-1);
  useAnimatedReaction(() => sectionPan.value, (on, was) => {
    if (on && !was) panY.value = scrollY.value;
    else if (!on) panY.value = -1;
  });
  /** Marks the next move as made by code. Not when the page is already there (no scroll would report it). */
  const hush = useCallback((y: number) => {
    if (Math.abs(scrollY.value - y) < 1) return;
    quietTo.value = y;
    quietSince.value = Date.now();
  }, [scrollY, quietTo, quietSince]);

  // A section not on show, near its own top, is kept where the top's change says (quietly, out of sight), so it
  // slides in under the top exactly as the top is: its first row under the pill, or under the open top.
  const alignNow = useCallback(() => {
    if (!slimTop || activeRef.current) return;
    const net = scrollY.value - strip;
    if (net > COLLAPSE + 0.5) return;
    const want = strip + slimTop.p.value * COLLAPSE;
    if (Math.abs(scrollY.value - want) < 0.5) return;
    hush(want);
    scroller.current?.scrollTo({ y: want, animated: false });
  }, [slimTop, strip, scrollY, hush]);
  useAnimatedReaction(() => sP.value, (v, was) => {
    if (!slimOn || v === was || isActive.value || dragging.value) return;
    if (WEB) { runOnJS(alignNow)(); return; }
    const net = scrollY.value - strip;
    if (net > COLLAPSE + 0.5) return;
    const want = strip + v * COLLAPSE;
    if (Math.abs(scrollY.value - want) < 0.5) return;
    quietTo.value = want;
    quietSince.value = Date.now();
    scrollTo(list, 0, want, false);
  }, [slimOn, strip, alignNow]);
  // A browser's section let go part way through the change glides on to the nearer end (a phone snaps).
  const webEl = useRef<HTMLElement | null>(null);
  useWebSettle(() => webEl.current, slimOn, strip);

  // (Handed the page's own element, webEl: the list form's `scroller` is only a small { scrollTo } handle, with no
  // element to listen on, so its pull was never wired: Feed's Posts and Activities, Community's friends' activity.)
  const webPull = useCallback((node: ScrollView | HTMLElement | null) => {
    if (!WEB || !node) return;
    const el = ((node as unknown as { getScrollableNode?: () => unknown }).getScrollableNode?.() ?? node) as unknown as HTMLElement;
    if (!el || typeof el.addEventListener !== 'function' || (el as unknown as { __pullWired?: boolean }).__pullWired) return;
    (el as unknown as { __pullWired?: boolean }).__pullWired = true;
    let finger = 0;
    let isArmed = false;
    let idle: ReturnType<typeof setTimeout> | null = null;
    let touchStart: number | null = null;
    const space = () => el.clientHeight || 800;
    const follow = (amount: number) => {
      finger = Math.max(0, amount);
      gap.value = rubberBand(finger, space());
      if (!isArmed && gap.value >= WEB_PULL_LINE) { isArmed = true; disc.arm(); haptics.tap(); }
      else if (isArmed && gap.value < WEB_PULL_LINE - PULL_DISARM) { isArmed = false; disc.disarm(); }
    };
    const pickUp = () => { cancelAnimation(gap); finger = fingerFor(gap.value, space()); if (!busy.current) disc.rest(); };
    const letGo = () => {
      if (idle) { clearTimeout(idle); idle = null; }
      if (isArmed) {
        isArmed = false;
        disc.start();
        gap.value = withSpring(PULL_GAP, PULL_RETURN);
        void refreshNowRef.current();
      } else if (gap.value > 0) gap.value = withSpring(0, PULL_RETURN);
      finger = 0;
    };
    el.addEventListener('wheel', (e: WheelEvent) => {
      if (!canRefresh.current || busy.current || el.scrollTop > 0 || (e.deltaY >= 0 && finger <= 0)) return;
      if (finger <= 0 && gap.value > 0) pickUp();
      follow(finger - e.deltaY);
      if (idle) clearTimeout(idle);
      idle = setTimeout(letGo, 220);
    }, { passive: true });
    el.addEventListener('touchstart', (e: TouchEvent) => {
      touchStart = canRefresh.current && el.scrollTop <= 0 && !busy.current ? e.touches[0].clientY : null;
      if (touchStart !== null) { pickUp(); touchStart -= finger; }
    }, { passive: true });
    el.addEventListener('touchmove', (e: TouchEvent) => { if (touchStart !== null) follow(e.touches[0].clientY - touchStart); }, { passive: true });
    const touchEnd = () => { if (touchStart === null) return; touchStart = null; letGo(); };
    el.addEventListener('touchend', touchEnd);
    el.addEventListener('touchcancel', touchEnd);
  }, [gap, disc]);
  const hasRefresh = Boolean(onRefresh);
  useEffect(() => { if (hasRefresh) webPull(webEl.current ?? scroller.current); }, [hasRefresh, webPull]);

  const tick = useCallback(() => haptics.tap(), []);
  const beginPull = useCallback(() => { void refreshNowRef.current(); }, []);
  const settleTo = useCallback((y: number) => {
    'worklet';
    if (settling.value) return;
    settling.value = true;
    requestAnimationFrame(() => { scrollTo(list, 0, y, true); });
  }, [list, settling]);
  useAnimatedReaction(() => glide.value, (v, prev) => { if (gliding.value && v !== prev) scrollTo(list, 0, v, false); }, []);
  const remember = useCallback((y: number) => {
    const at = Math.max(0, y - strip);
    here.current = at;
    scrollMemory.set(memoryKey, at);
  }, [memoryKey, strip]);
  const rowStyle = useAnimatedStyle(() => ({ opacity: pullRowOpacity(gap.value), transform: [{ translateY: pullRowLift(gap.value) }] }));
  const webDiscStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, (gap.value - 8) / 24)), transform: [{ translateY: -40 + 46 * Math.min(1, gap.value / PULL_GAP) }] }));
  // ...and the section steps down by the gap as it opens, so the disc turns in its own room above it (as on the
  // iPhone), never over its first words (Community's search box). `top`, not a transform: no layer or stacking
  // change for a section that is not being pulled (Screen does the same for a page that scrolls as a whole).
  const webPageStyle = useAnimatedStyle(() => ({ top: gap.value }));
  // (The list form is stepped down by a box around it: in a browser a list never hears an animated style of its own.)
  const steps = onRefresh && WEB ? webPageStyle : null;
  // REFRESH_LOOK 'new' in a browser: the plain spinner is there (and turning) only while the pull is open.
  const [webPullOpen, setWebPullOpen] = useState(false);
  useAnimatedReaction(() => WEB_PLAIN_PULL && gap.value > 0.5, (open, was) => { if (open !== was) runOnJS(setWebPullOpen)(open); }, []);
  const finish = useCallback(() => {
    'worklet';
    holding.value = false;
    if (dragging.value) { disc.rest(); return; }
    const y = scrollY.value;
    if (y < strip - 1) {
      gliding.value = true;
      glide.value = y;
      glide.value = withSpring(strip, PULL_RETURN, (done) => {
        gliding.value = false;
        if (done) {
          // The spring's last step, made here, is the page's own move: quiet.
          if (Math.abs(scrollY.value - strip) >= 1) { quietTo.value = strip; quietSince.value = Date.now(); }
          scrollTo(list, 0, strip, false);
          disc.rest();
          runOnJS(remember)(strip);
        }
      });
    } else disc.rest();
  }, [strip, scrollY, holding, dragging, gliding, glide, list, disc, remember, quietTo, quietSince]);
  const finishRef = useRef(finish);
  finishRef.current = finish;

  // A text box asks for this when it gains focus: just enough scroll to clear the keyboard, kept while it is
  // typed in (useKeyboardFollow, as Screen). Where the page is is measured; `here` only if it cannot be.
  const { reveal, contentChanged: keyboardContentChanged, letGo: keyboardLetGo } = useKeyboardFollow(scroller, () => strip + here.current);

  // The list's finger and coast, for `rows.onMoving` (read through a ref: the handler is made once).
  const movingFn = useRef(rows?.onMoving);
  movingFn.current = rows?.onMoving;
  const tellsMoving = !!rows?.onMoving;
  // Only a list whose page asks for them (the admins' autoplay) is told how it moves as it moves.
  const reports = useSharedValue(!!rows?.motionReports);
  const reportsWanted = !!rows?.motionReports;
  useEffect(() => { reports.value = reportsWanted; }, [reports, reportsWanted]);
  const tellMoving = useCallback((moving: boolean, motion?: PaneMotion) => { movingFn.current?.(moving, motion); }, []);
  // Its speed and way (PaneMotion), measured on the phone's own thread as it scrolls.
  const coasting = useSharedValue(false);
  const mY = useSharedValue(-1);
  const mT = useSharedValue(0);
  const mSpeed = useSharedValue(0);
  const mDown = useSharedValue(true);
  // The furthest point the list has gone the way it goes (its way turns only MOTION_TURN back from it).
  const mExt = useSharedValue(0);
  const mFast = useSharedValue(false);
  const mTold = useSharedValue(0);
  const onScrollAnimated = useAnimatedScrollHandler({
    onScroll: (event) => {
      const y = event.contentOffset.y;
      // (Where it was before this report, for the slim top's first move since it came on show.)
      const before = scrollY.value;
      scrollY.value = y;
      if (tellsMoving && reports.value && (dragging.value || coasting.value)) {
        const t = Date.now();
        const dt = t - mT.value;
        if (mT.value > 0 && mY.value >= -0.5 && dt > 0) {
          const v = (Math.abs(y - mY.value) * 1000) / Math.max(dt, 4);
          mSpeed.value = mSpeed.value * 0.5 + v * 0.5;
        }
        if (mDown.value) { if (y > mExt.value) mExt.value = y; else if (mExt.value - y > MOTION_TURN) { mDown.value = false; mExt.value = y; } }
        else if (y < mExt.value) mExt.value = y;
        else if (y - mExt.value > MOTION_TURN) { mDown.value = true; mExt.value = y; }
        mY.value = y;
        mT.value = t;
        const fast = mFast.value ? mSpeed.value > MOTION_SLOW : mSpeed.value > MOTION_FAST;
        if (fast !== mFast.value || t - mTold.value >= MOTION_EVERY_MS) {
          mFast.value = fast;
          mTold.value = t;
          runOnJS(tellMoving)(true, { speed: mSpeed.value, down: mDown.value, finger: dragging.value, fast });
        }
      }
      if (offsetY) offsetY.value = y;
      if (floatOn && isActive.value) fY.value = y - strip;
      // (The phone's own pull, REFRESH_LOOK 'new': pulled down past the top.)
      if (inStrip) { const inside = NATIVE_PULL ? y < -1 : strip > 0 && y < strip - 1; if (inStrip.value !== inside) inStrip.value = inside; }
      // A browser reports no lift of the finger: where the page is is kept as it scrolls.
      if (WEB) runOnJS(remember)(y);
      // A section swipe has the finger: the few points of up-and-down it carries before this
      // scroller stands down are put straight back, in the same frame, and never count.
      if (panY.value >= 0) {
        if (Math.abs(y - panY.value) > 0.5) scrollTo(list, 0, panY.value, false);
        lastY.value = panY.value;
        return;
      }
      // The slim top follows the section on show: on the way down it goes slim as the page moves (never past where the
      // page is), on the way up it opens again only once the page is back near its top.
      if (slimOn && isActive.value) {
        const net = y - strip;
        sY.value = net;
        const was = pPrev.value > -0.5 ? pPrev.value : before - strip;
        const reach = clamp01(net / COLLAPSE);
        if (net > was) sP.value = Math.min(reach, sP.value + (net - was) / COLLAPSE);
        else sP.value = Math.min(sP.value, reach);
        pPrev.value = net;
      }
      if (strip > 0) {
        gap.value = strip - y;
        if (dragging.value && !holding.value) {
          if (!armed.value && gap.value >= PULL_LINE) { armed.value = true; disc.arm(); runOnJS(tick)(); }
          else if (armed.value && gap.value < PULL_LINE - PULL_DISARM) { armed.value = false; disc.disarm(); }
        }
        if (!dragging.value && !holding.value && !gliding.value && y < strip - 2 && lastY.value >= 0 && y < lastY.value && quietTo.value < 0) settleTo(strip);
        if (y >= strip - 0.5) settling.value = false;
      }
      // The first report is just where the page already sat.
      if (lastY.value < 0) { lastY.value = y; return; }
      // A move made by code: never a scroll for the bar, until it has arrived.
      if (quietTo.value >= 0) {
        lastY.value = y;
        if (Math.abs(y - quietTo.value) < 1 || Date.now() - quietSince.value > QUIET_MS) { quietTo.value = -1; runOnJS(remember)(y); }
        return;
      }
      const dy = y - lastY.value;
      lastY.value = y;
      // Only the section on show, by a finger of its own, moves the bar.
      if (!live.value || sectionPan.value) return;
      if (Math.abs(dy) > 0.3 && y >= strip) barCompact.value = Math.max(0, Math.min(1, barCompact.value + dy / 150));
    },
    onBeginDrag: () => {
      dragging.value = true;
      coasting.value = false;
      if (tellsMoving && !reports.value) runOnJS(tellMoving)(true);
      else if (tellsMoving) {
        mY.value = scrollY.value;
        mExt.value = scrollY.value;
        mT.value = Date.now();
        mSpeed.value = 0;
        mFast.value = false;
        mTold.value = mT.value;
        runOnJS(tellMoving)(true, { speed: 0, down: mDown.value, finger: true, fast: false });
      }
      settling.value = false;
      // A finger on the page: whatever code was moving it, this is now a real scroll.
      quietTo.value = -1;
      // Nor is a box being typed in kept clear of the keys any more.
      runOnJS(keyboardLetGo)();
      if (gliding.value) { cancelAnimation(glide); gliding.value = false; }
      if (!holding.value) { armed.value = false; disc.rest(); }
    },
    onEndDrag: (event) => {
      dragging.value = false;
      const y = event.contentOffset.y;
      // At rest unless it coasts on (a coast's start says moving again at once, and its end says rest). On an iPhone the
      // lift already says whether it coasts (where it will come to rest) and how fast: said now, so the moment between
      // the lift and the coast's start never reads as rest.
      if (tellsMoving && !reports.value) runOnJS(tellMoving)(false);
      else if (tellsMoving) {
        const to = event.targetContentOffset?.y;
        if (IOS && to !== undefined && Math.abs(to - y) > 0.5) {
          coasting.value = true;
          const v = Math.abs(event.velocity?.y ?? 0) * 1000;
          if (v > 0) mSpeed.value = v;
          mFast.value = mSpeed.value > MOTION_FAST;
          mTold.value = Date.now();
          mDown.value = to > y;
          mExt.value = y;
          runOnJS(tellMoving)(true, { speed: mSpeed.value, down: to > y, finger: false, fast: mFast.value });
        } else runOnJS(tellMoving)(false);
      }
      runOnJS(remember)(y);
      if (strip <= 0) return;
      const goal = event.targetContentOffset?.y ?? y + (IOS ? event.velocity?.y ?? 0 : 0) * COAST;
      if (armed.value && !holding.value) {
        armed.value = false;
        holding.value = true;
        disc.start();
        runOnJS(beginPull)();
        if (goal > PULL_LAND_SLACK) settleTo(0);
      } else if (y < strip && goal < strip - 0.5) {
        if (!holding.value) settleTo(strip);
        else if (goal > PULL_LAND_SLACK) settleTo(0);
      }
    },
    onMomentumBegin: () => {
      if (!tellsMoving) return;
      if (!reports.value) { runOnJS(tellMoving)(true); return; }
      coasting.value = true;
      mTold.value = Date.now();
      runOnJS(tellMoving)(true, { speed: mSpeed.value, down: mDown.value, finger: false, fast: mFast.value });
    },
    onMomentumEnd: (event) => { settling.value = false; coasting.value = false; if (tellsMoving) runOnJS(tellMoving)(false); if (!gliding.value) runOnJS(remember)(event.contentOffset.y); },
  });

  const refreshNow = useCallback(async () => {
    if (busy.current) return;
    if (!onRefresh) {
      if (!WEB) runOnUI(finishRef.current)();
      else gap.value = withSpring(0, PULL_RETURN, (done) => { if (done) disc.rest(); });
      return;
    }
    busy.current = true;
    const began = Date.now();
    // The other section's pull already fetching: this one waits on that same fetch.
    const run = (inflight ??= pullFetch(onRefresh).finally(() => { inflight = null; }));
    const ok = (await run) !== false;
    // REFRESH_LOOK 'new': it turns exactly as long as the fetch, and no "Updated" note follows.
    const left = REFRESH_NEW ? 0 : PULL_MIN_SPIN - (Date.now() - began);
    if (left > 0) await new Promise<void>((resolve) => setTimeout(resolve, left));
    busy.current = false;
    if (!WEB) runOnUI(finishRef.current)();
    else gap.value = withSpring(0, PULL_RETURN, (done) => { if (done) disc.rest(); });
    if (!ok || REFRESH_NEW) return;
    updated.setValue(0);
    Animated.sequence([
      Animated.delay(180),
      Animated.spring(updated, { toValue: 1, useNativeDriver: true, damping: 36, stiffness: 320, overshootClamping: true }),
      Animated.delay(900),
      Animated.timing(updated, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [onRefresh, updated, gap, disc]);
  refreshNowRef.current = refreshNow;

  // The phone's own pull (REFRESH_LOOK 'new'): its spinner turns for exactly as long as the fetch (the other section's
  // fetch already running: that same one), and a fetch that hangs past a few seconds lets it go (pullFetch).
  const [nativeSpinning, setNativeSpinning] = useState(false);
  const refreshWork = useRef(onRefresh);
  refreshWork.current = onRefresh;
  const nativeRefresh = useCallback(async () => {
    const work = refreshWork.current;
    if (!work || busy.current) return;
    busy.current = true;
    setNativeSpinning(true);
    try { await (inflight ??= pullFetch(work).finally(() => { inflight = null; })); } finally { busy.current = false; setNativeSpinning(false); }
  }, []);
  const nativeControl = NATIVE_PULL && onRefresh
    ? <RefreshControl refreshing={nativeSpinning} onRefresh={() => { void nativeRefresh(); }} tintColor={colors.textFaint} colors={[colors.brand]} progressBackgroundColor={colors.surface} progressViewOffset={roomTop > 0 ? roomTop : undefined} />
    : undefined;

  // "Top" is just under the strip. The section on show does as Screen does; the other only jumps,
  // and only when asked to jump (its tab being left, the bar bringing you to the map), so a glide
  // meant for the section on show never loses the other one its place.
  useEffect(() => subscribeScrollToTop((tab, instant, below = 0) => {
    if (TAB_FOR_KEY[memoryKey] !== tab && memoryKey !== tab) return;
    if (!activeRef.current && !instant) return;
    const to = activeRef.current ? below : 0;
    hush(strip + to);
    if (!instant) glideBar(false);
    scroller.current?.scrollTo({ y: strip + to, animated: !instant });
    if (!instant) return;
    here.current = to;
    scrollMemory.set(memoryKey, to);
  }), [memoryKey, strip, hush]);

  // The scroller's own setup, the same for the plain scroller and the list form (`list`).
  const scrollProps = {
    style: [styles.flex, rows ? null : steps],
    // The auto-tester finds each section's scroller by this (scripts/smoke.mjs, community-swipe-still).
    testID: `pane-${memoryKey}`,
    // (The slim top: room enough under it for its whole change, even in a short section.)
    contentContainerStyle: [styles.content, verticalOnlyTouch, slimOn && viewH > 0 ? { minHeight: viewH + strip + COLLAPSE } : strip > 0 && viewH > 0 ? { minHeight: viewH + strip } : null],
    // (Under the slim top the section runs up to the top of the phone: its height as a page is what is under the top.)
    onLayout: (e: { nativeEvent: { layout: { height: number } } }) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== viewH) setViewH(h); if (h > 0) onViewHeight?.(h - roomTop); },
    scrollEnabled: !swiping,
    // A tap on an iPhone's clock takes the section on show to its top; only one scroller may say yes.
    scrollsToTop: active && tabActive,
    directionalLockEnabled: true,
    keyboardShouldPersistTaps: 'handled' as const,
    automaticallyAdjustKeyboardInsets: IOS,
    keyboardDismissMode: Platform.OS === 'android' ? ('on-drag' as const) : ('interactive' as const),
    showsVerticalScrollIndicator: false,
    scrollEventThrottle: 16,
    // (The slim top: a section let go part way through its change goes on to the nearer end.)
    snapToOffsets: slimOn && !keysUp ? [strip, strip + COLLAPSE] : strip > 0 && !keysUp ? [strip] : undefined,
    snapToStart: false,
    snapToEnd: false,
    contentOffset: { x: 0, y: strip + initial.current },
    onScroll: onScrollAnimated,
    refreshControl: nativeControl,
    onContentSizeChange: (_width: number, height: number) => {
      // A box being typed in that grew, or was pushed down: kept clear of the keyboard.
      keyboardContentChanged();
      // Too short to rest below the strip until now: settles below it, quietly.
      if (strip > 0 && !busy.current && !holding.value && !dragging.value && !gliding.value && scrollY.value < strip - 1 && viewH > 0 && height >= viewH + strip - 1) {
        hush(strip);
        scroller.current?.scrollTo({ y: strip, animated: false });
      }
      if (restored.current) { alignNow(); return; }
      // Put back where it was left once the content is tall enough to hold that place.
      if (height > initial.current) {
        restored.current = true;
        hush(strip + initial.current);
        scroller.current?.scrollTo({ y: strip + initial.current, animated: false });
      }
    },
  };
  const stepped = (children: React.ReactElement) => (WEB ? <Reanimated.View style={[styles.flex, steps]}>{children}</Reanimated.View> : children);
  const bodyColumn = column ? { width: '100%' as const, maxWidth: column, alignSelf: 'center' as const } : null;

  return (
    <KeyboardScrollContext.Provider value={reveal}>
      <View style={styles.flex}>
        {rows ? (
          // The list form (`list`): the same scroller, strip and handlers; the content is its head (drawn once and kept,
          // never virtualized), the rows under it drawn only near the screen. Asked to scroll by `scrollTo` as the plain
          // scroller is (an offset, here). Whether the section is on show reaches the rows too (loopShown).
          <PaneShownContext.Provider value={active}>
            {stepped(<Reanimated.FlatList
              ref={(node: unknown) => {
                list(node as never);
                // The list itself (an older animated wrapper hands its inner one through getNode).
                const outer = node as (FlatList & { getNode?: () => FlatList }) | null;
                const flat = outer && typeof outer.scrollToOffset !== 'function' ? outer.getNode?.() ?? null : outer;
                const handle = flat ? ({ scrollTo: ({ y = 0, animated = true }: { y?: number; animated?: boolean } = {}) => flat.scrollToOffset({ offset: y, animated }) } as unknown as ScrollView) : null;
                webEl.current = webNode(flat);
                // A list built again (a new element) is wired again; one already wired is left as it is (__pullWired).
                if (onRefresh) webPull(webEl.current);
                scroller.current = handle;
                if (scrollRef) scrollRef.current = handle;
              }}
              {...scrollProps}
              data={rows.data}
              renderItem={rows.renderItem}
              keyExtractor={rows.keyExtractor}
              ListHeaderComponent={
                <>
                  {strip > 0 ? <View pointerEvents="none" style={{ height: strip }} /> : null}
                  {roomTop > 0 ? <View pointerEvents="none" style={{ height: roomTop }} /> : null}
                  <View style={[styles.body, bodyColumn, top !== undefined ? { paddingTop: top } : null]}>{children}</View>
                </>
              }
              ListFooterComponent={
                <>
                  <View style={{ height: room + spacing.xxxl }} />
                  {KEYBOARD_ROOM ? <Reanimated.View pointerEvents="none" style={keyboardRoom} /> : null}
                </>
              }
              onEndReached={rows.onEndReached}
              onEndReachedThreshold={1.5}
              {...(rows.viewabilityPairs
                ? { viewabilityConfigCallbackPairs: rows.viewabilityPairs }
                : { onViewableItemsChanged: rows.onViewableItemsChanged, viewabilityConfig: rows.viewabilityConfig })}
              initialNumToRender={4}
              maxToRenderPerBatch={4}
              windowSize={7}
            />)}
          </PaneShownContext.Provider>
        ) : (
        <Reanimated.ScrollView
          ref={(node: unknown) => { list(node as never); scroller.current = node as unknown as ScrollView | null; webEl.current = webNode(node); if (scrollRef) scrollRef.current = node as unknown as ScrollView | null; }}
          {...scrollProps}
        >
          {strip > 0 ? <View pointerEvents="none" style={{ height: strip }} /> : null}
          {roomTop > 0 ? <View pointerEvents="none" style={{ height: roomTop }} /> : null}
          <View style={[styles.body, bodyColumn, { paddingBottom: room + spacing.xxxl }, top !== undefined ? { paddingTop: top } : null]}>
            {/* Whether this section is the one on show, for looping animations to rest out of sight (loopShown). */}
            <PaneShownContext.Provider value={active}>{children}</PaneShownContext.Provider>
          </View>
          {KEYBOARD_ROOM ? <Reanimated.View pointerEvents="none" style={keyboardRoom} /> : null}
        </Reanimated.ScrollView>
        )}
        {strip > 0 ? (
          <Reanimated.View pointerEvents="none" style={[styles.pullRow, roomTop > 0 ? { top: roomTop } : null, rowStyle]}>
            <PullDisc gap={gap} disc={disc} line={PULL_LINE} />
          </Reanimated.View>
        ) : null}
        {onRefresh && WEB ? (
          <Reanimated.View pointerEvents="none" style={[styles.webRefresh, roomTop > 0 ? { top: roomTop + 10 } : null, webDiscStyle]}>
            {/* REFRESH_LOOK 'new': a plain small spinner in the ring's place (a browser has no pull of its own). */}
            {WEB_PLAIN_PULL ? (webPullOpen ? <ActivityIndicator size="small" color={colors.textFaint} /> : null) : <PullDisc gap={gap} disc={disc} line={WEB_PULL_LINE} />}
          </Reanimated.View>
        ) : null}
        {onRefresh && !REFRESH_NEW ? (
          <Animated.View pointerEvents="none" style={[styles.updated, roomTop > 0 ? { top: 8 + roomTop } : null, { opacity: updated, transform: [{ translateY: updated.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }, { scale: updated.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }]}>
            <Ionicons name="checkmark-circle" size={14} color={colors.brand} />
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.updatedText}>Updated</Text>
          </Animated.View>
        ) : null}
      </View>
    </KeyboardScrollContext.Provider>
  );
}

const styleDefinitions = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1 },
  // The page's side margins, and the gap under the section row, which scrolls away with the content.
  // 10 under the section row (Oct 24, owner: less space above the search so the map can be bigger).
  body: { paddingHorizontal: spacing.lg, paddingTop: PANE_TOP },
  pullRow: { position: 'absolute', top: 0, left: 0, right: 0, height: PULL_DISC, alignItems: 'center', justifyContent: 'center' },
  webRefresh: { position: 'absolute', alignSelf: 'center', top: 10, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  updated: { position: 'absolute', alignSelf: 'center', top: 8, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  updatedText: { ...typography.smallStrong, color: colors.text },
});
