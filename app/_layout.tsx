// First of all, before this open saves anything: what CourtSide had saved here already (a new player
// or not: Match phone starts on only for a new one, src/lib/usedBefore.ts).
import '@/lib/usedBefore';
// Before any animated view is built: the latest animated value always wins (src/lib/animatedValuesStay.ts).
import '@/lib/animatedValuesStay';
// First, before any text is drawn: text follows the phone's size setting, with a ceiling.
import '@/lib/textScale';
import '@/lib/launchSplash';
import React, { useEffect } from 'react';
import { mapScreenOptions } from '@/features/players/mapGrow';
import { clipZoomOn, mapZoomOn, moveInAnimation, movedIn } from '@/features/motion/moveIn';
import { usePauseWhenHidden } from '@/features/feed/pauseWhenHidden';
import { Pressable, Text, View } from 'react-native';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { useInstantExit } from '@/features/navigation/instantExit';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ReducedMotionConfig, ReduceMotion } from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Ionicons from '@expo/vector-icons/Ionicons';
// Each weight from its own folder: the package's front door brings in all
// eighteen Inter files (6 MB in the iPhone app), and only these four are used.
import { useFonts } from '@expo-google-fonts/inter/useFonts';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';

import { AppProvider } from '@/store/AppContext';
import { AppShell } from '@/components/AppShell';
import { GestureRoot } from '@/components/GestureRoot';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { EarlyThemesGate } from '@/theme/EarlyThemesGate';
import { VisitorThemeGate } from '@/theme/VisitorThemeGate';
import { LaunchLookGate } from '@/theme/LaunchLookGate';
import { whiteRootAfterLaunch } from '@/lib/launchLook';
import { Platform } from 'react-native';
import { noteThemedStatusStyle } from '@/lib/statusBarStyle';
import { buttonShape, colors, font, lightColors, radius, spacing } from '@/theme';
import { BrandMark } from '@/components/BrandMark';
import { LaunchFade, LaunchMark, launchGround, useLaunchDark } from '@/components/LaunchMark';
import { NEW_LAUNCH_LIGHT, NEW_SPLASH } from '@/lib/splashLook';
import { installCrashReporting, reportError } from '@/lib/crashReporting';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { SignOutCurtainHost } from '@/components/SignOutCurtain';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { PLAIN_ABOVE, PLAIN_BELOW, PLAIN_MEASURE, plainText } from '@/components/plain/Plain';
import { ConfirmHost } from '@/components/ConfirmHost';
import { PhotoZoomHost } from '@/components/PhotoZoomHost';
import { CourtTimeHost } from '@/components/place/CourtTimeHost';
import { AlertsWhyHost } from '@/components/AlertsWhyHost';
import { arrivingHeight } from '@/components/sheetHandOver';
import { useInstantUpdates } from '@/lib/instantUpdates';
import { stopMusicOnOpen } from '@/lib/stopMusicOnOpen';
import { listenToVolumeKeys } from '@/features/feed/volumeKeys';
// Court detection's background task is defined as the app loads: iOS may wake CourtSide only to run it.
import '@/features/places/courtDetect';

// Any error the app does not catch itself is filed as a crash report.
installCrashReporting();
// iPhone: the person's music stops each time the app opens or comes back to the front, as Instagram's does (owner,
// Nov 30: "Music should stop playing whenever the app is open like Instagram"; src/lib/stopMusicOnOpen.ts).
stopMusicOnOpen();
// The volume buttons turn a muted clip's sound on, as Instagram's do (Dec 20; src/features/feed/volumeKeys.ts).
listenToVolumeKeys();

