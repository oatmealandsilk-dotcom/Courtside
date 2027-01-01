import React, { startTransition, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { requestScrollToTop } from '@/features/navigation/scrollToTop';
import { View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, runOnJS, runOnUI, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { router } from 'expo-router';

import { TabFocus } from '@/features/navigation/tabFocus';
import { DISCOVER } from '@/features/community/communityMapLook';
import { askDiscoverPosts, askDiscussions } from '@/features/navigation/discussionsTab';
import { catchUpNow } from '@/theme/catchUp';
import { activationDistance, claimedDepth, onStrip, tabRowPan, waitsForDeeper } from '@/features/navigation/gestureClaim';
import { PageSwipes } from '@/features/navigation/pageSwipes';
import { setPendingTab } from '@/features/navigation/pendingTab';
import { askedSection, requestSection } from '@/features/navigation/swipeOrder';
import { isPageSwipeLocked, setPageDragging, subscribePageSwipeLock } from '@/features/navigation/swipeLock';
import { useResponsive } from '@/lib/useResponsive';
import { SwipeArea } from '@/features/navigation/swipePress';
import { followRow } from '@/features/navigation/barShrink';
import { setRowOnFeed } from '@/features/navigation/barOverMedia';
import { lensFollow, lensRide, lensSettle } from '@/features/navigation/barLens';
import { TAP_TIMING, tapMark } from '@/features/navigation/tapTiming';
import { whenCurtainDown } from '@/features/feed/warmup';

/**
 * The strip, left to right: Community (where the app opens, Find Players
 * then Discussions), Home, Coaching, Profile. The bar's buttons and the
 * shell's TAB_ORDER follow the same order. (On the iPhone with communityMapLook's
 * DISCOVER: Community is one page, the map, and '/' is Discover, Posts then
 * Discussions, in the Feed's place.)
 */
export const TAB_PATHS = ['/discuss', '/', '/coaches', '/profile'] as const;

/** One tab's slot in the row; it can be lifted next door for a far glide. */
function TabSlot({ index, width, jumpTab, jumpOffset, children }: { index: number; width: number; jumpTab: SharedValue<number>; jumpOffset: SharedValue<number>; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => {
    const lifted = jumpTab.value === index;
    return { transform: [{ translateX: lifted ? jumpOffset.value : 0 }], zIndex: lifted ? 2 : 0 };
  });
  return <Animated.View style={[{ width, flex: 1 }, style]}>{children}</Animated.View>;
}
const LAST = TAB_PATHS.length - 1;
/** The Feed's place in the row. */
const FEED = TAB_PATHS.indexOf('/');
const EASE = Easing.bezier(0.22, 0.61, 0.36, 1);
/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * The four pages, in TAB_PATHS order, each one's code brought in as that page is built (Dec 30): brought in with this
 * file, as before, a sixth of all the code the app loads before its first picture was for tabs nobody could see yet.
 * (DISCOVER: Discover in the Feed's place; the Feed itself is still the full-screen reel a clip opens, app/reel.tsx.)
 */
const PAGES: readonly (() => React.ComponentType)[] = [
  () => (require('../../app/(tabs)/discuss') as typeof import('../../app/(tabs)/discuss')).default,
  () => (DISCOVER
    ? (require('@/features/discover/DiscoverTab') as typeof import('@/features/discover/DiscoverTab')).DiscoverTab
    : (require('../../app/(tabs)/index') as typeof import('../../app/(tabs)/index')).default),
  () => (require('../../app/(tabs)/coaches') as typeof import('../../app/(tabs)/coaches')).default,
  () => (require('../../app/(tabs)/profile') as typeof import('../../app/(tabs)/profile')).default,
];
/* eslint-enable @typescript-eslint/no-require-imports */
/** The tabs out of sight are built one at a time once the app has opened, this long after the one before... */
const BUILD_GAP_MS = 100;
/** ...and never within this long of a finger landing on a tab, so none lands in the first of a scroll... */
const BUILD_QUIET_MS = 400;
/** ...but by this long after the opening whatever the finger does, so a tab gone to later is there. */
const BUILD_BY_MS = 3000;

/**
 * The four main tabs, mounted side by side and slid between on the animation
 * thread — the way a native pager works, so a swipe never has to build the
 * next page or hand off to the router mid-flight. The router is told where
 * you landed afterwards, purely so the address and the bottom bar agree.
 *
 * The tab the app opens on is built alone (Dec 30): all four used to be built
 * in one go before the first could be drawn, so the loading screen stood for
 * three pages nobody could see yet. The other three follow by themselves as
 * soon as the loading screen has gone (`built`).
 */
export function TabsPager({ pathname }: { pathname: string }) {
  const { width } = useWindowDimensions();
  const { isPhone } = useResponsive();
  // A page pushed on top (settings, a player, a thread) is not a tab: the row
  // holds where it was until one of the four addresses comes back.
  const tabIndex = TAB_PATHS.indexOf(pathname as (typeof TAB_PATHS)[number]);
  const activeRef = useRef(Math.max(0, tabIndex));
  const target = tabIndex >= 0 ? tabIndex : activeRef.current;

  // Where the row sits, as a fractional tab index; 1.4 is partway from Home to Coaching.
  const position = useSharedValue(target);
  const widthValue = useSharedValue(width || 1);
  useEffect(() => { widthValue.value = width || 1; }, [width, widthValue]);
  const [active, setActive] = useState(target);
  // Which tabs are built, a bit each: the one the app opens on, then the others (see above). Once built, always.
  const [built, setBuilt] = useState(1 << target);
  const build = useRef((index: number) => setBuilt((was) => was | (1 << index))).current;
  const touchedAt = useRef(0);
  const buildBy = useRef(0);
  useEffect(() => {
    // The nearest one not built yet: a swipe goes there first.
    const at = activeRef.current;
    const next = [at + 1, at - 1, at + 2, at - 2, at + 3, at - 3].find((i) => i >= 0 && i <= LAST && !(built & (1 << i)));
    if (next === undefined) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const whenQuiet = () => {
      const wait = Math.min(touchedAt.current + BUILD_QUIET_MS, buildBy.current) - Date.now();
      if (wait > 0) { timer = setTimeout(whenQuiet, wait); return; }
      // Its code, then the page itself as background work: a tap or a finger goes in between, and first.
      PAGES[next]();
      timer = setTimeout(() => startTransition(() => build(next)), 0);
    };
    // Never under the loading screen, nor while it fades: what it waits for is the page being opened.
    const off = whenCurtainDown(() => {
      if (!buildBy.current) buildBy.current = Date.now() + BUILD_BY_MS;
      timer = setTimeout(whenQuiet, BUILD_GAP_MS);
    });
    return () => { off(); if (timer) clearTimeout(timer); };
  }, [built, build]);
  // One gone to before its turn (a tap or a link in the first moments): the row sets off at once, and the page is built
  // on the next frame, rather than the row waiting for it.
  useEffect(() => {
    if (built & (1 << active)) return undefined;
    const frame = requestAnimationFrame(() => build(active));
    return () => cancelAnimationFrame(frame);
  }, [active, built, build]);
  const locked = useSharedValue(false);
  const enabled = useSharedValue(isPhone);
  useEffect(() => { enabled.value = isPhone; }, [isPhone, enabled]);
  useEffect(() => {
    locked.value = isPageSwipeLocked();
    return subscribePageSwipeLock(() => { locked.value = isPageSwipeLocked(); });
  }, [locked]);

  // A tap on the bottom bar, a link, or a back gesture changes the address;
  // the row glides there.
  const jumpTab = useSharedValue(-1);
  const jumpOffset = useSharedValue(0);
  // The glide a tap (or a link) set going: from where the row was to where it lands, as tab
  // positions; `to` is -1 when the row is not gliding to a tab. `id` tells a glide from the next.
  // The bar's tuck rides it frame by frame (barShrink's followRow), so it lands with the page.
  const glide = useSharedValue({ id: 0, from: 0, to: -1 });
  // The simulator's tap timing (tapTiming): where the row was as a glide was set going, until it first moves (-1: none watched).
  const glideWatch = useSharedValue(-1);
  useEffect(() => {
    if (target === activeRef.current) return;
    moveTo(target);
    setActive(target);
    const w = width || 1;
    runOnUI((to: number, w: number, timed: boolean) => {
      'worklet';
      // The simulator's tap timing (tapTiming): when the animation thread set the glide going, and its first frame.
      if (timed) { glideWatch.value = position.value; runOnJS(tapMark)('glide', undefined, Date.now()); }
      const id = glide.value.id + 1;
      // A far tab lifted for a glide this one cuts short goes back to its own slot.
      jumpTab.value = -1;
      jumpOffset.value = 0;
      // From wherever the row is drawn right now: at rest on a tab, or part way along a glide a
      // quicker tap cut short (Oct 25 audit: it used to jump back to the last tab first).
      const at = position.value;
      if (Math.abs(to - at) < 1.999) {
        // Next door, or already part way there: the row simply glides over.
        glide.value = { id, from: at, to };
        followRow(0);
        // Community, if it was left, is put back once the row is at rest (atRest).
        position.value = withTiming(to, { duration: 220, easing: EASE }, (finished) => {
          if (glide.value.id !== id) return;
          glide.value = { id, from: at, to: -1 };
          followRow(finished ? 1 : -1);
          if (finished) runOnJS(atRest)();
        });
        return;
      }
      // A far tab (Profile to Community) is lifted out of its slot and set down in the first slot
      // past the screen's edge the way the row is going, for the length of the glide, so the two
      // slide past each other the way neighbours do: nothing in between is dragged by.
      const dir = to > at ? 1 : -1;
      const whole = Math.abs(at - Math.round(at)) < 0.001;
      const slot = whole ? Math.round(at) + dir : dir > 0 ? Math.floor(at) + 2 : Math.ceil(at) - 2;
      jumpTab.value = to;
      jumpOffset.value = (slot - to) * w;
      glide.value = { id, from: at, to: slot };
      followRow(0);
      position.value = withTiming(slot, { duration: 240, easing: EASE }, (finished) => {
        if (glide.value.id !== id) return;
        glide.value = { id, from: at, to: -1 };
        // Landed: put the row at the real slot and the tab back where it lives, in one frame.
        // Cut short (a finger picked the row up): the tab goes back to its own slot where it is.
        if (finished) position.value = to;
        jumpTab.value = -1;
        jumpOffset.value = 0;
        followRow(finished ? 1 : -1);
        if (finished) runOnJS(atRest)();
      });
    })(target, w, TAP_TIMING);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, position, width, jumpTab, jumpOffset]);
  // The glide's progress, for the bar's tuck riding it (frame by frame, on the animation thread).
  useAnimatedReaction(() => position.value, (at) => {
    // The simulator's tap timing (tapTiming): the first frame the row moves after a glide was set going.
    if (TAP_TIMING && glideWatch.value >= 0 && at !== glideWatch.value) { glideWatch.value = -1; runOnJS(tapMark)('first', undefined, Date.now()); }
    const g = glide.value;
    if (g.to < 0) return;
    const span = g.to - g.from;
    if (Math.abs(span) < 0.0001) return;
    followRow(Math.max(0, Math.min(0.9999, (at - g.from) / span)));
  });
  // Which tab is mostly under the bar, as the row slides (a lifted far tab in the slot it was set
  // down in): the bar turns dark or light over a clip once, as the Feed passes half way under it.
  useAnimatedReaction(() => {
    const near = Math.round(position.value);
    const lifted = jumpTab.value;
    if (lifted >= 0 && near === lifted + Math.round(jumpOffset.value / widthValue.value)) return lifted;
    return near;
  }, (now, was) => {
    // (Discover is no clip feed: the bar never turns dark over it.)
    if (now !== was) runOnJS(setRowOnFeed)(now === FEED && !DISCOVER);
  });
  useEffect(() => () => setRowOnFeed(null), []);

  const heading = (index: number | null) => {
    setPendingTab(index === null ? null : TAB_PATHS[index]);
    if (index === null) return;
    // A drag that springs back to the tab it began on asks for nothing: on
    // Find Players, a pull past the left end would otherwise flip the page to
    // Discussions.
    const from = activeRef.current;
    if (index === from) return;
    // A finger on its way there in the first moments, before its turn (see `built`).
    build(index);
    // Profile opens on Posts. (Community's section is set when it is left,
    // not here: asked mid-drag, it changed under the finger while its edge
    // was already sliding in.)
    if (TAB_PATHS[index] === '/profile') requestSection('/profile', 'Posts');
  };
  const land = (index: number) => {
    moveTo(index);
    atRest();
    setActive(index);
    setPendingTab(TAB_PATHS[index]);
    if (TAB_PATHS[index] !== pathnameRef.current) router.navigate(TAB_PATHS[index]);
  };
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  // Community opens at its top every time you come to it from another tab
  // (all four tabs stay mounted, so it used to sit wherever you last left it,
  // and the threads were above you). Coming back from a thread you opened
  // does not count: that never changes the tab, so your place is kept.
  // It is put back as it is LEFT, once the row is at rest and Community is
  // off screen, not as you arrive (Oct 22, owner: "Nothing framing in or
  // out"): arriving, it slid in at its old place and then jumped to the top.
  // A swipe from the Feed reaches it on Discussions, the section next door,
  // so that is the section it waits on; the bar asks for Find Players itself
  // (askForCommunityMap) before it glides there.
  // Community left and not yet put back. Set whenever the row's tab moves off it, by any way
  // (a bar tap, a link, a finger), and only cleared once the row has come to rest off Community:
  // a glide cut short (a second tap, a finger picking the row up) leaves it set for the next rest,
  // so the reset is never lost (audit, Oct 22). Coming back first clears it: nothing was left.
  const communityLeft = useRef(false);
  // Discover (DISCOVER) left and not yet put on the section next door to where the row went: the same way.
  const discoverLeft = useRef(false);
  const moveTo = (index: number) => {
    if (TAB_PATHS[activeRef.current] === '/discuss' && TAB_PATHS[index] !== '/discuss') communityLeft.current = true;
    if (TAB_PATHS[index] === '/discuss') communityLeft.current = false;
    if (TAB_PATHS[activeRef.current] === '/' && TAB_PATHS[index] !== '/') discoverLeft.current = true;
    if (TAB_PATHS[index] === '/') discoverLeft.current = false;
    activeRef.current = index;
  };
  function atRest() {
    // Discover (DISCOVER), left: a swipe back brings in the section next door, Discussions from Coaching's side and
    // Posts from Community's. Each section keeps its own place. Out of sight, as background work.
    if (DISCOVER && discoverLeft.current && TAB_PATHS[activeRef.current] !== '/') {
      discoverLeft.current = false;
      if (activeRef.current > FEED) askDiscussions({ background: true });
      else askDiscoverPosts({ background: true });
    }
    if (!communityLeft.current || TAB_PATHS[activeRef.current] === '/discuss') return;
    communityLeft.current = false;
    // One page, DISCOVER: left exactly where it was (Dec 16, owner: "the page should remember where you scrolled if I
    // scroll down on first page swipe to second and swipe back I should still be where I was brfore"). It used to be
    // put back at its top here, out of sight. (A tap on Community in the bar from another tab still opens it on the map:
    // askForCommunityMap.)
    if (DISCOVER) return;
    requestScrollToTop('/discuss', true);
    // Out of sight, so as background work: a tap on the tab you just reached goes first.
    requestSection('/discuss', 'discussions', { background: true });
  }
  // Opened on another tab (a link straight to the Feed, a notification): Community was never left,
  // so it still sits on Find Players. It is put on Discussions now, out of sight, so a swipe from
  // the Feed brings in the section next door. Not when a page already asked for one.
  // (One page, DISCOVER: nothing to put; Discover opened on Coaching's side of it is put on Discussions.)
  useEffect(() => {
    if (DISCOVER) {
      if (activeRef.current > FEED && askedSection('/') === undefined) askDiscussions({ background: true });
      return;
    }
    if (TAB_PATHS[activeRef.current] !== '/discuss' && askedSection('/discuss') === undefined) requestSection('/discuss', 'discussions', { background: true });
  }, []);

  // Shared values, not plain variables: the animation thread only ever sees a
  // frozen copy of a plain variable, so nothing set on touch-down would survive.
  const startX = useSharedValue(0);
  const armed = useSharedValue(false);
  // Where on the screen the finger came down, and when, to know a finger on a post's photos (onStrip).
  const down = useSharedValue({ x: 0, y: 0, at: 0 });
  const settled = useSharedValue(true);
  const startY = useSharedValue(0);
  const startPosition = useSharedValue(0);
  const lastHeading = useSharedValue(-1);
  // A theme picked a moment ago: a finger on the row lets the tabs either side catch up at once
  // (src/theme/catchUp.ts), so one slid in is never seen in the old court. Nothing when none is held.
  const nearCaughtUp = useRef(() => {
    touchedAt.current = Date.now();
    const i = activeRef.current;
    catchUpNow([TAB_PATHS[i], TAB_PATHS[i - 1], TAB_PATHS[i + 1]].filter((p): p is (typeof TAB_PATHS)[number] => !!p));
  }).current;
  const pan = useMemo(() => {
    const swipe = Gesture.Pan()
      .manualActivation(true)
      .onTouchesDown((e, state) => {
        'worklet';
        const t = e.allTouches[0];
        if (!t) return;
        startX.value = t.x;
        armed.value = false;
        startY.value = t.y;
        down.value = { x: t.absoluteX, y: t.absoluteY, at: Date.now() };
        runOnJS(nearCaughtUp)();
        if (onStrip(t.absoluteX, t.absoluteY, down.value.at)) state.fail();
      })
      .onTouchesMove((e, state) => {
        'worklet';
        const t = e.allTouches[0];
        if (!t) return;
        // On a post's photos: theirs, given up before the finger has gone the 10 points or so at which iPhone would call
        // this a drag and shut the photos' own scrolling out (so not left to the distance below).
        if (onStrip(down.value.x, down.value.y, down.value.at)) { state.fail(); return; }
        const dx = t.x - startX.value;
        const dy = t.y - startY.value;
        if (Math.abs(dx) > activationDistance(0) && Math.abs(dx) > Math.abs(dy) * 1.4) {
          // A section swipe inside the tab may already own this finger.
          if (!enabled.value || locked.value || claimedDepth.value > 1) state.fail();
          else if (waitsForDeeper(0) && !armed.value) armed.value = true;
          else { claimedDepth.value = 1; state.activate(); }
        } else if (Math.abs(dy) > 12) {
          state.fail();
        }
      })
      .onStart(() => {
        'worklet';
        // Picking up mid-glide is allowed: the row simply follows the finger from where it is.
        startPosition.value = position.value;
        lastHeading.value = -1;
        settled.value = false;
        // The bar's lens (features/navigation/barLens) rides the row with the finger, from where it stands.
        lensRide(position.value);
        runOnJS(setPageDragging)(true);
      })
      .onUpdate((e) => {
        'worklet';
        let next = startPosition.value - e.translationX / widthValue.value;
        // Past either end the row still gives a little, so the pull is felt.
        if (next < 0) next = next * 0.25;
        if (next > LAST) next = LAST + (next - LAST) * 0.25;
        position.value = next;
        lensFollow(next);
        const toward = e.translationX < 0 ? Math.ceil(startPosition.value + 0.001) : Math.floor(startPosition.value - 0.001);
        const wanted = toward < 0 || toward > LAST || Math.abs(e.translationX) < 10 ? -1 : toward;
        if (wanted !== lastHeading.value) {
          lastHeading.value = wanted;
          runOnJS(heading)(wanted === -1 ? null : wanted);
        }
      })
      .onEnd((e) => {
        'worklet';
        const from = startPosition.value;
        const moved = -e.translationX / widthValue.value;
        const flick = Math.abs(e.translationX) > 28 && Math.abs(e.velocityX) > 350 && Math.sign(e.velocityX) === Math.sign(e.translationX);
        let dest: number;
        if (flick) dest = e.velocityX < 0 ? Math.ceil(from + 0.001) : Math.floor(from - 0.001);
        else if (Math.abs(moved) > 0.28) dest = moved > 0 ? Math.ceil(from + 0.001) : Math.floor(from - 0.001);
        else dest = Math.round(from);
        dest = Math.max(0, Math.min(LAST, dest));
        settled.value = true;
        runOnJS(setPageDragging)(false);
        runOnJS(heading)(dest);
        const distance = Math.abs(position.value - dest);
        const ms = 120 + Math.min(160, distance * 220);
        position.value = withTiming(dest, { duration: ms, easing: EASE }, (finished) => {
          if (finished) runOnJS(land)(dest);
        });
        // The lens settles with the row, on the same curve and time, and lands with it.
        lensSettle(dest, ms);
      })
      .onFinalize(() => {
        'worklet';
        if (claimedDepth.value === 1) claimedDepth.value = 0;
        // Cancelled by the system mid-drag (a scroll took the finger, a call
        // came in): there was no end, so settle to the nearest tab here.
        if (!settled.value) {
          settled.value = true;
          const dest = Math.max(0, Math.min(LAST, Math.round(position.value)));
          runOnJS(setPageDragging)(false);
          runOnJS(heading)(dest);
          position.value = withTiming(dest, { duration: 160, easing: EASE }, (finished) => {
            if (finished) runOnJS(land)(dest);
          });
          lensSettle(dest, 160);
        }
      });
    // Named for the section rows inside the tabs, so neither swipe shuts the other out (tabRowPan).
    tabRowPan.current = swipe;
    return swipe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => { if (tabRowPan.current === pan) tabRowPan.current = undefined; }, [pan]);

  const row = useAnimatedStyle(() => ({ transform: [{ translateX: -position.value * widthValue.value }] }));
  // Built once. React skips re-rendering an element it has seen before, so
  // the address or the bar changing costs nothing inside the tabs themselves.
  // Each page made once and kept as it is, so the row being drawn again never draws the pages with it.
  const panes = useRef(new Map<number, React.ReactElement>()).current;
  const paneOf = (i: number) => {
    if (!(built & (1 << i))) return null;
    let pane = panes.get(i);
    if (!pane) {
      const Page = PAGES[i]();
      pane = <Page key={TAB_PATHS[i]} />;
      panes.set(i, pane);
    }
    return pane;
  };

  // This swipe, for photos inside it that swipe sideways themselves (PageSwipes).
  const around = useContext(PageSwipes);
  const swipes = useMemo(() => [...around, { current: pan }], [around, pan]);

  return (
    <GestureDetector gesture={pan}>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <Animated.View style={[{ flex: 1, flexDirection: 'row', width: width * TAB_PATHS.length }, row]}>
          {/* A press on a tab waits a beat before it shows, so a finger that is swiping never dips a card (swipePress). */}
          <SwipeArea on={isPhone}>
            {TAB_PATHS.map((path, i) => (
              <TabSlot key={path} index={i} width={width} jumpTab={jumpTab} jumpOffset={jumpOffset}>
                <PageSwipes.Provider value={swipes}><TabFocus active={active === i}>{paneOf(i)}</TabFocus></PageSwipes.Provider>
              </TabSlot>
            ))}
          </SwipeArea>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
