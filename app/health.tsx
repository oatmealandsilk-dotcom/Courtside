import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Reanimated, { LayoutAnimationConfig, LinearTransition } from 'react-native-reanimated';
import { goBack } from '@/lib/goBack';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { FoldChevron } from '@/components/ui/FoldChevron';
import { CourtSpinner } from '@/components/CourtSpinner';
import { Tappable } from '@/components/Tappable';
import { Fold } from '@/components/ui/Fold';
import { GlideHeight } from '@/components/ui/GlideHeight';
import * as haptics from '@/lib/haptics';
import { StillComing } from '@/components/StillComing';
import { InkButton } from '@/components/plain/Plain';
import { Screen } from '@/components/ui';
import { useBarInset } from '@/features/navigation/barInset';
import { LAYOUT } from '@/lib/useResponsive';
import { appleHealthAvailable, inExpoGo } from '@/features/health/appleHealth';
import { FoodSection } from '@/features/health/FoodSection';
import { HealthNumbers } from '@/features/health/HealthNumbers';
import { alertsAllowed } from '@/features/health/workoutWatch';
import { isDemo, knownTennisFlags } from '@/features/activity/flags';
import { useTennisFlags } from '@/features/activity/useTennisFlags';
import { WHOOP_WORKOUTS_ASK, WORKOUTS_ASK, askWithSharing } from '@/features/activity/workouts';
import { consentLine, onConnect, savesOnConnect, shownTo } from '@/features/activity/autoLogSharing';
import { trackerPostsGo } from '@/features/activity/autoPostsGo';
import { isTracker, useTrackerStatus } from '@/features/activity/trackers';
import { WATCH_TIP, useWatchTip } from '@/features/activity/watchTip';
import { WORKOUT_STEPS, WORKOUT_WATCH, reconnectLine, useHealthPageHelp } from '@/features/activity/trackerHelp';
import { useMonthLook } from '@/features/players/month/monthLook';
import { confirm } from '@/lib/confirm';
import { withCatalog } from '@/lib/integrations';
import { agoInWords } from '@/lib/format';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useAiCoachOn } from '@/features/aiCoach/switch';
import type { Integration, User } from '@/data/types';
import { PaneFade } from '@/components/PickEase';
import { openLegal } from '@/lib/legal';
import { buttonShape, font, colors, radius, spacing, typography } from '@/theme';

/** What each source is, in a line, and how it connects. */
const ABOUT: Partial<Record<Integration['provider'], { icon: keyof typeof Ionicons.glyphMap; line: string; how: string }>> = {
  'apple-health': { icon: 'heart-outline', line: 'Sleep, HRV, resting heart rate, steps, active energy, food.', how: 'Reads the Health app on this phone.' },
  whoop: { icon: 'pulse-outline', line: 'Recovery, strain, HRV, resting heart rate, sleep.', how: 'Logs in to WHOOP once; then it syncs on its own.' },
  // Tennis sessions only, through the server's trackers function (migration 69). Fitbit signs in with Google since Oct 10 (Google's Health API).
  fitbit: { icon: 'watch-outline', line: 'Your tennis and heart rate, with your Google login.', how: 'Log in once with the Google account your Fitbit uses. Tennis you record shows up here.' },
  oura: { icon: 'ellipse-outline', line: 'Your tennis and heart rate.', how: 'Log in to Oura once. Tennis it records shows up here.' },
  polar: { icon: 'stopwatch-outline', line: 'Your tennis and heart rate.', how: 'Log in to Polar Flow once. Tennis you record shows up here.' },
  garmin: {
    icon: 'navigate-outline',
    line: 'Tennis activities and their heart rate.',
    how: Platform.OS === 'ios'
      ? 'In Garmin Connect: Settings → Connected Apps → Apple Health, turn on Workouts. Its tennis then comes in with Apple Watch.'
      : 'On iPhone, it comes in through Apple Health.',
  },
  cronometer: { icon: 'nutrition-outline', line: 'Calories, protein, carbs, fat.', how: appleHealthAvailable() ? 'Through Apple Health: in Cronometer, turn on sharing with Health.' : 'Reads the export file Cronometer gives you (Settings → Data → Export).' },
  myfitnesspal: { icon: 'restaurant-outline', line: 'Calories, protein, carbs, fat.', how: appleHealthAvailable() ? 'Through Apple Health: in MyFitnessPal, Settings → Sharing & Privacy → Apple Health.' : 'Reads MyFitnessPal\'s export file (Premium → Export data).' },
};

/**
 * Garmin connected directly (migration 258, docs/garmin-setup.md): once Garmin has approved CourtSide, its keys are in
 * the server's secrets and 'flag:tennis-garmin' is on for this person, Garmin is a tracker like Polar: Connect signs in
 * to Garmin Connect, and Garmin itself sends each tennis activity to the server (the garmin function). Until then the
 * row stays as it was: through Apple Health on an iPhone.
 */
const GARMIN_DIRECT = { icon: 'navigate-outline' as const, line: 'Tennis activities and their heart rate.', how: 'Log in to Garmin Connect once. Tennis you record on your Garmin shows up here.' };

/** "5 hours ago", "just now", "Sep 21": when a source last synced, for "Synced 5 hours ago." */
function syncedWhen(iso: string): string {
  const words = agoInWords(iso);
  return words === 'Just now' ? 'just now' : words;
}

