import { useTheme } from '@/theme/ThemeProvider';
import { WELCOME_PATH, useGroupsWelcome } from '@/features/groupsWelcome/groupsWelcome';
import { useNeedsGroup } from '@/features/practiceGroup/usePracticeGroup';
import { THREE_LOCKS, groupLinkWaiting, openWhileWaiting, useThree, useThreeOnOpen } from '@/features/three/three';
import { needGroupOn, openWithoutGroup } from '@/features/practiceGroup/practiceGroup';
import { NeedGroupNotice } from './NeedGroupNotice';
import { PracticeDaysAsk } from './PracticeDaysAsk';
import { catchUpNow } from '@/theme/catchUp';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Platform, View, type GestureResponderEvent } from 'react-native';
import { askBeforeTab, goBack, goHome, openedFromSetup, setRootNavigation, takeEscape, windowOpen } from '@/lib/goBack';
import { router, useGlobalSearchParams, useNavigationContainerRef, usePathname, useSegments } from 'expo-router';
import { NavBar, useNavBarPrepare } from './NavBar';
import { setInstantExit } from '@/features/navigation/instantExit';
import { UploadBar } from '@/components/UploadBar';
import { LiveBar } from '@/components/session/LiveBar';
import { TimerTab } from '@/components/session/TimerTab';
import { StillPlaying } from '@/components/session/StillPlaying';
import { WarmCurtain } from '@/components/WarmCurtain';
import { TourOverlay } from '@/components/TourOverlay';
import { DayOneStarter } from '@/features/dayOne/DayOneStarter';
import { useDayOneComing } from '@/features/dayOne/dayOne';
import { isTourOpen, useTourOpen } from '@/features/tour/tourStore';
import { Toast } from './Toast';
import { MessageBanner } from './MessageBanner';
import { AutoLogAsk } from './AutoLogAsk';
import { HitClock } from './HitClock';
import { HitFollowUp, isBusy } from './HitFollowUp';
import { RouteTransition } from './RouteTransition';
import { useResponsive } from '@/lib/useResponsive';
import { getPendingTab, setPendingTab, subscribePendingTab } from '@/features/navigation/pendingTab';
import { requestScrollToTop } from '@/features/navigation/scrollToTop';
import { noteTabSwitch } from '@/features/navigation/barShrink';
import { closeFeedWindows } from '@/features/feed/feedWindows';
import { askForCommunityMap, isStartTab, isTabPage } from '@/features/navigation/startTab';
import { askedSection } from '@/features/navigation/swipeOrder';
import { askDiscoverPosts } from '@/features/navigation/discussionsTab';
import { DISCOVER } from '@/features/community/communityMapLook';
import { DISCUSSIONS_IN_FEED } from '@/features/feed/webNewFeed';
import { launchSettle, useCurtainDown } from '@/features/feed/warmup';
import { preloadNearbyMap } from '@/components/NearbyMap';
import { useApp } from '@/store/AppContext';
import { isPublicPath } from '@/features/share/publicPaths';
import { AccountAway } from '@/components/StillComing';
import { guestAskFor } from '@/features/guest/guestPaths';
import { guestCheckWait } from '@/features/guest/leaving';
import { openJoinSheet } from '@/features/guest/joinAsk';
import { JoinSheet } from '@/features/guest/JoinSheet';
import { GetAppBar } from '@/features/guest/GetAppBar';
import { joiningLinkWaits, readShareTargetFromAddress, rememberReferrer, rememberShareTarget } from '@/features/invite/referral';
import { forgetSetupKept } from '@/features/onboarding/setupKept';
import { readLanding } from '@/features/guest/campaign';
import { HOME } from '@/lib/goBack';
import { useShareLanding } from '@/features/share/useShareLanding';
import { useWorkoutWatch } from '@/features/activity/useWorkoutWatch';
import { useCourtDetect } from '@/features/places/courtDetect';
import { useRatePrompt } from '@/features/rating/useRatePrompt';
import { claimCarriedBirthDate, isDeviceBlocked, recallAnswered } from '@/features/age/ageCheck';
import { auth as remoteAuth } from '@/data/remote';
import { setCrashScreen } from '@/lib/crashReporting';
import { goTo } from '@/features/notifications/goTo';
import { listenForPushTaps, registerForPush, registerIfAllowedNow } from '@/features/push/push';
import { ALERTS_WHY, noteAlertsLaunch } from '@/features/push/alertsWhy';
import { PhoneAppWelcome } from '@/features/phoneApp/PhoneAppCard';
import { recoverChatPick } from '@/features/messages/pendingPick';
import { setUpNotificationChannels } from '@/features/push/channels';
import { isSupabaseConfigured } from '@/lib/supabase';
import { SECOND_TAP_TOUCHES } from '@/lib/oneTap';
import { authErrorKept, authErrorMatters, authErrorNext, authErrorWords, clearAuthErrorAddress, forgetAuthError, keepAuthError } from '@/lib/authError';
import { show as showToast } from '@/lib/toast';
import { TERMS_VERSION } from '@/lib/legal';
import { colors } from '@/theme';
import { stageKeyOf, useStageSelect } from '@/features/feed/commentStage';
import { useStageMotion } from '@/features/feed/useStageMotion';
import Reanimated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useCreateMenuState } from '@/features/compose/createMenu';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useGrowUnderWay } from '@/features/players/mapGrow';
import { barBackWith, useBarBackWith } from '@/features/navigation/barBack';
import { grownFrom } from '@/features/coaching/coachesFirst/askBox';
import { ZoomLayer } from '@/components/map/ZoomLayer';
import { v7Bar } from '@/features/players/zoomV7';
import { SimDriverHost } from '@/components/SimDriverHost';
import { SIM_DRIVER } from '@/lib/simDriver';
import { useSimBanners } from '@/features/topAlert/simBanner';
import { useDropWebLoader } from '@/lib/webLoader';
import { nameBrowserTab } from '@/lib/browserTabName';
import { TAP_TIMING, listenToRouter, tapDown, tapUp } from '@/features/navigation/tapTiming';

/**
 * The four tabs in the strip's order, left to right: Community, Home,
 * Coaching, Profile. The bar's lit item, the arrow keys and the "which side
 * is it on" check below all count along this one list, the same order as
 * TabsPager's row and the bar's buttons.
 */
const paths = { discuss: '/discuss', index: '/', coaches: '/coaches', profile: '/profile' } as const;
const routes = Object.keys(paths).map(name => ({ key: name, name }));
/**
 * The pages that slide up over the app; Escape closes them on a computer.
 * The comments close themselves on Escape, with their own animation (see
 * DragSheet.web), so they are not here: a second step back closed the page under them too.
 */