/**
 * If a screen breaks, this shows in its place instead of a blank or a red
 * error page: the fault is filed as a crash report, and Try again rebuilds
 * the screen.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { void reportError(error, { fatal: true, where: 'screen' }); }, [error]);
  // No boxes: the same words at the left, no mark on top, Try again in ink. A page that states one
  // thing, placed as PlainPage places one (its top a third of the way down the free height): the same headline,
  // margin and button as "Could not load your account", its sibling page. Drawn with plain styles: this page
  // stands in for the whole app, outside the theme's provider. plainText is written in the light palette when
  // the app loads, so its colours are read again here, live: on dark or a dark court the words stay readable.
  if (noBoxes(39)) {
    return (
      <View style={{ flex: 1, paddingHorizontal: spacing.xl, backgroundColor: colors.bg }}>
        <View style={PLAIN_ABOVE} />
        <View style={{ width: '100%', maxWidth: PLAIN_MEASURE, alignSelf: 'center' }}>
          <Text accessibilityRole="header" style={[plainText.titleXl, { color: colors.text }]}>Something went wrong</Text>
          <Text style={[plainText.bodyLg, { color: colors.textMuted }]}>It has been reported, so we can fix it. Nothing you saved is lost.</Text>
          <Pressable accessibilityRole="button" onPress={retry} style={{ marginTop: spacing.xl, alignSelf: 'flex-start', minHeight: buttonShape.height, justifyContent: 'center', paddingHorizontal: spacing.xl, borderRadius: radius.md, ...buttonShape.curve, backgroundColor: colors.text }}>
            <Text style={{ color: colors.bg, fontSize: buttonShape.label, ...font('600') }}>Try again</Text>
          </Pressable>
        </View>
        <View style={PLAIN_BELOW} />
      </View>
    );
  }
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32, backgroundColor: colors.bg }}>
      <BrandMark size={52} />
      <Text style={{ fontSize: 20, ...font('700'), color: colors.text, textAlign: 'center' }}>Something went wrong</Text>
      <Text style={{ fontSize: 15, color: colors.textMuted, textAlign: 'center', maxWidth: 320 }}>It has been reported, so we can fix it. Nothing you saved is lost.</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={{ marginTop: 8, minHeight: buttonShape.height, justifyContent: 'center', paddingHorizontal: 22, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.brand }}>
        <Text style={{ color: colors.brandInk, ...font('700') }}>Try again</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  // A browser tab in the background carries on playing; this stops it.
  usePauseWhenHidden();
  // Fixes reach the iPhone app without a new build.
  useInstantUpdates();
  // Inter ships in the bundle, so on a phone this resolves before the splash
  // has gone; on the website public/index.html already declares both fonts, so
  // it never waits. A font that cannot be had (a dropped connection) never
  // holds the app shut: it opens with the system's letters in its place.
  const [fontsLoaded, fontsFailed] = useFonts({ Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, ...Ionicons.font });
  const fontsReady = fontsLoaded || !!fontsFailed;
  const launchIsDark = useLaunchDark(!fontsReady);
  // While the fonts load, the launch look itself (splash C: the mark and line are drawn shapes, no
  // fonts needed), so the website's loader hands straight over to the same picture, not a blank screen.
  if (!fontsReady) {
    return (
      <View style={[{ flex: 1, backgroundColor: lightColors.bg }, launchGround(launchIsDark)]}>
        <LaunchFade dark={launchIsDark} />
        {NEW_SPLASH ? <LaunchMark ink={lightColors.brand} faint={lightColors.launchLine} dark={launchIsDark} /> : null}
      </View>
    );
  }
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* iPhone: a swipe that takes the finger lets go of the press under it from the first touch (GestureRoot, Nov 29). */}
      <GestureRoot />
      {/* Every phone gets the same motion, Reduce Motion or not (Oct 5, owner; see src/lib/useReducedMotion.ts). */}
      <ReducedMotionConfig mode={ReduceMotion.Never} />
      <ThemeProvider><SafeAreaProvider>
      <AppProvider>
        <ThemedStatusBar/>
        <EarlyThemesGate />
        <VisitorThemeGate />
        {/* The launch screen's look for the next open, saved as the theme changes (Nov 2, src/lib/launchLook.ts; admins first). */}
        <LaunchLookGate />
        <AppShell><RootStack /></AppShell>
        {/* A profile's picture, held: its big copy, over every page and the tab bar (features/profile/photoZoom). */}
        <PhotoZoomHost />
        <SignOutCurtainHost />
        {/* "Why turn on alerts" before the phone's own question (alertsWhy.ts; off until he picks it). Under "are you sure?". */}
        <AlertsWhyHost />
        {/* "How long are you here?" before "I'm playing here" (courtTime.ts): over every sheet, under "are you sure?". */}
        <CourtTimeHost />
        {/* "Delete post?" and the like: the app's own card, last so it sits above every sheet, menu and the tab bar. */}
        <ConfirmHost />
      </AppProvider>
    </SafeAreaProvider></ThemeProvider></GestureHandlerRootView>
  );
}

/**
 * The app's stack of pages, in a part of its own: whether a page leaving
 * slides (instantExit) changes twice on a tab tapped from another tab's page,
 * and asked for in RootLayout it redrew the whole app with it, the app's
 * state and the frame included, both times (Oct 10, owner: "the buttons like
 * the settings. msg notifications, etc respond too slow"). Now only the stack
 * is drawn again.
 */
