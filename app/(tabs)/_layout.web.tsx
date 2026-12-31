import { TAB_WORD } from '@/features/events/switch';
import { useTheme } from '@/theme/ThemeProvider';
import React, { startTransition, useEffect, useRef, useState } from 'react';
import { LayoutAnimationConfig } from 'react-native-reanimated';
import Discuss from './discuss';
import Home from './index';
import Coaches from './coaches';
import Profile from './profile';
import { Redirect, Tabs, router, usePathname, useGlobalSearchParams } from 'expo-router';
import { SwipeSurface } from '@/components/SwipeSurface';
import { setPendingTab } from '@/features/navigation/pendingTab';
import { noteTabSwitch } from '@/features/navigation/barShrink';
import { TABS_SLIDE, listenForSlides, type PageSlide } from '@/features/navigation/pageSlide';
import { askedSection, requestSection, shownSection, swipeDestination } from '@/features/navigation/swipeOrder';
import { requestScrollToTop } from '@/features/navigation/scrollToTop';
import { lensFollow, lensLand, lensRide, lensSettle } from '@/features/navigation/barLens';
import { TabFocus, ThemeGate } from '@/features/navigation/tabFocus';
import { networkQuiet } from '@/lib/networkQuiet';
import { useResponsive } from '@/lib/useResponsive';
import { useApp } from '@/store/AppContext';
import { useAfterLogConnectWatch } from '@/features/activity/afterLogConnect';
import { warmSessionNudge } from '@/features/activity/sessionNudge';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useCurtainDown } from '@/features/feed/warmup';
import { useTourOpen } from '@/features/tour/tourStore';
import { nearbyMapSettled } from '@/components/NearbyMap';
import { colors } from '@/theme';
import { DISCUSSIONS_IN_FEED, WEB_DISCOVER } from '@/features/feed/webNewFeed';
import { askDiscussions, topicChannel } from '@/features/navigation/discussionsTab';
import { warmGuestHits } from '@/features/guest/GuestFindPlayers';
import { reduceMotionNow } from '@/lib/useReducedMotion';
import { keptTab, layAhead, type KeptPage } from '@/features/navigation/keptTabs';

/** The browser has been asked to keep data use down (a phone's data saver). */
function savingData(): boolean {
  return !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
}

/** The strip, left to right, the same as the phone's TabsPager: Community, Home, Coaching, Profile. */
const TAB_PATHS = ['/discuss', '/', '/coaches', '/profile'];
/** The tabs built out of sight, in the order they are (see `early`). */
const EARLY = ['/', '/coaches', '/profile'];
/** Long enough after a tab is built for what it draws a moment later (the Feed's other sections) to be in it too. */
const LAID_AFTER_MS = 900;

/**
 * The tabs' frame in a browser follows a theme change with the tabs, out of
 * sight (src/theme/catchUp.ts): its scene colour is the only theme it reads,
 * and redrawing it on the tap redrew the navigator over all four tabs.
 */
export default function TabsLayout() {
  return <ThemeGate pane="*">{() => <TabsLayoutBody />}</ThemeGate>;
}