const SHEETS = new Set(['/compose', '/share', '/pick-group', '/find-groups', '/group-form', '/group-invite', '/pick-court', '/set-court', '/edit-hit', '/lesson', '/lesson-hours', '/add-lesson', '/ask', '/post-menu', '/edit-post', '/messages/new', '/log-session', '/pick-session', '/pick-photo', '/bank-photo', '/player-photo', '/session-tag', '/hit-request/new', '/court-report', '/court-now', '/map-visibility', '/auto-log-ask', '/open-to-hit', '/hit-filter', '/free-times', '/hit-note', '/tennis-sheet', '/review-request', '/start-session', '/live-session', '/hit-sheet', '/new-session', '/schedule-practice']);
/** The sheets that close themselves on Escape. They rise over the phone's bar the same way (risesOverBar). */
const OWN_SHEETS = new Set(['/comments', '/session-stats', '/who-played', '/invite', '/share-app', '/flyby', '/health-share', '/shop-item']);
const TAB_ORDER: string[] = Object.values(paths);
/** What the browser's own tab says on each, the names the bar has (NavBar). */
const TAB_NAMES: Record<string, string> = { [paths.discuss]: 'Community', [paths.index]: 'Feed', [paths.coaches]: 'Coaching', [paths.profile]: 'Profile' };
/** How often an open app looks for new workouts and new Notifications rows: just over the two minutes the Apple Health look waits between looks. */
const LIVE_LOOK_MS = 125_000;
// The toast and the posting strip take nothing from the frame, so they are drawn again only when
// their own news changes, not each time any page opens or anything in the app changes (Oct 10,
// owner: "the buttons like the settings. msg notifications, etc respond too slow").
const ToastLayer = React.memo(Toast);
const UploadLayer = React.memo(UploadBar);
/** Setup's own pages (app/(auth)): a new account goes through them by itself, so a visitor's old link to one is not kept to come back to. */
const SETUP_PAGES = /^\/(sign-in|onboarding|birthday|agree|look|photo|three|first-move|auto-log|need-group|groups-welcome)$/;
/** The pages a link opens on (publicPaths), a coach's too. */
const LINKED_PAGE = /^\/(post|user|question|court|g|coach|hit-request)\/[^/]+\/?$/;
/** A page's own words on the browser's address ("?id=…"), without who sent it (that is kept apart, as in JoinPlain). */
const addressWords = (pathname: string) => (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.pathname.endsWith(pathname)
  ? window.location.search.replace(/([?&])(ref|r)=[^&]*/g, '$1').replace(/[?&]+$/, '') : '');
/** The pages that can take a clip's stage (see commentStage): its comments, and its session stats. */
const STAGE_ROUTES = new Set(['/comments', '/session-stats']);
/** The phone's tab bar in its place, said by its own style (see barSteady). */
const BAR_IN_PLACE = { transform: [{ translateY: 0 }] };
/** If a slide back into place never reports that it has finished, the bar is put in place this long after anyway. */
const BAR_SETTLE_MAX_MS = 1500;
/**
 * The simulator's tap timing (tapTiming, demo builds with EXPO_PUBLIC_SIM_DRIVER only): every finger in the app,
 * heard by the frame before any button, as it lands and lifts. Nothing at all anywhere else.
 */