/** The name a row shows, where it differs from the source's own label. */
const NAME: Partial<Record<Integration['provider'], string>> = { 'apple-health': 'Apple Watch' };
/** The trackers list, in this order; everything else (food) goes below it. */
const TRACKER_ROWS: Integration['provider'][] = ['whoop', 'apple-health', 'fitbit', 'oura', 'polar', 'garmin'];

/** Connect opens this one's own sign-in, which explains itself: its row needs only what it reads. */
const SIGNS_IN = new Set<Integration['provider']>(['whoop', 'fitbit', 'oura', 'polar']);

/** Apple Health and WHOOP once every workout is switched on for them on the server (migrations 107 and 135; owner, Oct 5). */
const ABOUT_WORKOUTS: Partial<Record<Integration['provider'], { line: string; how: string }>> = {
  'apple-health': {
    line: 'Through Apple Health: your workouts (tennis, runs, rides, the gym and more) and their heart rate, plus sleep, HRV, resting heart rate, steps, food.',
    how: 'Reads the Health app on this phone. Record a workout on your Apple Watch or iPhone; CourtSide picks it up when you open the app.',
  },
  whoop: {
    line: 'Your workouts (tennis, runs, rides, the gym and more), recovery, strain, HRV, sleep.',
    how: 'Log in to WHOOP once. A workout it records arrives as an alert, usually within an hour; the past week’s show up in Notifications.',
  },
};

/** The same two, once tennis sessions are switched on for them on the server (migration 58). */
const ABOUT_TENNIS: Partial<Record<Integration['provider'], { line: string; how: string }>> = {
  'apple-health': { line: 'Through Apple Health: tennis workouts and their heart rate, plus sleep, HRV, resting heart rate, steps, food.', how: 'Reads the Health app on this phone. Start a Tennis workout on your Apple Watch; CourtSide picks it up when you open the app.' },
  whoop: { line: 'Tennis sessions, recovery, strain, HRV, sleep.', how: 'Log in to WHOOP once. A tennis session it records arrives as an alert, usually within an hour.' },
};

/**
 * On an iPhone with Apple Health, the Food card above the list connects
 * Cronometer and MyFitnessPal (through Health), so their own rows would only
 * repeat it. One already connected keeps its row, so it can still be synced
 * or disconnected. Elsewhere the rows stay: they import the apps' export files.
 */
const foodCardCovers = (i: Integration) => (i.provider === 'cronometer' || i.provider === 'myfitnesspal') && !i.connected && appleHealthAvailable();

/**
 * Where the coach's numbers come from. Three sources, each a row: what it
 * gives, whether it is connected, and one button that does the real thing —
 * Apple Health asks the phone, WHOOP opens its sign-in, Cronometer takes a file.
 */