function RootStack() {
  const desktop = isDesktopBrowser();
  const instantExit = useInstantExit();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        // A tab tapped from a page that belongs to another tab: the page just goes (see instantExit).
        animation: instantExit ? 'none' : 'slide_from_right',
      }}
    >
      {/* Splash and sign-in fade; the app opens behind a curtain that is
          the splash again, so it cuts straight in — a fade between two
          identical screens only ever reads as a flicker. Pages opened
          from inside the app slide. */}
      <Stack.Screen name="index" options={{ animation: 'fade' }} />
      <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
      <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
      {/* The full map: slides in as any page, except when the Community card grows into it (the check-in zoom, mapGrow),
          or moves in from it (Apple's zoom, features/motion/moveIn: the stack's own push, which the zoom takes over; a
          quick fade on an iPhone without it; a tab tapped from it: gone at once, as every page). */}
      <Stack.Screen name="map" options={({ route }) => (movedIn(route.params) ? { animation: moveInAnimation(instantExit, mapZoomOn()) } : mapScreenOptions(route.params))} />
      {/* A clip card's full-screen reel: moves in from the card (Apple's zoom, moveIn) when its switch is on; as any page
          otherwise. A tab tapped from it after it moved in: iOS still runs its own close for a page opened with the zoom,
          whatever the stack's animation says (app/reel.tsx). */}
      <Stack.Screen name="reel" options={({ route }) => ({ animation: moveInAnimation(instantExit, movedIn(route.params) && clipZoomOn()) })} />
      {/* Edit Profile always slides away to the right, however you leave it (Oct 5, owner: it sometimes just vanished
          when a tab was tapped, and slid when Back or Save was used). */}
      <Stack.Screen name="edit-profile" options={{ animation: 'slide_from_right' }} />
      {/* Every see-through sheet below (transparentModal) is also listed in SEE_THROUGH in src/lib/goBack.ts, so the Feed keeps the bottom bar as it was under it. */}
      {/* The Create box brings its own entrance and dim (see compose.tsx), so its page comes at once: a fade of the page on top
          of them only made the box late. Opened straight on a form, the page just fades. A sheet handing over to a
          session's "Log it" page (the Session sheet, Oct 16) has its dim and surface up already, so then the page shows at
          once and the sheet growing into it is the whole motion (sheetHandOver); a fade there would dip it. */}
      <Stack.Screen name="compose" options={({ route }) => ({ presentation: 'transparentModal', animation: arrivingHeight() || !Object.keys(route.params ?? {}).length ? 'none' : 'fade', contentStyle: { backgroundColor: 'transparent' } })} />
      <Stack.Screen name="ask" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="comments" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* A session's stats: the comments' stage from a clip's pill, the plain sheet from a post (session-stats.tsx). */}
      <Stack.Screen name="session-stats" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* "Who you played", from the composer of a session's post: a sheet over it. */}
      <Stack.Screen name="who-played" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* A piece in the Shop, over the Shop page: its picture, colours and Buy (Dec 17). */}
      <Stack.Screen name="shop-item" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* "Share health data" → Choose, from the composer of a session's post: a sheet over it. */}
      <Stack.Screen name="health-share" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="post-menu" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="invite" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="share-app" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="log-session" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="session-tag" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="court-report" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="court-now" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* Start a session (where and what, then Start) and the live session's own page, its clock big: sheets over the page they came from (DragSheet). */}
      <Stack.Screen name="start-session" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* The Session sheet (+ → Session: your week, Start, what to log): a sheet over the page the Create box was opened on (DragSheet). */}
      <Stack.Screen name="new-session" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="live-session" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="hit-sheet" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="good-hit" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="hit-clock" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="head-to-head" options={{ animation: 'fade', gestureEnabled: false }} />
      {/* "Let your watch log it", before a session page for a player with no watch connected (features/activity/sessionNudge):
          a whole page that fades in, as setup's pages do. No swipe back: on an iPhone Apple's Health sheet comes next, and
          nothing may close the page before it (Apple 5.1.1(iv)); elsewhere its Not now is the way on. */}
      <Stack.Screen name="watch-nudge" options={{ animation: 'fade', gestureEnabled: false }} />
      {/* Flyby's list, "At Alder Park today" (migration 130): a sheet over the page it came from (DragSheet). */}
      <Stack.Screen name="flyby" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="map-visibility" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* "Show your tennis to friends?", asked once (features/activity/autoLogAsk): the map's small card, over the page it came up on. */}
      <Stack.Screen name="auto-log-ask" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* Holding your own ring in Community's Open to hit row: until when, and how far (DragSheet). */}
      <Stack.Screen name="hit-note" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="hit-filter" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="open-to-hit" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* The Tennis profile's small sheets: an injury or limit, a goal, every achievement (DragSheet). */}
      <Stack.Screen name="tennis-sheet" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* "Ask for a review" on something of yours taken down: a small sheet over it (DragSheet). */}
      <Stack.Screen name="review-request" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="hit-request/new" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="edit-post" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen
        name="share"
        options={{
          presentation: 'transparentModal',
          // The sheet brings its own rise (DragSheet); a screen slide as well made it rise twice.
          animation: 'none',
          contentStyle: { backgroundColor: 'transparent' },
        }}
      />
      {/* "Add to a group" from a profile or the map: a sheet that brings its own rise (DragSheet). */}
      <Stack.Screen name="pick-group" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* The Feed's "+": find a group to join, or start one; a sheet over the feed (DragSheet). */}
      <Stack.Screen name="find-groups" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* "Start a group" (three steps) and a group's "Edit": a tall sheet over the feed, the Groups list or the group's page (DragSheet). */}
      <Stack.Screen name="group-form" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* "Invite" on a group's page or its empty feed: the link and people you follow, a sheet (DragSheet). */}
      <Stack.Screen name="group-invite" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* "Send a court" from a chat: a sheet over the chat, so the chat (and its message bar) never moves under it. */}
      <Stack.Screen name="pick-court" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="set-court" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="edit-hit" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* "Add session stats" from a new Post or Clip: a sheet over the post, with its own rise (DragSheet). */}
      <Stack.Screen name="pick-session" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="pick-photo" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="bank-photo" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="player-photo" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* The question page grows out of the Coaching tab's box itself (see ask-coach), so no stock animation. */}
      <Stack.Screen name="ask-coach" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      {/* On a computer, New message is a box over the inbox (Instagram's way); on a phone it is a page. */}
      {desktop ? <Stack.Screen name="messages/new" options={{ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }} /> : null}
      <Stack.Screen name="pick-location" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="story/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      {/* Its own Back goes one step; a swipe from the edge would close the whole first page for good. */}
      <Stack.Screen name="day-one" options={{ gestureEnabled: false }} />
      <Stack.Screen name="group-memory" options={{ animation: 'fade', contentStyle: { backgroundColor: '#000' } }} />
      <Stack.Screen name="hit" options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: '#000' } }} />
      {/* A post's photos after it is up (Add photos on your own post, Edit's photos): the New post page's dark steps, full screen. */}
      <Stack.Screen name="post-photos" options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: '#000' } }} />
    </Stack>
  );
}