const TAP_TOUCHES = TAP_TIMING ? {
  onTouchStartCapture: tapDown,
  onTouchEndCapture: (e: GestureResponderEvent) => tapUp(e),
  onTouchCancelCapture: (e: GestureResponderEvent) => tapUp(e, true),
} : {};
// An emailed link that has expired or was used already (or a Google sign-in that failed) comes
// back with error_description on the address. Kept for the sign-in page to say, whatever page the
// link lands on: a new password's link lands on /account, and the sign-in detour below replaced
// that address (and the error with it) before the start page, which used to keep it, ever drew.
keepAuthError();
// The person a link to the app's front door carried (courtsidebase.com/?ref=handle, or a friend's
// ?r=code, forwarded by public/waitlist.html, Oct 17), read once as the page loads, before the
// splash's hand-over drops the address: a guest who signs up is still credited to them.
let landingRef: string | null = null;
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  try {
    // The campaign a link came from (?src=fb, from courtsidebase.com/?ref=fb, Oct 18) is kept so a
    // sign-up or a "Get the app" tap here is counted for that link; straight from the site
    // (from=site, Nov 27) the visit is counted here too (campaign.ts).
    landingRef = readLanding(new URLSearchParams(window.location.search));
  } catch { /* nothing carried */ }
  // The shared thing a sign-up email's link (or a copied sign-in page) carries, from the browser it was tapped in.
  try { readShareTargetFromAddress(); } catch { /* nothing carried */ }
}
export function AppShell({ children }: { children: React.ReactNode }) {
  useTheme();
  const pathname = usePathname();
  // A swipe publishes where it is going before the router knows, so the bar
  // moves with the gesture. Once the route agrees, the hint is dropped.
  const pending = useSyncExternalStore(subscribePendingTab, getPendingTab, getPendingTab);
  useEffect(() => {
    if (!pending) return;
    if (pending === pathname) { setPendingTab(null); return; }
    // A hint the route never confirms (the swipe was cancelled) must not
    // leave the bar pointing at the wrong tab.
    const timer = setTimeout(() => setPendingTab(null), 900);
    return () => clearTimeout(timer);
  }, [pending, pathname]);
  const shown = pending ?? pathname;
  // A sideways trackpad swipe is the browser's own back/forward gesture; the
  // page never lets a swipe run off its edge, so it stays where it is.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.documentElement.style.overscrollBehavior = 'none';
    document.body.style.overscrollBehavior = 'none';
    // The ring a keyboard moves round the page is drawn just inside what it is on: outside it, a row that runs to the edge
    // of its list or menu had it cut off on three sides.
    if (document.getElementById('cs-focus-ring')) return;
    const css = document.createElement('style');
    css.id = 'cs-focus-ring';
    css.textContent = '[role]:focus-visible,[tabindex="0"]:focus-visible{outline-offset:-2px}';
    document.head.appendChild(css);
  }, []);
  // Keyboard on a computer: Escape closes a sheet, the left and right arrows step between the four tabs in strip order.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      // Already taken by something over the page (a full-screen photo's own arrows and Escape: ChatPhotoViews).
      if (e.defaultPrevented) return;
      // The tour has the keyboard while it is up.
      if (isTourOpen()) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'Escape' && SHEETS.has(pathname)) { e.preventDefault(); if (!takeEscape()) goBack('/'); return; }
      // Not with a window open over the tab (Profile's menu, a question, the visitors' Join sheet): the page behind it turned (sweep Dec 29).
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && TAB_ORDER.includes(pathname) && !e.metaKey && !e.altKey && !windowOpen()) {
        const next = TAB_ORDER[TAB_ORDER.indexOf(pathname) + (e.key === 'ArrowRight' ? 1 : -1)];
        if (next) { e.preventDefault(); if (next === paths.discuss) askForCommunityMap(); noteTabSwitch(); router.navigate(next); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pathname]);
  // The going-home helpers look at which page is on show (see tabsOnShow in goBack).
  const rootNavigation = useNavigationContainerRef();
  useEffect(() => { setRootNavigation(rootNavigation); return () => setRootNavigation(null); }, [rootNavigation]);
  // The simulator's tap timing (tapTiming, demo builds with EXPO_PUBLIC_SIM_DRIVER only): the router's calls and page changes.
  useEffect(() => (TAP_TIMING ? listenToRouter(rootNavigation as unknown as Parameters<typeof listenToRouter>[0]) : undefined), [rootNavigation]);
  const { currentUserId, currentUser, feedGroups, ready, authResolved, remoteLoaded, snapshotShown, onboardingComplete, termsVersion, healthIsReal, actions, liveSession, isGuest, guestLoaded } = useApp();
  // The website: the browser's tab is named after the page, for someone logged in (browserTabName).
  useEffect(() => nameBrowserTab(TAB_NAMES[pathname] ?? null, !!currentUserId && !isGuest), [pathname, currentUserId, isGuest]);
  // The simulator harness keeps the message banner away until the Mac asks for one ("banner": features/topAlert/simBanner).
  const simBanners = useSimBanners();
  // Apple's bottom bar (A, admins first): its icons drawn from the first moment it is known this person has it (NavBar).
  useNavBarPrepare();
  // Crash reports say which screen they happened on.
  useEffect(() => { setCrashScreen(pathname); }, [pathname]);
  // Alerts: a tap on one opens what it is about. Once someone is signed in
  // and set up, the phone asks (once, ever) whether alerts may be sent, and
  // keeps this phone's push address on the account fresh.
  useEffect(() => listenForPushTaps(goTo), []);
  // Android: the alert channels (Messages, Likes and replies, Reminders) exist from the first launch, before any alert or question.
  useEffect(() => { void setUpNotificationChannels(); }, []);
  // Anyone signed in opens on Find Players, whose map is the page's one slow piece: its engine
  // (and, in a browser, a warm connection to the map's tiles) starts the moment the account is
  // known, whichever way in that was (Oct 21). Fetched once; asking again costs nothing.
  useEffect(() => { if (currentUserId && !isGuest) preloadNearbyMap(); }, [currentUserId, isGuest]);
  const pushAskedFor = useRef<string | null>(null);
  useEffect(() => {
    // Logging out takes this phone's push address off the account, so the
    // next sign-in (the same account too) puts it back.
    if (!currentUserId) { pushAskedFor.current = null; return; }
    // After the age check: a birthday on file, or skipped with "I'm 13 or older" (Oct 17).
    if (!isSupabaseConfigured || !remoteLoaded || !onboardingComplete || !(currentUser?.ageGroup || currentUser?.birthdaySkipped)) return;
    if (pushAskedFor.current === currentUserId) return;
    pushAskedFor.current = currentUserId;
    // With the "why turn on alerts" card on (alertsWhy.ts) the phone does not ask here: the card asks later,
    // at a moment alerts help. Off (today), the phone asks here exactly as before.
    void registerForPush({ ask: !ALERTS_WHY });
    void noteAlertsLaunch();
  }, [currentUserId, remoteLoaded, onboardingComplete, currentUser?.ageGroup, currentUser?.birthdaySkipped]);
  // Back from the phone's Settings with alerts allowed there: they start now (registerIfAllowedNow).
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active' && pushAskedFor.current) void registerIfAllowedNow(); });
    return () => sub.remove();
  }, []);
  // Android: a chat photo taken or chosen just before the phone closed the app
  // (short of memory) is collected, and the app goes back to that chat with it
  // in the tray, once the app has settled on its first page (see pendingPick).
  useEffect(() => {
    if (Platform.OS !== 'android' || !currentUserId || !remoteLoaded || !onboardingComplete) return undefined;
    const t = setTimeout(() => { void recoverChatPick().then((chatId) => { if (chatId) router.push(`/messages/${chatId}`); }); }, 1200);
    return () => clearTimeout(t);
  }, [currentUserId, remoteLoaded, onboardingComplete]);
  // Tennis sessions and (Oct 5) other workouts from a tracker: looked for
  // when the app opens, each time it comes back to the front, and every
  // couple of minutes while it stays open on screen (the look itself is
  // held to once every two minutes for Apple Health, once an hour for WHOOP
  // and the others). It does nothing unless a source has sessions on and its
  // server switch is on (migration 58).
  useEffect(() => {
    if (!isSupabaseConfigured || !currentUserId || !remoteLoaded || !onboardingComplete || !healthIsReal) return;
    void actions.checkForActivities();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void actions.checkForActivities(); });
    return () => sub.remove();
  }, [currentUserId, remoteLoaded, onboardingComplete, healthIsReal]); // eslint-disable-line react-hooks/exhaustive-deps
  // While the app stays open on screen, new rows in Notifications arrive
  // without closing and opening it (Oct 5): a workout just found, WHOOP's own
  // alert, anything else filed meanwhile. One small ask every two minutes
  // and a bit, only while the app is in front. The workouts look on a tick
  // hands over only workouts not handed over yet, and reads your sessions
  // again only when one was.
  useEffect(() => {
    if (!isSupabaseConfigured || !currentUserId || !remoteLoaded || !onboardingComplete) return undefined;
    const tick = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      if (healthIsReal) void actions.checkForActivities(false, true);
      void actions.catchUpNotifications();
    }, LIVE_LOOK_MS);
    return () => clearInterval(tick);
  }, [currentUserId, remoteLoaded, onboardingComplete, healthIsReal]); // eslint-disable-line react-hooks/exhaustive-deps
  // The age check: an account with no birthday on file is asked for one
  // before anything else, wherever it opens. (An answer given on this phone
  // counts too, in case the database's side of the check is not added yet.)
  const [answered, setAnswered] = useState<string | null | undefined>(undefined);
  // Only once the account's own record is in is it known whether its age is on file.
  const accountIn = remoteLoaded && !!currentUser;
  useEffect(() => {
    setAnswered(undefined);
    if (!currentUserId) return;
    let stale = false;
    void (async () => {
      let answer: string | null = await recallAnswered(currentUserId);
      // A birthday given at sign-up and not saved yet: typed on the email
      // form (it rides on the account, which can open before it is saved or
      // only from the email link), or typed before tapping Apple or Google
      // (carried on this phone for a few minutes). It is saved now, the same
      // way the birthday page saves one, so whoever typed it is not asked again.
      if (isSupabaseConfigured && accountIn) {
        const who = await remoteAuth.signedInUser().catch(() => null);
        // A phone that has had an under-13 answer takes no birthday from
        // anywhere: an account with no age goes to the birthday page, which
        // says CourtSide is not available.
        const blocked = await isDeviceBlocked();
        if (!stale && who?.id === currentUserId) {
          // What Apple or Google carried is used up by the first account to open after it.
          const carried = claimCarriedBirthDate({ createdAt: who.createdAt });
          const typed = who.birthDate ?? carried;
          // (An answer only this phone remembers, from a save that did not
          // reach the server, is saved again here too.)
          if (typed && !currentUser?.ageGroup && !blocked) {
            const saved = await actions.confirmBirthDate(typed).catch(() => null);
            if (saved === 'teen' || saved === 'adult') answer = saved;
          }
          // No birthday on the form, "I'm 13 or older" ticked instead (the
          // birthday is optional since Oct 17): noted as a skip, the same as
          // Skip for now on the birthday page, so it is not asked again.
          else if (!typed && who.said13Plus && !currentUser?.ageGroup && !currentUser?.birthdaySkipped && !blocked) {
            const skipped = await actions.skipBirthday().then(() => true, () => false);
            if (skipped) answer = 'skipped';
          }
          // The form's birthday rode on the account only to get here; with the age on file it comes off.
          if (who.birthDate && currentUser?.ageGroup) void remoteAuth.forgetSignUpBirthDate().catch(() => undefined);
        }
      }
      // (A birthday given at sign-up, or the box ticked there, is saved only once the account is in: until then nothing is
      // said, or the page that asks for one flashed by in between. Everyone else's answer is ready before the account is, so
      // that page comes first.)
      if (!accountIn && answer === null && !(await isDeviceBlocked())) {
        const who = await remoteAuth.signedInUser().catch(() => null);
        if (who?.birthDate || who?.said13Plus) return;
      }
      if (!stale) setAnswered(answer);
    })();
    return () => { stale = true; };
  }, [currentUserId, currentUser?.ageGroup, accountIn]);
  // Asked once: a skip ("I'm 13 or older", Oct 17) is remembered on the server
  // (migration 162) and on this phone, and the app goes on without asking again.
  const needsBirthday = isSupabaseConfigured && !!currentUserId && remoteLoaded && !!currentUser && !currentUser.ageGroup
    && !currentUser.birthdaySkipped && answered === null && !['/birthday', '/sign-in', '/guidelines'].includes(pathname);
  // The terms: an account that has not agreed to the current ones — a Google
  // sign-up, one made before sign-up asked, or anyone after the terms change —
  // agrees once before going further. It comes after the age check, so
  // nobody under 13 is asked to agree to anything.
  const needsTerms = isSupabaseConfigured && !!currentUserId && remoteLoaded && termsVersion !== undefined
    && termsVersion !== TERMS_VERSION && !needsBirthday && !['/agree', '/birthday', '/sign-in', '/guidelines'].includes(pathname);
  const { isPhone } = useResponsive();
  const tourOpen = useTourOpen();
  // Which tab the page on show belongs to, as its place in TAB_ORDER. A page
  // that is not a tab's own keeps the tab it was opened from. It starts on
  // none (-1): a real launch passes through the splash and then Community and
  // sets it on the way, so this only shows on a link opened cold (a shared
  // post, say), which was opened from no tab, so no tab is lit (it used to
  // light Feed, which you had never been on).
  const selected = useRef(-1);
  // Whether any page has said which tab it belongs to yet. Until one has (a
  // link opened cold), a Community page with no tab under it (a court, a
  // player's profile, the map, who else was there, your alerts) lights Community, not Home (Oct 5:
  // a court opened from a link lit Feed). Opened from a tab, it keeps that tab.
  const placed = useRef(false);
  // The Tennis profile is Profile's only when it is your own; someone else's keeps the tab it was opened from.
  const { userId: shownUserId } = useGlobalSearchParams<{ userId?: string }>();
  const ownTennisProfile = shown === '/profile-details' && (!shownUserId || shownUserId === currentUserId);
  // A thread is Discussions', which is Discover's on the iPhone with DISCOVER (communityMapLook), the Feed's on the website
  // (DISCUSSIONS_IN_FEED), Community's with either switched back.
  if (shown === paths.index || (DISCUSSIONS_IN_FEED && shown.startsWith('/question/'))) { selected.current = TAB_ORDER.indexOf(paths.index); placed.current = true; }
  else if (shown === paths.discuss || shown.startsWith('/question/')) { selected.current = TAB_ORDER.indexOf(paths.discuss); placed.current = true; }
  // Not Apply to be a coach or Coach memory: reached from Settings (About, Account center) as well as from Coaching, they
  // keep the tab they were opened from, as pages no tab owns do (lit Coaching on Profile's settings pages, sweep Dec 15).
  else if (shown === paths.coaches || shown.startsWith('/coach/') || (shown.startsWith('/coach-') && shown !== '/coach-apply' && shown !== '/coach-memory') || shown === '/ai-coach' || shown === '/booking-done') { selected.current = TAB_ORDER.indexOf(paths.coaches); placed.current = true; }
  else if (shown === paths.profile || ownTennisProfile || ['/settings', '/edit-profile', '/change-handle', '/your-sessions', '/your-days', '/goals', '/tournaments', '/workouts', '/weekly-recap'].includes(shown)) { selected.current = TAB_ORDER.indexOf(paths.profile); placed.current = true; }
  else if (!placed.current && (shown.startsWith('/court/') || shown.startsWith('/user/') || ['/map', '/flyby', '/notifications', '/open-to-hit', '/find-hit', '/hits-near', '/players-near', '/hit-filter', '/free-times', '/hit-note'].includes(shown))) selected.current = TAB_ORDER.indexOf(paths.discuss);
  // Pages with their own bottom controls (a composer, an editor, a thread's
  // message box) run without the phone's floating bar. On a computer the
  // menu sits at the side, out of their way, so it stays, the way
  // Instagram's does behind its Create box. Sign-in, setup and the camera
  // hide it everywhere.
  // The full map (owner, Oct 8: "without the feed community profile etc.") runs without it too:
  // the map fills the screen and its own Back (or the edge swipe) leaves it.
  const phoneOnlyHide = ['/map', '/photo-bank', '/player-photos', '/hits-near', '/group-week', '/team-practice', '/schedule-practice', '/compose', '/edit-post', '/post-photos', '/group-memory', '/ask', '/ask-coach', '/coach-apply', '/pick-location', '/pick-court', '/set-court', '/edit-hit', '/book-lesson', '/lesson', '/lesson-hours', '/add-lesson', '/invite', '/share-app', '/comments', '/session-stats', '/who-played', '/share', '/pick-group', '/find-groups', '/group-form', '/group-invite', '/likes', '/post-menu', '/log-session', '/pick-session', '/pick-photo', '/bank-photo', '/player-photo', '/session-tag', '/hit-request/new', '/court-report', '/court-now', '/map-visibility', '/auto-log-ask', '/open-to-hit', '/hit-filter', '/free-times', '/hit-note', '/wrapped', '/health-share', '/share-session', '/share-card', '/tennis-sheet', '/flyby', '/weekly-recap', '/review-request', '/start-session', '/live-session', '/hit-sheet', '/good-hit', '/head-to-head', '/hit-clock', '/new-session', '/watch-nudge', '/shop-item'].includes(pathname) || pathname === '/messages' || pathname.startsWith('/messages/');
  // The page the phone's bar sits over: the one on show, or, while a page that takes the bar away is
  // up (the Create box and a clip's comments among them, which leave the bar under them), the one it
  // was over. The quiet pill turns dark over a clip only on the Feed itself (TabBarLooks): a page
  // opened from a clip (its player, its court) is a light page, and the bar there is too.
  const barOver = useRef(pathname);
  if (!phoneOnlyHide) barOver.current = pathname;
  // Arriving from the password-reset email is its own calm page, with no app around it yet.
  // (The comments' own address says which clip they are about, for the stage below.)
  const { reset, kind: routeKind, id: routeId, stage: routeStage, from: routeFrom } = useGlobalSearchParams<{ reset?: string; kind?: string; id?: string; stage?: string; from?: string }>();
  const hideEverywhere = ['/sign-in', '/onboarding', '/agree', '/birthday', '/auto-log', '/first-move', '/day-one', '/three', '/need-group', WELCOME_PATH, '/hit'].includes(pathname) || pathname.startsWith('/story/') || (pathname === '/account' && !!reset)
    // A page opened from setup itself (Find friends, the guidelines before I agree): still setup, until its own Back.
    || (!!currentUserId && openedFromSetup());
  // The splash shares Home's address ('/'); only the route's segments tell
  // them apart. The bar waits until the splash has handed over to the app.
  const segments = useSegments() as string[];
  const onSplash = segments.length === 0 || (segments.length === 1 && segments[0] === 'index');
  // The website's loader goes once the first page is whole under it (Nov 12, Instagram-style load; webLoader.web.ts).
  // A guest's first page is whole only with its posts in (Nov 27: with the icon font early, the loader went
  // before them and showed "Loading your clips" for half a second).
  // Nor before the sign-in state is known (sweep Dec 15, round 4): on a shared link, nothing else kept it up meanwhile.
  useDropWebLoader(onSplash || !ready || !authResolved || (isGuest && !guestLoaded));
  // On the comments stage the phone's bar does not pop away: it stays, out of
  // reach of touches, and fades out with the first of the opening (and back
  // in with the last of the closing), following the sheet (see commentStage).
  // It follows from the tap, before the comments' address is even the page's,
  // so it fades from the first frame of the move; then only while those very
  // comments are in front (not a page opened over them, nor other comments),
  // and as the page grows back if the comments went without their own close.
  const stageBar = useStageSelect((s) => (s && s.mode === 'stage' && !s.covered ? `${s.key}|${s.mounted && !s.ending ? 'up' : 'moving'}` : ''));
  const [barKey, barPhase] = stageBar.split('|');
  // The comments and a clip's stats (session-stats) both take the stage.
  const commentsOnStage = STAGE_ROUTES.has(pathname) && routeStage === '1' && stageKeyOf(routeKind === 'hit' ? 'hit' : 'post', routeId ?? '') === barKey;
  const barOnStage = isPhone && !!stageBar && (commentsOnStage || (barPhase === 'moving' && !STAGE_ROUTES.has(pathname)));
  // The bar is cut off at the sheet's top as it rises (navInner holds the bar
  // still inside the cut): the sheet comes up over it, never under it.
  const navFade = useStageMotion('nav', { enabled: barOnStage });
  const navHold = useStageMotion('navInner', { enabled: barOnStage });
  // A browser still lets taps reach the bar's buttons through "none" on the
  // layer around it (they set their own); `inert` takes the whole bar out of
  // reach, and out of a screen reader's, while the comments are over it.
  const navLayer = useRef<HTMLElement | null>(null);
  // While the Create box (the + menu) is up, the phone's bar stays, under the
  // box's dim, rather than going and coming back (owner, Oct 17: "When I click
  // the + and then click out of it, the bottom island disappears and comes
  // back. Either make it not disappear or make the animation significantly
  // better"). Only the box itself: once it moves on to a full page (the photo
  // editor, the post form, the Session sheet) the bar leaves as before.
  const createMenu = useCreateMenuState();
  const createBoxUp = pathname === '/compose' && createMenu !== 'closed';
  // A guest on the website (guest mode, Oct 17) has the same bar: every tab reads, the + asks to join.
  // A friend's group link is an invite with one thing to do (features/three): no tab bar there either.
  // The peek and the join page are their own pages with their own sign-up bar: no tab bar there.
  const guestOwnPage = isGuest && (pathname === '/peek' || pathname === '/join' || /^\/g\/[^/]+\/?$/.test(pathname));
  const barWanted = (!!currentUserId || isGuest) && !hideEverywhere && !onSplash && !guestOwnPage;
  // The check-in zoom's grow (mapGrow): the Community page pushes in toward the full map from the frame you are found, a
  // moment before the full map is the page (on the phone it opens over the push-in part way): the bar goes as it starts.
  const growing = useGrowUnderWay();
  // In a browser, a page leaving with its own move brings the bar back as it starts (barBack: Ask a coach).
  const barBack = useBarBackWith();
  const leavingWithBar = Platform.OS === 'web' && barBack === pathname;
  useEffect(() => { if (barBack && barBack !== pathname) barBackWith(null); }, [barBack, pathname]);
  const showNav = barWanted && (!(isPhone && ((phoneOnlyHide && !leavingWithBar) || growing)) || barOnStage || createBoxUp);
  // In a browser, Ask a coach opened from anywhere but the Coaching tab's box rises from the bottom over the bar's place,
  // like a sheet: the bar goes at once as it starts, never sliding away over it (Dec 15 sweep).
  // (The comments, a clip's numbers, Invite, Flyby, the shop's piece and the like close themselves on Escape, so they are
  // not in SHEETS: named here, or the bar slid away over their own box and buttons as they came up.)
  const risesOverBar = SHEETS.has(pathname) || OWN_SHEETS.has(pathname) || (Platform.OS === 'web' && pathname === '/ask-coach' && !grownFrom(routeFrom));
  useEffect(() => { if (Platform.OS === 'web' && navLayer.current) navLayer.current.inert = barOnStage || !showNav; }, [barOnStage, showNav]);
  // And when a page does take the phone's bar away, it no longer pops: it
  // slips down a little and fades (about a fifth of a second), and comes back
  // the same way. It stays drawn until it has gone. Sign-in, the splash and
  // the other pages that never have it still take it at once.
  const still = useReducedMotion();
  const [barKept, setBarKept] = useState(showNav);
  // Whether the bar has reached its place: from then on its own (React) style says "in place" too,
  // not only the animation thread (Oct 22, owner's iPhone: Community with no tab bar at all, after
  // an open that left the app busy). An iPhone could lose a slide's end value when the app was busy
  // just after it, and the bar then fell back to where its style first said it was: below the edge.
  // Only its style changes; the bar and its glass are never built again.
  const [barSteady, setBarSteady] = useState(showNav);
  const barAway = useSharedValue(showNav ? 0 : 1);
  // Where the bar was last sent (0 in place, 1 away), so a slide is never replayed to where it already is.
  const awayTo = useRef(showNav ? 0 : 1);
  const wantedBefore = useRef(barWanted);
  // Gone: drawn no more, and the next time it comes it starts from below the edge again.
  const barGone = useCallback(() => { setBarKept(false); setBarSteady(false); }, []);
  // Run as the page changes, not after it has drawn: a bar that has just appeared below the edge starts
  // moving on the animation thread right behind it, so even a page that keeps the app busy for a while
  // as it opens (a map being built) never leaves "below the edge" standing there long enough to be
  // copied back as where the bar lives.
  useLayoutEffect(() => {
    const arriving = barWanted && !wantedBefore.current;
    wantedBefore.current = barWanted;
    // First arrival after the splash or sign-in: NavBar's own rise does it, nothing on top.
    if (showNav && arriving) { setBarKept(true); setBarSteady(true); awayTo.current = 0; barAway.value = 0; return; }
    if (showNav) {
      setBarKept(true);
      const slideIn = { duration: 200, easing: Easing.out(Easing.cubic) };
      // Already in place and staying: nothing to slide. Every change of page (each tab tap) replayed a
      // slide to where the bar already was, moving the glass's parent every frame for a fifth of a
      // second under the tab's glide (Oct 25 audit).
      if (barSteady && awayTo.current === 0) return;
      awayTo.current = 0;
      // Already in place (or leaving from there, now coming back): its style says so already.
      if (barSteady) { barAway.value = withTiming(0, slideIn); return; }
      barAway.value = withTiming(0, slideIn, (done) => { if (done) runOnJS(setBarSteady)(true); });
      return;
    }
    awayTo.current = 1;
    if (!barWanted) { barGone(); barAway.value = 1; return; }
    // A sheet rising from the bottom covers the bar's place itself: the bar goes at once, never fading over it.
    if (risesOverBar) { barGone(); barAway.value = 1; return; }
    barAway.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) }, (done) => { if (done) runOnJS(barGone)(); });
  }, [showNav, barWanted, barAway, pathname, barGone, risesOverBar]);
  // Showing, but the slide back never reported that it finished: in place anyway.
  useEffect(() => {
    if (!showNav || barSteady) return undefined;
    const t = setTimeout(() => setBarSteady(true), BAR_SETTLE_MAX_MS);
    return () => clearTimeout(t);
  }, [showNav, barSteady]);
  // Slides only, never fades: the bar is glass, and on an iPhone glass under a fading parent
  // drew see-through and stayed that way (Oct 17, owner: "Why did this bottom thing turn
  // transparent? ... change it back"). It slides all the way below the screen's edge instead.
  // The check-in zoom on the iPhone (v8, zoomV7) slides it away from the move's very first frame, on the UI thread (v7Bar),
  // before the page above has redrawn to say so.
  const barSlide = useAnimatedStyle(() => ({ transform: [{ translateY: still ? 0 : Math.max(barAway.value, v7Bar.value) * 160 }] }));
  const curtainDown = useCurtainDown();
  // A session you started and haven't logged (Oct 6): its bar rides above the tab bar wherever the bar
  // is, never over a sheet, a composer or the live page itself, nor on a clip's comments stage or under the tutorial.
  const liveBarOn = !!liveSession && liveSession.userId === currentUserId && showNav && !barOnStage && !phoneOnlyHide && !SHEETS.has(pathname) && !tourOpen && curtainDown;
  // A hit's clock, on a page without that bar (a chat, the full map): a small tab at the side leads back to it. Never
  // over a page where someone is writing or posting, a sheet, or the clock itself.
  const timerTabOn = !!liveSession?.hitId && liveSession.userId === currentUserId && !liveBarOn && !showNav && !tourOpen && curtainDown
    && !SHEETS.has(pathname) && !OWN_SHEETS.has(pathname) && (!isBusy(pathname) || pathname.startsWith('/messages') || pathname.endsWith('/reel'));
  // As the opening curtain lifts, the page under it settles from a touch large
  // and low into place, on the curtain's own curve (see WarmCurtain), so the
  // logo leaving and the app arriving are one motion. On the phone only: in a
  // browser a transform round the whole app would trap everything that floats
  // over the bar beneath it, and there the curtain's own lift carries it.
  const settleOn = Platform.OS !== 'web';
  const settle = useAnimatedStyle(() => (!settleOn ? {} : {
    transform: [{ translateY: launchSettle.value * 10 }, { scale: 1 + launchSettle.value * 0.03 }],
  }));
  // A page opened while signed out goes to sign-in, not to an empty page. A
  // shared link (a post, a profile, an open hit, a thread, a court, an
  // invite) is the exception: it shows its public look (see publicRoute).
  // On the website a signed-out visitor is a guest instead (guest mode, Oct 17): see below.
  const mustSignIn = ready && authResolved && !currentUserId && !isGuest && !['/', '/index', '/sign-in', '/onboarding', '/birthday'].includes(pathname) && !isPublicPath(pathname);
  // Guest mode (Oct 17, owner: "we still want people to be able to read discussions etc, or even
  // view videos ... it's just when you want to actually do something that requires profile it will
  // make you sign up"): a guest reads anywhere guestAskFor allows; a page that needs a profile
  // (a chat, the map, someone's profile, posting) goes back where they were and asks them to join.
  const landedAt = useRef<string | null>(null);
  const landedSearch = useRef('');
  if (landedAt.current === null && ready && authResolved) {
    landedAt.current = pathname;
    landedSearch.current = addressWords(pathname);
  }
  useEffect(() => {
    if (!isGuest) return undefined;
    const check = () => {
      const what = guestAskFor(pathname, pathname === landedAt.current);
      if (!what) return;
      const r = router as unknown as { canGoBack?: () => boolean };
      // A post's or Instant's ••• menu (its Report row) offers the same no-account way to report as a
      // thread or comment: an email to support naming only that post (found in review, Oct 17).
      const report = pathname === '/post-menu' && routeId ? `${routeKind === 'hit' ? 'hit' : 'post'}:${routeId}` : undefined;
      if (pathname !== landedAt.current && r.canGoBack?.()) { router.back(); openJoinSheet(what, report ? { report } : undefined); return; }
      // Opened from a link: the page they came for is remembered, so signing up or logging in opens it, not the Feed under the ask.
      // (Never an address with no page: they would be taken straight to "This page isn't here".)
      const landed = pathname === landedAt.current && !SETUP_PAGES.test(pathname) && segments[0] !== '+not-found';
      router.replace(HOME);
      // An emailed link that no longer works lands on such a page too (a new password's opens Account center): what is wrong
      // with it is said over the Feed instead (below), not an ask to join.
      if (landed && authErrorKept()) return;
      openJoinSheet(what, report ? { report } : landed ? { target: { href: `${pathname}${landedSearch.current}` } } : undefined);
    };
    // A log out on purpose (Log out, Log out everywhere, Add an account, Delete account) sends you on itself: the page it
    // was tapped on is left alone until that lands (features/guest/leaving), never asked "Join CourtSide to see this".
    const wait = guestCheckWait(pathname);
    if (wait > 0) {
      const t = setTimeout(check, wait);
      return () => clearTimeout(t);
    }
    check();
    return undefined;
  }, [isGuest, pathname]);
  // A link that carried someone's handle or code (courtsidebase.com/?ref=… forwards here, Oct 17)
  // still credits them when this guest signs up, wherever it landed.
  // Opened while logged in, it is not for whoever logs out and joins here next: it goes once the login is sure (one that
  // turns out to have run out leaves a guest, who keeps it).
  useEffect(() => {
    if (!landingRef) return;
    if (isGuest) void rememberReferrer(landingRef);
    else if (!currentUserId || !authResolved) return;
    landingRef = null;
  }, [isGuest, currentUserId, authResolved]);
  // The gates — sign in, birthday, terms — are reached by one replace each,
  // with the app left mounted underneath. Swapping the whole app for a
  // redirect unmounted the navigator; when it came back on the page it had
  // left, the gate fired again, and the two bounced until React gave up.
  // Two links to get in (features/three): a new account sends its link to two friends first, on the website; someone
  // invited may skip. A friend's group link they signed up from opens before it, so they join that group.
  const three = useThree();
  const dayOneComing = useDayOneComing();
  // Asked on every draw, not only once the wait is known: the link is used up before then.
  const linkFirst = groupLinkWaiting(pathname);
  const needsThree = THREE_LOCKS && !!currentUserId && !isGuest && three.waiting === true && !linkFirst && !openWhileWaiting(pathname, feedGroups, three.invited);
  // The phone apps never hold anyone there: once, with Skip, as the app opens (useThreeOnOpen).
  const showsThree = useThreeOnOpen(!mustSignIn && !needsBirthday && !needsTerms && !!currentUserId && !isGuest && onboardingComplete && !onSplash && !dayOneComing && !tourOpen && !linkFirst, three.waiting, pathname, isTabPage(pathname));
  // Everyone in a practice group (Dec 25, features/practiceGroup): off until NEED_GROUP_FROM is set, never in the phone apps.
  const lacksGroup = useNeedsGroup() === true && needGroupOn() && !!currentUserId && !isGuest && three.waiting === false && !linkFirst && !onSplash && !openWithoutGroup(pathname);
  // Setup not done, on one of the tabs (the browser's Back out of setup, a tab's address opened): back to setup, by the very
  // rule the start page goes by. Only the server's own answer counts, never a saved copy, and only over the tabs.
  const needsSetup = segments[0] === '(tabs)' && !!currentUserId && !!currentUser && (remoteLoaded || !isSupabaseConfigured) && !onboardingComplete;
  // The welcome to Groups, once, as the app opens (features/groupsWelcome): after everything that has to be answered, never over a link.
  const welcoming = useGroupsWelcome(!mustSignIn && !needsBirthday && !needsTerms && !needsSetup && !needsThree && !lacksGroup && !!currentUserId && !isGuest && onboardingComplete && three.waiting === false && !linkFirst && !onSplash, pathname);
  const detour = mustSignIn ? '/sign-in' : needsBirthday ? '/birthday' : needsTerms ? '/agree' : needsSetup ? '/onboarding' : needsThree || showsThree ? '/three' : lacksGroup ? '/need-group' : welcoming ? WELCOME_PATH : null;
  // Signed in, with nothing of the account here yet: a page opened from a link or an alert, or reloaded, on a device with no
  // saved copy. Every page would read as empty ("No messages yet", "No sessions yet") about things not read yet, so the wheel
  // stands over it, or "Couldn't load this" with Try again (sweep, Dec 29). Not over sign-up and the pages kept to themselves,
  // the start page (which has its own), a shared link's page or a chat, which ask for their own thing and say how that went,
  // nor Settings and the account pages, where logging out is.
  const accountAway = isSupabaseConfigured && ready && authResolved && !!currentUserId && !remoteLoaded && !snapshotShown && !hideEverywhere && !onSplash && !detour
    && segments[0] !== '(auth)' && !['/settings', '/account', '/accounts', '/help', '/about', '/privacy-center'].includes(pathname) && !isPublicPath(pathname) && !/^\/messages\/(?!new|group)[^/]+$/.test(pathname);
  // Whether two friends are asked for is not known for a moment after setup. A shared link waits for that, or the page that
  // asks would take its place; a few seconds at most, for when it can't be found out.
  const threeUnknown = THREE_LOCKS && !!currentUserId && !isGuest && three.waiting === undefined && !linkFirst;
  const [threeLate, setThreeLate] = useState(false);
  useEffect(() => {
    if (!threeUnknown) { setThreeLate(false); return undefined; }
    const t = setTimeout(() => setThreeLate(true), 8000);
    return () => clearTimeout(t);
  }, [threeUnknown]);
  // Signed up from a shared link: once in, the app opens on what they were looking at.
  useShareLanding({ pathname, held: !!detour || (threeUnknown && !threeLate) });
  // The phone's own "Workout detected" alert (build 15): kept in step with the switches, and its tap opens Log it.
  useWorkoutWatch({ settled: !detour && !onSplash });
  // Court detection (Dec 22): watches the nearest courts again on each open, and looks while open; off until switched on.
  useCourtDetect(!!currentUserId && !isGuest && !detour);
  // "Rate CourtSide" (build 15): the phone's own rating box after a happy moment, only ever on a calm
  // page: past the splash, the gates, the tutorial and the opening curtain, and then only on one of the
  // four tabs or Your sessions. A list of pages it may show on, not of pages it may not: anywhere else
  // (a chat, the AI coach, an answer, edit profile, settings) someone may be mid-message or mid-change.
  const calmPage = !!currentUserId && !detour && !onSplash && !tourOpen && curtainDown && (isTabPage(pathname) || pathname === '/your-sessions');
  useRatePrompt({ calm: calmPage });
  const sentTo = useRef<string | null>(null);
  useEffect(() => {
    if (!detour) { sentTo.current = null; return; }
    if (sentTo.current === detour) return;
    sentTo.current = detour;
    // A friend's link opened with one of these pages still to be answered (the terms changed, two friends not asked yet): kept,
    // and opened once it is (useShareLanding), as a link opened before signing up is. It used to be thrown away.
    // Never in the place of a hit they said they're in for, or this same page kept in another tab while signing up (a group's
    // link joins it then, and this one wouldn't: sweep Dec 29), nor a group already theirs, whose link opens before /three.
    const words = addressWords(pathname);
    if (currentUserId && LINKED_PAGE.test(pathname) && pathname !== '/hit-request/new' && !(detour === '/three' && pathname.startsWith('/g/'))
      && (words || !pathname.startsWith('/court/')) && !joiningLinkWaits(pathname)) void rememberShareTarget(`${pathname}${words}`, undefined, { opened: true });
    router.replace(detour);
  }, [detour]);
  // An emailed link (or Google's login) that didn't go through: said once, wherever it landed. The sign-in page and Account
  // center say it themselves. To a visitor too, with the way to log in: they got the Feed with not a word (sweep Dec 29). Once
  // their page is in: the website's loader stands over it until then.
  useEffect(() => {
    if (!(currentUserId || (isGuest && guestLoaded)) || !curtainDown || onSplash || detour || segments[0] === '(auth)' || pathname === '/account') return;
    const said = authErrorKept();
    if (!said) return;
    forgetAuthError();
    clearAuthErrorAddress();
    if (currentUserId && !authErrorMatters(said)) return;
    showToast({
      title: authErrorWords(said), icon: 'alert-circle-outline', long: true,
      ...(currentUserId ? {} : { body: authErrorNext(said), action: { label: 'Log in', onPress: () => router.push({ pathname: '/sign-in', params: { mode: 'sign-in' } }) } }),
    });
  }, [currentUserId, isGuest, guestLoaded, curtainDown, onSplash, detour, pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  // Setup's answers kept for a reload are one account's: another one logging in here lets them go (setupKept).
  useEffect(() => { if (currentUserId) forgetSetupKept(currentUserId); }, [currentUserId]);
  // The bar's tab taps. Made once and read through a ref (navigate below), so the bar is handed the
  // same thing every time and is drawn again only when what it shows changes (Oct 25 audit).
  const navigateNow = useRef<(name: string, asked?: boolean) => void>(() => undefined);
  const navigation = useMemo(() => ({
    navigate: (name: string) => navigateNow.current(name),
    // A finger down on a tab: a theme just picked catches up on the tab it will show while the
    // finger is still down, as background to the lit tab (drawn first), never in the tap's own
    // redraw (Oct 25 audit: the first tap after a theme change redrew that whole tab before the page moved).
    prepare: (name: string) => {
      const destination = paths[name as keyof typeof paths];
      if (!destination) return;
      requestAnimationFrame(() => { setTimeout(() => { if (destination !== pathnameNow.current) catchUpNow([destination]); }, 0); });
    },
  }), []);
  const pathnameNow = useRef(pathname);
  pathnameNow.current = pathname;
  const barState = useMemo(() => ({ index: selected.current, routes }), [selected.current]); // eslint-disable-line react-hooks/exhaustive-deps
  navigateNow.current = (name, asked = false) => {
    const destination = paths[name as keyof typeof paths];
    if (!destination) return;
    // A half-made form this would close, in front or under other pages, on a computer: its own question first, and its
    // Discard comes back here (useTabLeave).
    if (!asked && !TAB_ORDER.includes(pathname) && askBeforeTab(() => navigateNow.current(name, true))) return;
    if (destination !== pathname) noteTabSwitch();
    // Community opens on its map, from the top, whenever the bar takes you there.
    if (destination === paths.discuss && destination !== pathname) askForCommunityMap();
    // Discover (DISCOVER) opens on Posts whenever the bar takes you there (unless a page just asked for a section).
    if (DISCOVER && destination === paths.index && destination !== pathname && askedSection('/') === undefined) askDiscoverPosts();
    // A theme just picked: the tab this shows, and the one under the page closing, are on it as they show (catchUp).
    if (destination !== pathname) catchUpNow(['active', destination]);
    // Already here: a second tap on the same icon takes the page back to the top.
    if (destination === pathname) { if (!(destination === paths.index && closeFeedWindows())) requestScrollToTop(destination); }
    // From a page pushed on top (settings, edit profile…), go back down to the
    // tab the way the back button would — a pop with its slide, not a jump.
    else if (!Object.values(paths).includes(pathname as (typeof paths)[keyof typeof paths])) {
      const r = router as unknown as { dismissTo?: (href: string) => void; canGoBack?: () => boolean };
      // Going to a different tab than the one this page belongs to (the map,
      // under Community, then Coaching): the page leaves without the Back
      // slide, which would run the opposite way to the tabs' own glide.
      if (Platform.OS !== 'web' && TAB_ORDER.indexOf(destination) !== selected.current) {
        setInstantExit(true);
        // One frame for the stack to take the "no slide" setting before the page is dismissed.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (destination === '/') goHome();
          else if (r.dismissTo) r.dismissTo(destination);
          else router.navigate(destination);
          setTimeout(() => setInstantExit(false), 450);
        }));
        return;
      }
      // Home's address ('/') is also the splash screen's: going there from a
      // page on top replayed the logo and built a second copy of the app,
      // with no bar while the logo was up. goHome closes every page on top,
      // however deep, down to the tabs, and the tabs move across to Home.
      if (destination === '/') goHome();
      else if (r.dismissTo) r.dismissTo(destination);
      else router.navigate(destination);
    }
    else if (destination === '/') goHome();
    else router.navigate(destination);
  };
  const nav = <NavBar state={barState} feedUnder={barOver.current === paths.index} tabsUnder={TAB_ORDER.includes(barOver.current)} navigation={navigation} />;
  return <View style={{ flex: 1, minHeight: 0, backgroundColor: colors.bg, flexDirection: isPhone ? 'column' : 'row' }} {...TAP_TOUCHES} {...SECOND_TAP_TOUCHES}>
    {showNav && !isPhone && nav}
    {/* While the tour is up, TalkBack reads only the tour, not the page under the dim. */}
    <Reanimated.View importantForAccessibility={tourOpen ? 'no-hide-descendants' : 'auto'} style={[{ flex: 1, minWidth: 0, minHeight: 0 }, settle]}>{isGuest && Platform.OS === 'web' && !hideEverywhere && !onSplash && !guestOwnPage ? <GetAppBar /> : null}<RouteTransition>{children}</RouteTransition>{accountAway ? <AccountAway /> : null}{/* The check-in zoom's layer (v7, iPhone admins): over the pages, under the toasts. */}{currentUserId ? <ZoomLayer /> : null}{liveBarOn && !isPhone ? <LiveBar phone={false} /> : null}<ToastLayer /><UploadLayer /></Reanimated.View>
    {(showNav || (barKept && barWanted)) && isPhone ? (
      <Reanimated.View pointerEvents={showNav ? 'box-none' : 'none'} style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, barSlide, barSteady ? BAR_IN_PLACE : null]}>
      <Reanimated.View ref={((node: unknown) => { navLayer.current = node as HTMLElement | null; navFade.ref?.(node); }) as never} pointerEvents={barOnStage || !showNav ? 'none' : 'box-none'} style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, barOnStage && { overflow: 'hidden' }, navFade.style]}>
        <Reanimated.View ref={navHold.ref as never} pointerEvents="box-none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, navHold.style]}>{nav}</Reanimated.View>
      </Reanimated.View>
      </Reanimated.View>
    ) : null}
    {liveBarOn && isPhone ? <LiveBar phone /> : null}
    {timerTabOn ? <TimerTab lower={pathname === '/map'} /> : null}
    {/* A new message drops in at the top, over the bar too; never on the pages the app keeps to themselves. */}
    <MessageBanner enabled={(!SIM_DRIVER || simBanners) && !!currentUserId && !hideEverywhere && !onSplash && !detour} />
    {/* "How was the hit?", once, after a hit you played; only for a set-up account, never on the pages the app keeps to themselves. */}
    <HitFollowUp enabled={!SIM_DRIVER && !!currentUserId && onboardingComplete && (remoteLoaded || !isSupabaseConfigured) && !hideEverywhere && !onSplash && !detour} />
    {/* One clock for a hit, on every phone in it, and "Your hit is logged" when someone else said so. */}
    <HitClock enabled={!SIM_DRIVER && !!currentUserId && onboardingComplete && (remoteLoaded || !isSupabaseConfigured) && !hideEverywhere && !onSplash && !detour} />
    {/* "Show your tennis to friends?", once, for a player who never chose who sees the tennis that logs itself: on the same terms. */}
    <AutoLogAsk enabled={!SIM_DRIVER && !!currentUserId && onboardingComplete && (remoteLoaded || !isSupabaseConfigured) && !hideEverywhere && !onSplash && !detour} />
    {/* The week before the website asks everyone to be in a group: said once a day to anyone who isn't. */}
    <NeedGroupNotice enabled={!SIM_DRIVER && !!currentUserId && !isGuest && three.waiting === false && onboardingComplete && (remoteLoaded || !isSupabaseConfigured) && !hideEverywhere && !onSplash && !detour} />
    {/* "How many days this week?", once a week, for your practice group: on the same terms. */}
    <PracticeDaysAsk enabled={!SIM_DRIVER && !!currentUserId && onboardingComplete && (remoteLoaded || !isSupabaseConfigured) && !hideEverywhere && !onSplash && !detour} />
    {/* "Still playing?", when a live session's clock reaches three hours: the same note, on the same terms. */}
    <StillPlaying enabled={!SIM_DRIVER && !!currentUserId && onboardingComplete && !hideEverywhere && !onSplash && !detour} />
    {/* The splash curtain, from the splash's hand-over until the page the app opens on has drawn (see warmup). */}
    {!curtainDown && !!currentUserId && !hideEverywhere && (onSplash || isStartTab(pathname)) ? <WarmCurtain /> : null}
    {/* The first-run tour: over the bar, so it can light the bar's own buttons. */}
    {currentUserId ? <TourOverlay eligible={showNav && !detour && !onSplash} /> : null}
    {/* "What brings you to CourtSide?", once, after the tour (features/dayOne). */}
    <DayOneStarter enabled={!SIM_DRIVER && !!currentUserId && !isGuest && three.waiting === false && onboardingComplete && (remoteLoaded || !isSupabaseConfigured) && !hideEverywhere && !onSplash && !detour} />
    {/* On its way to a gate (sign-in, birthday, terms): the page underneath is covered for the moment it takes. */}
    {detour ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg }} /> : null}
    {/* The website: "Get CourtSide on your iPhone", once, just after signing up here (R3). Nothing in the phone apps. */}
    {currentUserId && !isGuest ? <PhoneAppWelcome calm={calmPage && !dayOneComing} /> : null}
    {/* Guest mode's one "Join CourtSide to …" ask, over everything, the bar too. */}
    {isGuest ? <JoinSheet /> : null}
    {/* The iPhone Simulator's proof harness (demo builds bundled with EXPO_PUBLIC_SIM_DRIVER only: simDriver). */}
    {SIM_DRIVER ? <SimDriverHost /> : null}
  </View>;
}