export default function Health() {
  const styles = useThemedStyles(styleDefinitions);
  const monthLook = useMonthLook();
  const barInset = useBarInset();
  const scroller = useRef<ScrollView | null>(null);
  const trackersY = useRef(0);
  const { healthHistory, actions, currentUserId, currentUser, ready, healthIsReal, autoLogSharing, prefs, integrations: held } = useApp();
  // Your numbers and trackers come down by their own request, after the rest of the account. Until it has answered (or
  // 6 seconds have passed: it may never), the wheel: the page used to say "Connect a tracker", then push it all down 500 px.
  const answered = ready && (!currentUserId || isDemo(currentUserId) || !!healthIsReal);
  const [waitedOut, setWaitedOut] = useState(false);
  useEffect(() => {
    if (answered) return undefined;
    const t = setTimeout(() => setWaitedOut(true), 6000);
    return () => clearTimeout(t);
  }, [answered]);
  // Who sees the tennis that logs itself (migration 193), said before a source connects. Apple Health's sheet never
  // chooses it (Apple's 5.1.3: not chosen yet, "only you until you choose", asked on "Tennis logged" or in Settings);
  // WHOOP's says friends will see them, and its Turn on saves that when nothing was chosen.
  const seenBy = shownTo(autoLogSharing, null, currentUser);
  const sharing = consentLine(seenBy, currentUser, autoLogSharing);
  const sharingApple = consentLine(onConnect(autoLogSharing, 'apple-health', currentUser), currentUser, autoLogSharing);
  const sharingWhoop = consentLine(onConnect(autoLogSharing, 'whoop', currentUser), currentUser, autoLogSharing);
  // Every source always has a row: the catalog, with this account's connections laid over it.
  const integrations = withCatalog(held);
  // Food apps the Food card does not already cover (see foodCardCovers).
  const foodRows = integrations.filter((i) => !TRACKER_ROWS.includes(i.provider) && ABOUT[i.provider] && !foodCardCovers(i));
  const [busy, setBusy] = useState<string | null>(null);
  // Which step is working, so the "every workout" pill can say so itself.
  const [step, setStep] = useState<string | null>(null);
  // The connected source whose options are showing.
  const [openRow, setOpenRow] = useState<string | null>(null);
  const connected = integrations.filter((i) => i.connected).length;
  // Tennis sessions, per source, once the server's switch for it is on. Off, this page is as it always was.
  const flags = useTennisFlags();
  // The coach is only mentioned once it is switched on: nothing here promises a feature nobody can find (App Review 2.1).
  const coachOn = useAiCoachOn() === true;
  const tennisOn = (provider: Integration['provider']) => (provider === 'apple-health' ? flags.apple || flags.workoutsApple
    : provider === 'whoop' ? flags.whoop || flags.workoutsWhoop : isTracker(provider) ? flags[provider] : false);
  // Apple Health and WHOOP can read every workout, not only tennis (migrations 107 and 135): their words say so.
  const workouts = (provider: Integration['provider']) => (provider === 'apple-health' && flags.workoutsApple) || (provider === 'whoop' && flags.workoutsWhoop);
  // Every workout is its own yes: someone who turned on tennis sessions only still has tennis only.
  const allOn = (i: Integration) => workouts(i.provider) && !!i.readsAllWorkouts;
  /** What turning on (or off) means for this row: "tennis sessions", or "workouts" (every workout: what Connect turns on, too). */
  const what = (i: Integration) => (workouts(i.provider) && (!i.connected || !i.readsWorkouts || i.readsAllWorkouts) ? 'workouts' : 'tennis sessions');
  // Fitbit, Oura and Polar: open once the server has their keys and their switch is on.
  const trackers = useTrackerStatus();
  // "Start a Tennis workout on your Apple Watch and it logs itself" (or Fitbit's): under its row until a tennis session comes in.
  const watchTip = useWatchTip();
  // Apple Health connected for days, its other numbers in, never a workout: Workouts is most likely off for CourtSide, so
  // the exact steps go under its row. A tracker that stopped sending sessions: Reconnect under its row. Where the
  // tracker reminders and their phone alert lead (features/activity/trackerHelp, migration 248).
  const pageHelp = useHealthPageHelp();
  const workoutsOff = { off: pageHelp.workouts, fitbitToo: pageHelp.fitbitToo };
  const open = (provider: Integration['provider']) => !isTracker(provider) || (trackers[provider] && flags[provider]);
  const apple = integrations.find((i) => i.provider === 'apple-health');
  // Garmin's own sign-in is open for this person (or already connected through it): a tracker row like Polar's (GARMIN_DIRECT).
  const garminDirect = open('garmin') || !!integrations.find((i) => i.provider === 'garmin')?.connected;
  // The phone's own "Workout detected" alert (from build 15, features/health/workoutWatch): the card
  // says so only when it will come (this build has it, Settings' alert switch is on, and the phone allows alerts).
  const pushActivity = prefs.pushActivity;
  const [alertsOn, setAlertsOn] = useState(false);
  useEffect(() => {
    let stale = false;
    if (!pushActivity) setAlertsOn(false);
    else void alertsAllowed().then((ok) => { if (!stale) setAlertsOn(ok); });
    return () => { stale = true; };
  }, [pushActivity]);
  /*
   * Only what works is listed (Oct 4, owner: Apple must see nothing half-built
   * at review): a tracker the server is not set up for has no row at all,
   * where it used to show "Coming soon". One already connected keeps its row,
   * so it can still be synced or disconnected. Garmin, until its own sign-in
   * is open (garminDirect): its tennis comes in through Apple Health's
   * workouts, so it shows on an iPhone once those are on (flag:tennis-apple).
   */
  // Android (Oct 5): Apple Health lives on iPhones only, so its row shows there only once
  // connected on an iPhone, and says so (no dead Connect, no Sync that does nothing).
  const shown = (i: Integration) => (i.provider === 'garmin' && !garminDirect ? Platform.OS === 'ios' && flags.apple
    : i.provider === 'apple-health' && Platform.OS === 'android' ? i.connected
    : i.connected || open(i.provider));
  const trackerRows = TRACKER_ROWS.map((p) => integrations.find((i) => i.provider === p)).filter((i): i is Integration => !!i && !!ABOUT[i.provider] && shown(i));
  // The footer names only the trackers listed, WHOOP first: "WHOOP, Fitbit or Polar".
  const removers = ['WHOOP', ...trackerRows.filter((i) => isTracker(i.provider) && (i.provider !== 'garmin' || garminDirect)).map((i) => i.label)];
  const removersText = removers.length > 1 ? `${removers.slice(0, -1).join(', ')} or ${removers[removers.length - 1]}` : removers[0];

  const run = async (provider: Integration['provider'], what: 'toggle' | 'sync' | 'tennis' | 'tennis-off' | 'workouts', told = false) => {
    setBusy(provider);
    setStep(what);
    try {
      // Workouts are asked for only when this screen has said so (Apple Health's explanation, or WHOOP's own sign-in);
      // every workout only when what it said was "workouts" (Apple Health's or WHOOP's row, or its own ask).
      if (what === 'toggle') await actions.toggleIntegration(provider, { tennis: tennisOn(provider), workouts: workouts(provider) });
      else if (what === 'sync') {
        // A long look (a month of sessions) can outlast the wait: after 20 s the button lets go and says
        // where the sessions will land; the sync carries on in the background (Oct 24, Trishiv's spun on).
        const slow = await Promise.race([actions.syncHealth(provider).then(() => false), new Promise<boolean>((done) => setTimeout(() => done(true), 20_000))]);
        if (slow) showToast({ title: 'Still syncing', body: 'New sessions show up in To do in a minute.', icon: 'time-outline' });
      }
      else if (what === 'workouts') { if (provider === 'apple-health' || provider === 'whoop') await actions.turnOnTennis(provider, { workouts: true }); }
      else if (provider === 'apple-health' || provider === 'whoop' || isTracker(provider)) await (what === 'tennis' ? actions.turnOnTennis(provider, { workouts: workouts(provider) }) : actions.turnOffTennis(provider));
      // Turned on after being told friends will see the tennis that logs itself (WHOOP only): a choice never made is saved as that.
      if (told && savesOnConnect(autoLogSharing, provider)) void actions.setAutoLogSharing('mutuals');
    } catch (err) {
      // What failed, in its own words: a failed Sync never says "Could not connect".
      const was = integrations.find((i) => i.provider === provider)?.connected;
      const title = what === 'sync' ? 'Couldn’t sync'
        : what === 'tennis-off' ? 'Couldn’t turn that off'
        : what === 'tennis' || what === 'workouts' ? 'Couldn’t turn that on'
        : was ? 'Couldn’t disconnect' : 'Couldn’t connect';
      showToast({ title, body: err instanceof Error ? err.message : 'Try again in a moment.', icon: 'alert-circle-outline' });
    } finally {
      setBusy(null);
      setStep(null);
    }
  };

  // Apple Health's own permission sheet comes next, so CourtSide says why first.
  // 'workouts': someone with tennis sessions on, saying yes to every workout as well.
  // On an iPhone or iPad (Apple's 5.1.1(iv), build 22 review, Nov 12) no card comes between the tap and Apple's sheet:
  // a card with Cancel before it is a message that can be closed. The row's own words say what it reads, and Apple's
  // sheet lists each kind of data. Elsewhere (the demo in a browser) the card is as it was.
  const askApple = (next: 'toggle' | 'tennis' | 'workouts') => (Platform.OS === 'ios' ? void run('apple-health', next) : confirm(flags.workoutsApple ? {
    ...askWithSharing(WORKOUTS_ASK, sharingApple),
    confirmLabel: 'Continue',
    onConfirm: () => run('apple-health', next),
  } : {
    ...askWithSharing({
      title: 'Tennis sessions from Apple Health',
      message: 'CourtSide reads your Tennis workouts and your heart rate during them, so you can log and post them, plus sleep, HRV, resting heart rate, steps, active energy and food (calories, protein, carbs, fat) for your Health page.',
    }, sharingApple),
    confirmLabel: 'Continue',
    onConfirm: () => run('apple-health', next),
  }));

  // WHOOP, with tennis sessions on, saying yes to every workout as well: its own yes, though WHOOP already shares them.
  const askWhoop = () => confirm({ ...askWithSharing(WHOOP_WORKOUTS_ASK, sharingWhoop), confirmLabel: 'Turn on', onConfirm: () => run('whoop', 'workouts', true) });

  // Once WHOOP's switch is on, disconnecting it also removes what it sent (the server does), so ask first.
  // Fitbit, Oura and Polar always remove their tennis sessions on disconnect. The posts made of the sessions that logged
  // themselves go with them, and the question says how many (autoPostsGo).
  const disconnect = (provider: Integration['provider']) => (isTracker(provider)
    ? confirm({
      title: `Disconnect ${integrations.find((i) => i.provider === provider)?.label ?? 'this tracker'}?`,
      message: `Its tennis sessions are removed from CourtSide. Sessions you already logged stay.${trackerPostsGo(provider)}`,
      confirmLabel: 'Disconnect',
      destructive: true,
      onConfirm: () => run(provider, 'toggle'),
    })
    : provider === 'whoop'
    ? confirm({
      title: 'Disconnect WHOOP?',
      // With its switches off the server keeps the numbers it has; not heard about them yet, it says what may go (sweep Dec 30: it asked nothing then).
      message: !(flags.whoop || flags.workoutsWhoop) ? `Nothing new comes from it until you connect it again. The numbers it already sent ${knownTennisFlags(currentUserId) ? 'stay' : 'may be removed'}.` : `Its numbers and ${integrations.find((i) => i.provider === 'whoop')?.readsAllWorkouts && flags.workoutsWhoop ? 'workouts' : 'tennis sessions'} are removed from CourtSide. Connecting again brings back only the last week.${trackerPostsGo('whoop')}`,
      confirmLabel: 'Disconnect',
      destructive: true,
      onConfirm: () => run('whoop', 'toggle'),
    })
    : run(provider, 'toggle'));

  const row = (i: Integration, index: number) => {
    const base = i.provider === 'garmin' && garminDirect ? GARMIN_DIRECT : ABOUT[i.provider];
    if (!base) return null;
    const tennis = tennisOn(i.provider);
    const about = tennis ? { ...base, ...(what(i) === 'workouts' ? ABOUT_WORKOUTS[i.provider] : ABOUT_TENNIS[i.provider]) } : base;
    const loading = busy === i.provider;
    const needsBuild = i.provider === 'apple-health' && Platform.OS === 'ios' && !appleHealthAvailable();
    const wrongPhone = i.provider === 'apple-health' && Platform.OS !== 'ios';
    const blocked = needsBuild || wrongPhone;
    // Garmin without its own sign-in (not open yet, garminDirect): on an iPhone its workouts arrive through Apple Health.
    const garmin = i.provider === 'garmin' && !garminDirect;
    const viaHealth = garmin && Platform.OS === 'ios';
    const linked = garmin ? viaHealth && !!apple?.connected && !!apple.readsWorkouts : i.connected;
    // A tracker is connected for its tennis sessions, so "on" needs no card of its own; only "off" (its sign-in ran out) does.
    const tennisCard = i.connected && tennis && !(isTracker(i.provider) && i.readsWorkouts);
    // Tennis sessions on, every workout not yet (they agreed to tennis only): offered, never switched on for them.
    const offer = tennisCard && !!i.readsWorkouts && workouts(i.provider) && !i.readsAllWorkouts && !blocked;
    const offerBusy = loading && step === 'workouts';
    // On an iPhone or iPad, a button here that brings Apple's Health sheet next says "Continue" (Apple 5.1.1(iv), Nov 20),
    // as the Food card's does: Connect on Apple Health (and on Cronometer or MyFitnessPal, read through it), and Turn on.
    const appleSheet = Platform.OS === 'ios' && appleHealthAvailable() && (i.provider === 'apple-health' || i.provider === 'cronometer' || i.provider === 'myfitnesspal');
    // Not sending sessions (its sign-in ran out, or silent for days): Reconnect under it, in the Turn on pill's place.
    const reconnectHere = i.connected && pageHelp.reconnect === i.provider;
    const appleHere = appleSheet && i.provider === 'apple-health';
    // Its state in one line under its name: "Synced 5 hours ago · Tennis on".
    const state = wrongPhone && Platform.OS === 'android' ? 'Connected on your iPhone. It syncs from there.'
      : [i.lastSyncedAt ? `Synced ${syncedWhen(i.lastSyncedAt)}` : 'Connected', tennis && i.readsWorkouts ? (allOn(i) ? 'Workouts on' : 'Tennis on') : null].filter(Boolean).join(' · ');
    const unfolded = openRow === i.provider;
    const name = NAME[i.provider] ?? i.label;
    const icon = <Ionicons name={about.icon} size={22} color={blocked && !i.connected ? colors.textFaint : colors.text} style={styles.icon} />;
    // The tennis pill shows its own "Turning on…"; a second spinner beside it would be one too many.
    const spinner = loading && !(tennisCard && !i.readsWorkouts) && !reconnectHere && !offerBusy;
    return (
      // A row eases to its new height when what is in it comes and goes (Oct 22 sweep).
      <Reanimated.View key={i.provider} layout={ROW_GLIDE} style={index > 0 && styles.rowLine}>
        {/* Connect's row turning into the connected one (and back) fades over. */}
        <PaneFade of={i.connected ? 'on' : 'off'}>
        {i.connected ? (
          // Connected: one line that says it works. Its buttons wait under it, a tap away.
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: unfolded }} accessibilityLabel={`${name}. ${state}. ${unfolded ? 'Hide' : 'Show'} its options`}
            onPress={() => {
              haptics.tap();
              setOpenRow(unfolded ? null : i.provider);
              // Disconnect is in there: all your posts, so its question can count the ones that would go with it.
              if (!unfolded && currentUserId && (i.provider === 'whoop' || isTracker(i.provider))) void actions.loadPostsOf(currentUserId);
            }} style={({ pressed }) => [styles.row, pressed && styles.pressedDim]}>
            {icon}
            <View style={styles.words}>
              <Text style={styles.name}>{name}</Text>
              <Text style={styles.line}>{state}</Text>
            </View>
            {spinner ? <CourtSpinner size={26} /> : <FoldChevron open={unfolded} />}
          </Pressable>
        ) : (
          <View style={styles.row}>
            {icon}
            <View style={styles.words}>
              <Text style={[styles.name, blocked && styles.nameOff]}>{name}</Text>
              {/* What it reads, said before anything is asked for. */}
              {blocked ? null : <Text style={styles.line}>{about.line}</Text>}
              {needsBuild ? <Text style={styles.line}>{inExpoGo() ? 'Available in the App Store version of CourtSide.' : 'Coming in the next app update.'}</Text>
                : !blocked && !SIGNS_IN.has(i.provider) ? <Text style={styles.how}>{about.how}</Text> : null}
              {/* The terms' "If you connect Garmin" part, agreed to by connecting. */}
              {i.provider === 'garmin' && garminDirect ? (
                <Text style={styles.how}>By connecting, you agree to our <Text accessibilityRole="link" onPress={() => openLegal('terms')} style={styles.link}>Terms</Text>.</Text>
              ) : null}
            </View>
            {spinner ? <CourtSpinner size={26} />
              // Not something to press: quiet words in the button's place.
              : viaHealth ? <Text style={styles.aside}>Via Apple Health</Text>
              : wrongPhone ? <Text style={styles.aside}>iPhone only</Text>
              : blocked || loading ? null : (
                <Pressable accessibilityRole="button" accessibilityLabel={appleSheet ? 'Continue' : `Connect ${i.label}`} onPress={() => (tennis && i.provider === 'apple-health' ? askApple('toggle') : run(i.provider, 'toggle'))} hitSlop={buttonShape.smallSlop} style={({ pressed }) => [styles.connect, pressed && styles.pressedShrink]}>
                  <Text style={styles.connectText}>{appleSheet ? 'Continue' : (i.provider === 'cronometer' || i.provider === 'myfitnesspal') && !appleHealthAvailable() ? 'Import' : 'Connect'}</Text>
                </Pressable>
              )}
          </View>
        )}
        </PaneFade>
        <Fold open={i.connected && unfolded}>
          <View style={styles.under}>
            {tennisCard && i.readsWorkouts ? (
              <View style={styles.option}>
                <View style={styles.words}>
                  <Text style={styles.optionName}>{allOn(i) ? 'Workouts come in by themselves' : 'Tennis comes in by itself'}</Text>
                  {i.provider === 'apple-health' && alertsOn && (allOn(i) || flags.apple) ? (
                    <Text style={styles.line}>{allOn(i) ? 'You’ll get a notification after each workout.' : 'You’ll get a notification after each tennis session.'}</Text>
                  ) : null}
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Turn off ${what(i)} from ${i.label}`} disabled={loading} onPress={() => { haptics.untap(); run(i.provider, 'tennis-off'); }} hitSlop={10} style={({ pressed }) => pressed && styles.pressedDim}>
                  <Text style={styles.link}>Turn off</Text>
                </Pressable>
              </View>
            ) : null}
            {offer ? (
              // Every other workout too: their own yes, after the same explanation anyone new gets.
              <View style={styles.option}>
                <Text style={[styles.optionName, styles.words]}>Runs, rides and the gym too</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={appleHere ? 'Continue' : `Turn on every workout from ${i.label}: runs, rides, the gym and more`} disabled={loading} hitSlop={10} onPress={() => { haptics.tap(); if (i.provider === 'whoop') askWhoop(); else askApple('workouts'); }} style={({ pressed }) => pressed && styles.pressedDim}>
                  <Text style={[styles.link, styles.linkOn]}>{offerBusy ? 'Turning on…' : appleHere ? 'Continue' : 'Turn on'}</Text>
                </Pressable>
              </View>
            ) : null}
            {/* The last 30 days of them, with Log it on any not logged (Oct 5). Apple Health's: the page reads this iPhone's Health. */}
            {tennisCard && allOn(i) && i.provider === 'apple-health' ? (
              <Pressable accessibilityRole="link" accessibilityLabel="See past workouts" onPress={() => router.push('/workouts')} style={({ pressed }) => [styles.option, pressed && styles.pressedDim]}>
                <Text style={[styles.optionName, styles.words]}>Past workouts</Text>
                <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
              </Pressable>
            ) : null}
            <View style={styles.actions}>
              {/* Android cannot read Apple Health: syncing it is the iPhone's job. Garmin sends its own the moment the watch syncs: nothing to fetch. */}
              {(wrongPhone && Platform.OS === 'android') || i.provider === 'garmin' ? null : (
                <Pressable accessibilityRole="button" accessibilityLabel={`Sync ${i.label}`} disabled={loading} onPress={() => run(i.provider, 'sync')} hitSlop={buttonShape.smallSlop} style={({ pressed }) => [styles.connect, pressed && styles.pressedShrink]}>
                  <Text style={styles.connectText}>{(i.provider === 'cronometer' || i.provider === 'myfitnesspal') && !appleHealthAvailable() ? 'Import again' : 'Sync now'}</Text>
                </Pressable>
              )}
              <Pressable accessibilityRole="button" accessibilityLabel={`Disconnect ${i.label}`} disabled={loading} onPress={() => disconnect(i.provider)} hitSlop={8} style={({ pressed }) => pressed && styles.pressedDim}>
                <Text style={styles.link}>Disconnect</Text>
              </Pressable>
            </View>
          </View>
        </Fold>
        {/* What needs doing stays in sight, folded or not. */}
        <Words style={styles.needs} contentStyle={styles.needsInner}>
          {tennisCard && !i.readsWorkouts && !blocked && !reconnectHere ? (
            // Not offered where it could never work (Expo Go, or not an iPhone). WHOOP's (and each tracker's) own sign-in
            // says what it shares; Apple Health is explained here first.
            <Tappable accessibilityRole="button" accessibilityLabel={appleHere ? 'Continue' : `Turn on ${what(i)} from ${i.label}`} disabled={loading} onPress={() => { haptics.tap(); if (i.provider === 'apple-health') askApple('tennis'); else run(i.provider, 'tennis'); }} hitSlop={buttonShape.smallSlop} style={styles.turnOn}>
              {loading ? <ActivityIndicator size="small" color={colors.bg} /> : null}
              <Text style={styles.turnOnText}>{loading ? 'Turning on…' : appleHere ? 'Continue' : `Turn on ${what(i)}`}</Text>
            </Tappable>
          ) : null}
          {reconnectHere ? (
          <View testID="tracker-reconnect" style={styles.tip}>
            <Ionicons name="watch-outline" size={16} color={colors.brand} style={styles.tipIcon} />
            <Text style={styles.tipText}>{reconnectLine(i.label)}</Text>
            <Tappable accessibilityRole="button" accessibilityLabel={`Reconnect ${i.label}`} disabled={loading} onPress={() => { haptics.tap(); run(i.provider, 'tennis'); }} hitSlop={buttonShape.smallSlop} style={styles.turnOn}>
              {loading ? <ActivityIndicator size="small" color={colors.bg} /> : null}
              <Text style={styles.turnOnText}>{loading ? 'Reconnecting…' : 'Reconnect'}</Text>
            </Tappable>
          </View>
        ) : null}
        {/* Never a workout from Apple Health (Dec 18): how to turn Workouts on, in its place, for as long as it holds. */}
        {i.provider === 'apple-health' && workoutsOff.off ? (
          <View testID="workouts-off-steps" style={styles.tip}>
            <Ionicons name="watch-outline" size={16} color={colors.brand} style={styles.tipIcon} />
            <View style={styles.tipWords}>
              <Text style={styles.tipTitle}>No workouts have come in yet</Text>
              <Text style={styles.tipLine}>{WORKOUT_STEPS}</Text>
              <Text style={styles.tipLine}>{`${WORKOUT_WATCH}${workoutsOff.fitbitToo ? ' Using a Fitbit? Connect it below.' : ''}`}</Text>
            </View>
          </View>
        ) : null}
        {/* Connected, no tennis session in from it yet (Oct 28): how to make one log itself. Got it puts it away for a few days, everywhere. */}
        {i.connected && watchTip.due && watchTip.source === i.provider && !(i.provider === 'apple-health' && workoutsOff.off) ? (
          <View style={styles.tip}>
            <Ionicons name="watch-outline" size={16} color={colors.brand} style={styles.tipIcon} />
            <Text style={styles.tipText}>{WATCH_TIP[watchTip.source]}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Got it: watch tip" hitSlop={10} onPress={() => { haptics.tap(); watchTip.gotIt(); }} style={({ pressed }) => pressed && styles.pressedDim}>
              <Text style={styles.link}>Got it</Text>
            </Pressable>
          </View>
        ) : null}
        </Words>
      </Reanimated.View>
    );
  };

  const limits = monthLook.mine && currentUser ? <Limits user={currentUser} /> : null;

  if (!answered && !waitedOut) return <Screen title="Health" compactTitle onBack={() => goBack()}><StillComing /></Screen>;

  return (
    <View style={styles.root}>
    <Screen title="Health" compactTitle onBack={() => goBack()} scrollRef={scroller}
      right={healthHistory.length ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Go to your trackers" hitSlop={12} onPress={() => scroller.current?.scrollTo({ y: Math.max(0, trackersY.current - spacing.sm), animated: true })} style={({ pressed }) => pressed && styles.pressedDim}>
          <Text style={styles.link}>Trackers</Text>
        </Pressable>
      ) : undefined}>
      {healthHistory.length ? <HealthNumbers history={healthHistory} /> : (
        <Text style={styles.lead}>{connected ? 'Your sleep and recovery show here after the next sync.'
          : coachOn ? 'Connect a tracker to see your sleep and recovery here. If you use the AI coach, it plans around them.'
          : 'Connect a tracker to see your sleep and recovery here.'}</Text>
      )}

      {/* From the Tennis profile's Health tab (Dec 14, monthLook): under your numbers, as it was there, and above the long
          list of trackers and food, where nobody would find it. With no numbers yet, the trackers come first: they are the way to some. */}
      {healthHistory.length ? limits : null}

      <Text accessibilityRole="header" onLayout={(e) => { trackersY.current = e.nativeEvent.layout.y; }} style={[styles.sectionTitle, styles.sectionGap]}>Trackers</Text>
      {/* Rows there on arrival just show; what changes afterwards fades and glides. */}
      <LayoutAnimationConfig skipEntering>
      <View>
        {trackerRows.map(row)}
      </View>
      </LayoutAnimationConfig>

      {healthHistory.length ? null : limits}

      {/* Food: the card that reads Cronometer or MyFitnessPal through Apple Health
          (it draws its own "Food" heading), then any food app rows it does not cover. */}
      <View style={styles.sectionGap}>
        <FoodSection userId={currentUserId} rowsBelow={foodRows.length > 0} />
      </View>
      {foodRows.length ? (
        <LayoutAnimationConfig skipEntering>
        <View style={styles.foodRows}>
          {foodRows.map(row)}
        </View>
        </LayoutAnimationConfig>
      ) : null}

      {/* Says what the server does: WHOOP's numbers go on disconnect only once its switch is on. Who else
          gets the numbers is said plainly: nobody, unless you agree to the AI coach, which is powered by
          Anthropic (App Review 5.1.2 and 5.1.3, Oct 5). */}
      <Text style={styles.foot}>
        {`Only you see these.${coachOn ? ` If you agree to use the AI coach, your recent sleep, heart rate variability, injuries and limits are sent to Anthropic, which powers it${flags.whoop ? '; WHOOP’s numbers never are' : ''}.` : ''} `}
        {flags.whoop
          ? `${seenBy !== 'private' ? (flags.workoutsApple || flags.workoutsWhoop ? `${sharing} Other workouts stay private until you post one.` : sharing) : `${flags.workoutsApple || flags.workoutsWhoop ? 'Tennis sessions and workouts stay' : 'Tennis sessions stay'} private until you post one.`} Disconnecting ${removersText} removes what it sent; other sources stay until you delete your account.`
          : flags.workoutsApple
            ? `${seenBy !== 'private' ? `${sharing} Other workouts stay private until you post one.` : 'Tennis sessions and workouts stay private until you post one.'} Disconnecting stops new numbers; what was already read stays until you delete your account.`
          : flags.apple
            ? `${seenBy !== 'private' ? sharing : 'Tennis sessions stay private until you post one.'} Disconnecting stops new numbers; what was already read stays until you delete your account.`
            : 'Disconnecting stops new numbers; what was already read stays until you delete your account.'}
      </Text>
      {healthHistory.length ? <View style={styles.dockRoom} /> : null}
    </Screen>
      {/* One thing to do with it (Dec 31, owner: "There should always be a clear objective and a clear button to click"), always in
          sight. With no numbers yet, the thing to do is connect a tracker, and each has its own button. */}
      {healthHistory.length ? (
        <View style={[styles.dock, { paddingBottom: barInset + spacing.sm }]}>
          <View style={styles.dockColumn}><InkButton tone="brand" label="Find a hit" onPress={() => router.push('/find-hit')} style={styles.dockButton} /></View>
        </View>
      ) : null}
    </View>
  );
}

/** What coaches plan around: injuries and time limits, only ever yours to see. Each opens its own sheet, to change or take off. */
function Limits({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const shown = user.profile.constraints.filter((c) => c.active);
  const row = (key: string, name: string, line: string | undefined, spoken: string, params: { kind: 'limit'; id?: string }, first: boolean) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={spoken} onPress={() => router.push({ pathname: '/tennis-sheet', params })} style={({ pressed }) => [styles.row, !first && styles.rowLine, pressed && styles.pressedDim]}>
      <View style={styles.words}>
        <Text style={styles.name}>{name}</Text>
        {line ? <Text style={styles.line}>{line}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
    </Pressable>
  );
  return (
    <View style={styles.sectionGap}>
      <View style={styles.headRow}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Injuries and limits</Text>
        {shown.length ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Add an injury or a time limit" hitSlop={12} onPress={() => router.push({ pathname: '/tennis-sheet', params: { kind: 'limit' } })} style={({ pressed }) => pressed && styles.pressedDim}>
            <Text style={styles.link}>Add</Text>
          </Pressable>
        ) : null}
      </View>
      {shown.length
        ? shown.map((c, i) => row(c.id, c.label, c.note ?? (c.kind === 'injury' ? 'Injury' : 'Time limit'), `${c.kind === 'injury' ? 'Injury' : 'Time limit'}: ${c.label}${c.note ? `. ${c.note}` : ''}. Edit or remove`, { kind: 'limit', id: c.id }, i === 0))
        : row('add', 'Add an injury or a time limit', 'A sore shoulder, or courts only before 8am.', 'Add an injury or a time limit', { kind: 'limit' }, true)}
    </View>
  );
}

/*
 * A row eases to its new height when its buttons or cards come and go. On a phone the
 * row itself glides (a layout transition). In a browser Reanimated does that by
 * scaling the row, which stretches its words, so there the words column changes its
 * real height instead (GlideHeight) and the row follows.
 */
const ROW_GLIDE = Platform.OS === 'web' ? undefined : LinearTransition.duration(220);
function Words({ style, contentStyle, children }: { style: StyleProp<ViewStyle>; contentStyle: StyleProp<ViewStyle>; children: React.ReactNode }) {
  if (Platform.OS === 'web') return <GlideHeight style={style} contentStyle={contentStyle} duration={220}>{children}</GlideHeight>;
  return <View style={[style, contentStyle]}>{children}</View>;
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: spacing.md, paddingHorizontal: spacing.lg, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  dockColumn: { width: '100%', maxWidth: LAYOUT.soloColumn - spacing.lg * 2, alignSelf: 'center' },
  dockButton: { alignSelf: 'stretch' },
  // The page's last words end above it.
  dockRoom: { height: 72 },
  lead: { ...typography.body, color: colors.textMuted, lineHeight: 22, paddingTop: spacing.sm },
  sectionTitle: { ...typography.heading, color: colors.text, paddingBottom: spacing.xs },
  sectionGap: { paddingTop: spacing.xxl },
  headRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: spacing.md },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  icon: { width: 24, textAlign: 'center' },
  words: { flex: 1, minWidth: 0, gap: 2 },
  name: { ...typography.body, ...font('500'), color: colors.text },
  nameOff: { color: colors.textMuted },
  line: { ...typography.small, color: colors.textMuted, lineHeight: 18 },
  how: { ...typography.small, color: colors.textFaint, lineHeight: 18 },
  aside: { ...typography.small, color: colors.textFaint },
  // Quiet: there is one on every tracker's row, and a column of filled buttons shouts.
  connect: { height: buttonShape.smallHeight, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  connectText: { ...typography.smallStrong, fontSize: buttonShape.smallLabel, color: colors.text },
  link: { ...typography.smallStrong, color: colors.textMuted },
  linkOn: { color: colors.text },
  // A connected source's options, under its name and lined up with it.
  under: { paddingLeft: 24 + spacing.md, paddingBottom: spacing.lg },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  optionName: { ...typography.body, color: colors.text },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingTop: spacing.sm },
  needs: { marginLeft: 24 + spacing.md },
  needsInner: { gap: spacing.sm },
  turnOn: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, height: buttonShape.smallHeight, paddingHorizontal: 16, marginBottom: spacing.md, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.text, overflow: 'hidden' },
  turnOnText: { ...typography.smallStrong, fontSize: buttonShape.smallLabel, color: colors.bg },
  pressedDim: { opacity: PRESS_DIM },
  // A pill button held: it shrinks slightly (theme/press).
  pressedShrink: { transform: [{ scale: PRESS_SHRINK }] },
  foodRows: { marginTop: spacing.xs },
  foot: { ...typography.small, color: colors.textFaint, lineHeight: 18, paddingTop: spacing.xxl },
  // The watch tip under a connected row: a quiet line on the page's raised ground, Got it at its end.
  tip: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.bgElevated },
  tipIcon: { alignSelf: 'flex-start', marginTop: 2 },
  tipText: { ...typography.small, color: colors.text, flex: 1, lineHeight: 18 },
  // The steps for Workouts: a strong first line, then the steps, each its own short paragraph.
  tipWords: { flex: 1, gap: 4 },
  tipTitle: { ...typography.smallStrong, color: colors.text },
  tipLine: { ...typography.small, color: colors.text, lineHeight: 18 },
});