function TabsLayoutBody() {
  useTheme();
  const pathname = usePathname();
  const params = useGlobalSearchParams<{ section?: string; topic?: string }>();
  // A link or bookmark naming a Community section (/discuss?section=discussions)
  // opens on it: asked once, before Discuss builds and reads askedSection.
  // With Discussions the Feed's alone (DISCUSSIONS_IN_FEED), an old address of Community's, or of a topic there
  // (/discuss?topic=gear), opens the Feed's, on that topic ('all' for none): once, under the launch screen. Its address
  // then names them (/?section=discussions&topic=gear), so a refresh opens them again: '/' comes in through the splash,
  // whose way into the app keeps none of its words, so those are read from the browser itself.
  const oldTopic = useRef<string | null>(null);
  useState(() => {
    const root = DISCUSSIONS_IN_FEED && typeof window !== 'undefined' && window.location.pathname === '/' ? new URLSearchParams(window.location.search) : null;
    const word = (name: 'section' | 'topic') => root?.get(name) ?? (pathname === '/discuss' && typeof params[name] === 'string' ? params[name] : undefined);
    const s = word('section');
    const topic = word('topic');
    if (DISCUSSIONS_IN_FEED && (s === 'discussions' || (!s && topic))) oldTopic.current = topic || 'all';
    else if (pathname === '/discuss' && (s === 'players' || s === 'discussions')) requestSection('/discuss', s);
  });
  useEffect(() => {
    const topic = oldTopic.current;
    if (!topic) return;
    askDiscussions();
    router.navigate({ pathname: '/(tabs)', params: { section: 'discussions', ...(topic === 'all' ? null : { topic }) } });
  }, []);
  // A page turn the tutorial asks for (see pageSlide) plays on this same
  // surface, with the page it is heading for as the one sliding in: it may
  // be further along than the next stop (the Feed to the map), the way the
  // phone's tab row glides straight to a far tab.
  const slide = useRef<((direction: 1 | -1) => boolean) | null>(null);
  // Signed out (guest mode): read by the swipe's destination below.
  const guestRef = useRef(false);
  const asked = useRef<PageSlide | null>(null);
  useEffect(() => listenForSlides(TABS_SLIDE, (wanted) => {
    asked.current = wanted;
    if (slide.current?.(wanted.direction)) return true;
    asked.current = null;
    return false;
  }), []);
  const destination = (direction: 1 | -1) => {
    const wanted = asked.current;
    if (wanted && wanted.direction === direction) return wanted.to;
    // (The Feed has sections of its own when it is Discover, WEB_DISCOVER: Activities, Posts, Discussions; a guest's has
    // no Activities, so a swipe that would land there goes on past it.)
    const next = swipeDestination(pathname, pathname === "/discuss" || pathname === "/profile" || (WEB_DISCOVER && pathname === "/") ? shownSection(pathname) ?? params.section : params.section, direction);
    if (WEB_DISCOVER && guestRef.current && next?.pathname === '/' && next.section === 'activities') return direction === 1 ? { pathname: '/', section: 'posts' } : swipeDestination('/', 'activities', -1);
    return next;
  };
  const swipe = (direction: 1 | -1) => {
    const next = destination(direction);
    if (next) { requestSection(next.pathname, next.section); if (next.pathname !== pathname) noteTabSwitch(); router.navigate(next.pathname); }
    // Kept until the page it went to is drawn and the surface lets go, so the
    // picture sliding in stays the same one; the next swipe is a finger's.
    const done = asked.current;
    if (done) setTimeout(() => { if (asked.current === done) asked.current = null; }, 1000);
  };
  // The tab a swipe brings in, when it is built already: it slides in itself (keptTabs), turned to the section the swipe
  // lands on first, and turned back should the drag be let go before half way. (Not the tutorial's turns, which may go
  // further than next door, and are drawn ahead of the slide as before.)
  const keptBeside = (direction: 1 | -1): KeptPage | null => {
    const next = asked.current ? undefined : destination(direction);
    const page = next && next.pathname !== pathname ? keptTab(pathname, next.pathname) : null;
    if (!next || !page) return null;
    const was = shownSection(next.pathname);
    const turn = !!next.section && was !== undefined && was !== next.section;
    if (turn) requestSection(next.pathname, next.section);
    return { ...page, letGo: (landed) => { page.letGo(landed); if (turn && !landed && was) requestSection(next.pathname, was); } };
  };
  // The bar's lens (features/navigation/barLens) rides the swipe, as the phone's rides its tab row:
  // a drag's tab either way is worked out once as it begins (a section of the same tab, or nothing
  // that way, leaves the lens where it is), and the settle moves it on the page's own 300 ms curve.
  const lensRun = useRef<{ base: number; next: number; prev: number } | null>(null);
  const lensSettling = useRef(false);
  const lensProgress = (fraction: number) => {
    let run = lensRun.current;
    if (!run) {
      const base = TAB_PATHS.indexOf(pathname);
      if (base < 0) return;
      const tabOf = (direction: 1 | -1) => {
        const i = TAB_PATHS.indexOf(destination(direction)?.pathname ?? '');
        return i < 0 ? base : i;
      };
      run = { base, next: tabOf(1), prev: tabOf(-1) };
      lensRun.current = run;
      lensRide(base);
    }
    const at = run.base + Math.abs(fraction) * ((fraction > 0 ? run.next : run.prev) - run.base);
    if (!lensSettling.current) { lensFollow(at); return; }
    lensSettling.current = false;
    lensSettle(at, reduceMotionNow() ? 0 : 300);
  };
  const lensRest = () => {
    lensRun.current = null;
    lensSettling.current = false;
    const i = TAB_PATHS.indexOf(pathname);
    if (i >= 0) lensLand(i);
  };
  const { ready, currentUserId, remoteLoaded, snapshotShown, isGuest, guestLoaded } = useApp();
  guestRef.current = isGuest;
  // The old address's topic, and once more when it is known who is looking: a guest's Feed has a section fewer, so its
  // Discussions is built anew then, on All.
  useEffect(() => {
    if (!oldTopic.current) return;
    requestSection(topicChannel('/'), oldTopic.current);
    if (ready) oldTopic.current = null;
  }, [ready]);
  // Whether "Want this to log itself next time?" may follow a session logged by hand (afterLogConnect).
  useAfterLogConnectWatch();
  // "Let your watch log it"'s count, so a session tap knows at once whether it is its turn (features/activity/sessionNudge).
  useEffect(() => { if (currentUserId) warmSessionNudge(currentUserId); }, [currentUserId]);
  const { isPhone } = useResponsive();
  // The Feed is built out of sight a moment after the app has opened, while
  // you look at the start page, so its first clip has loaded by the time you
  // get there (on a phone all four tabs are built from the start: TabsPager).
  // It waits for the opening curtain to go, for the map to have what it needs
  // from the connection (on a slow one the clips used to hold the map up),
  // and for a quiet moment; it is built as background work, so nothing on
  // screen waits for it. Not while the tutorial is up (its tips are animating,
  // and it takes you to the Feed itself), and not when the browser has been
  // asked to save data. Never before the account's own posts are in (or last
  // time's copy of them): a link opened cold skips the logo that waits for
  // them, and a Feed dealt from the stand-in demo posts would be left with
  // nothing once the real ones replace them.
  const curtainDown = useCurtainDown();
  const touring = useTourOpen();
  const dataIn = ready && (!isSupabaseConfigured || remoteLoaded || snapshotShown);
  // Coaching and Profile follow the Feed the same way, one at a time, each at its own quiet moment (Dec 28, owner: "The
  // animations between the screens need to be even more optimal"): built at the first tap, each held that tap up.
  // How many are built: the Feed, then Coaching, then Profile.
  const [early, setEarly] = useState(0);
  const feedEarly = early > 0;
  useEffect(() => {
    if (!curtainDown || early >= 3 || !currentUserId || !dataIn || touring || savingData()) return;
    let live = true;
    let idle: number | undefined;
    const build = () => { if (live) startTransition(() => setEarly((n) => n + 1)); };
    void nearbyMapSettled().then(() => networkQuiet(() => live)).then(() => {
      if (!live) return;
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(build, { timeout: 2000 });
      else build();
    });
    return () => { live = false; if (idle !== undefined) window.cancelIdleCallback(idle); };
  }, [curtainDown, early, currentUserId, dataIn, touring]);
  // Each is then measured and placed as well, in a quiet moment of its own (keptTabs' layAhead, which does nothing for a tab
  // on show or gone by then, so there is nothing to call off).
  useEffect(() => {
    const pane = EARLY[early - 1];
    if (pane) setTimeout(() => (typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(() => layAhead(pane), { timeout: 2000 }) : layAhead(pane)), LAID_AFTER_MS);
  }, [early]);
  // A guest opens on the Feed instead: Community's open hits are asked for once it has its posts, so the first swipe there
  // brings them in. (Its map, a big download, still waits for Community itself.)
  useEffect(() => { if (isGuest && guestLoaded && isPhone) warmGuestHits(); }, [isGuest, guestLoaded, isPhone]);
  // Community opens at its top whenever you come to it from another tab (the
  // tabs stay mounted, so it used to sit wherever you last left it). Coming
  // back from a thread is not a tab change, so your place is kept. Same rule
  // as the phone's TabsPager: put back as it is left, while it is out of
  // sight, never as you arrive (Oct 22, owner: "Nothing framing in or out"),
  // on Discussions, where a swipe from the Feed lands; the bar asks for Find
  // Players itself (askForCommunityMap).
  // Only where there are swipes (a phone-width window) does it wait on Discussions: on a computer
  // there is no swipe in from the Feed, and the browser's Back button should find the section left.
  // (On a phone-width window, Back from the Feed does open Discussions, at its top: the price of
  // never having the section change in plain view on a swipe in.)
  // Community as one page (DISCUSSIONS_IN_FEED) has no section to put back: only its top.
  const lastTab = useRef(pathname);
  const swipes = useRef(isPhone);
  swipes.current = isPhone;
  useEffect(() => {
    if (!TAB_PATHS.includes(pathname)) return;
    // Community as one page (DISCUSSIONS_IN_FEED) is left where it was (Dec 16, owner: "the page should remember where
    // you scrolled"), as the phone's TabsPager does; a bar tap from another tab still opens it on its map.
    if (lastTab.current === '/discuss' && pathname !== '/discuss' && !DISCUSSIONS_IN_FEED) {
      requestScrollToTop('/discuss', true);
      // Out of sight, as background work: the tab you are going to is drawn first (as the phone's row).
      if (swipes.current && !DISCUSSIONS_IN_FEED) requestSection('/discuss', 'discussions', { background: true });
    }
    lastTab.current = pathname;
  }, [pathname]);
  // Opened on another tab (a link straight to the Feed): Community was never left, so it is put
  // on Discussions now, the section a swipe from the Feed brings in. Not when a page asked for one.
  useEffect(() => {
    if (!DISCUSSIONS_IN_FEED && swipes.current && TAB_PATHS.includes(pathname) && pathname !== '/discuss' && askedSection('/discuss') === undefined) requestSection('/discuss', 'discussions', { background: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A guest reads the tabs (guest mode, Oct 17); only the phone app sends signed-out to sign-in.
  if (ready && !currentUserId && !isGuest) return <Redirect href="/sign-in" />;
  return (
    // (On from the map, a slow drag turns the page once it is half way, as it did when Discussions was the next page there:
    // everywhere else a little over a quarter does.)
    <SwipeSurface slideRef={slide} commitAt={DISCUSSIONS_IN_FEED && pathname === '/discuss' ? 0.5 : undefined} onSwipe={swipe} onProgress={lensProgress} onRest={lensRest} onCommit={direction => {
      lensSettling.current = true;
      const next = destination(direction);
      if (next) setPendingTab(next.pathname);
    }} onDragTo={direction => {
      if (direction === null) { lensSettling.current = true; return setPendingTab(null); }
      const next = destination(direction);
      setPendingTab(next ? next.pathname : null);
    }} delegateLeft={pathname === "/profile"} settledKey={`${pathname}:${shownSection(pathname) ?? params.section ?? ''}`} keptBeside={keptBeside} renderPreview={direction => {
      const next = destination(direction);
      if (!next) return null;
      // Home slid in under a finger is a picture of the feed, not the feed:
      // its clip shows its cover and starts only once you have arrived (a
      // second, live copy played with sound before you got there).
      // (The Feed as Discover, WEB_DISCOVER: a picture of the section it lands on.)
      if (next.pathname === '/') return <TabFocus active={false}>{WEB_DISCOVER ? <Home previewSection={next.section || 'posts'}/> : <Home/>}</TabFocus>;
      // Community as one page (DISCUSSIONS_IN_FEED) slides in on its map: a picture of it too, so its map is drawn as it
      // last was (cardShot), never seen loading beside the finger, and it counts as no visit. Its Open to hit faces are
      // there from the start as well: they fade in as someone turns up, not on the way in.
      if (next.pathname === '/discuss') return DISCUSSIONS_IN_FEED ? <TabFocus active={false}><LayoutAnimationConfig skipEntering><Discuss previewSection={next.section}/></LayoutAnimationConfig></TabFocus> : <Discuss previewSection={next.section}/>;
      if (next.pathname === '/coaches') return <Coaches/>;
      return <Profile previewSection={next.section}/>;
    }}>
    <Tabs
      // The root shell keeps navigation visible across both tabs and detail pages.
      tabBar={() => null}
      screenOptions={{
        headerShown: false,
        // The swipe is the transition. A fade on top of it plays second and
        // reads as a hitch once the page has already landed.
        animation: 'none',
        tabBarPosition: isPhone ? 'bottom' : 'left',
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      {/* In the strip's order, Community first. '/(tabs)' still means Home: an
          address picks its screen by name, never by this order. */}
      <Tabs.Screen name="discuss" options={{ title: 'Community' }} />
      <Tabs.Screen name="index" options={{ title: 'Feed', lazy: !feedEarly }} />
      <Tabs.Screen name="coaches" options={{ title: TAB_WORD, lazy: early < 2 }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', lazy: early < 3 }} />
    </Tabs>
    </SwipeSurface>
  );
}