/**
 * The status bar's icons follow the page: light on the dark pages (Night and,
 * from Oct 5, New York's navy, where dark icons were lost), dark elsewhere.
 * On Android the window behind the app takes the theme's ground too, so
 * nothing cream shows round the edges in a dark theme.
 */
function ThemedStatusBar() {
  const { dark, theme } = useTheme();
  const style = dark ? 'light' : 'dark';
  noteThemedStatusStyle(style);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    // Loaded here, on Android only, never at the top of the file: iPhone
    // builds 7 to 11 share this update channel but were made before
    // expo-system-ui was installed, and loading it there would stop them at
    // launch. Every Android build has it.
    try {
      const SystemUI = require('expo-system-ui') as typeof import('expo-system-ui');
      void SystemUI.setBackgroundColorAsync(colors.bg).catch(() => undefined);
    } catch {
      // Not in this build: the window keeps its launch colour.
    }
  }, [theme]);
  useEffect(() => {
    // iPhone builds with the green launch look (Nov 27): the root behind the app is the launch screen's
    // dark green (app.config.js backgroundColor) only for the launch; once the app is up it goes back to
    // white, as it always was, so nothing after the launch changes. Through the app's own module, not
    // expo-system-ui: that saves the colour and would paint the root white at every later launch.
    if (Platform.OS !== 'ios' || !NEW_LAUNCH_LIGHT) return;
    whiteRootAfterLaunch();
  }, []);
  // Animated: on a theme change the icons fade across with the page rather than flipping (iOS).
  return <StatusBar style={style} animated />;
}
