import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';

import type { Integration, TrackerId } from '@/data/types';
import * as haptics from '@/lib/haptics';
import { isSupabaseConfigured } from '@/lib/supabase';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { connectChoices, useAutoLog } from './autoLog';
import { isDemo, isTracker } from './flags';
import { nudgeAsIphone } from './sessionNudge';
import { useTennisFlags } from './useTennisFlags';

/*
 * Tracker reminders (owner, Dec 18: "Also could we give them reminders to turn it on etc if it's off"). A player with
 * a Fitbit had connected Apple Health and never Fitbit, so his sessions had no heart rate or calories, and nothing in
 * the app said why. One gentle reminder at a time, from what the app already holds:
 *
 *  - 'reconnect' (c): Fitbit, Oura or Polar connected, but its sign-in ran out (the server turns its sessions off when
 *    the tracker refuses the refresh: trackers function) or it has not synced in STALE_MS (it syncs every half hour);
 *    WHOOP connected with its sessions off (its sign-in ran out, or turned off). "Reconnect" signs in again, at once.
 *  - 'workouts' (b): Apple Health connected for SETTLE_MS, its other numbers coming in (sleep, steps), and not one
 *    workout ever: Workouts is most likely off for CourtSide in the iPhone's Health settings. "Turn on" opens the
 *    Health page, where the steps are under the Apple Watch row (WORKOUT_STEPS). Fitbit, where its switch lets them
 *    see it, is offered too.
 *  - 'connect' (a): nothing connected and sessions logged by hand. Notifications only: Activities, Profile and the
 *    session pages already ask (ActivitiesStart, ConnectCard, app/watch-nudge), so this is the one quiet line that says
 *    what a watch adds. "Connect" opens the Health page.
 *
 * Only ever for someone who logs tennis by hand (a session of theirs with no tracker behind it), except 'reconnect'.
 *
 * Never a nag: each reminder shows on at most SHOW_DAYS days (the Tennis profile card and the Notifications row count
 * as one), then it rests for good; its (x) puts it away for good, everywhere. Kept per account on this phone.
 *
 * Apple's 5.1.1(iv) (build 22 review, Nov 12): a message whose way on leads to Apple's Health sheet has no way to close
 * it on an iPhone. 'connect' on an iPhone leads there (the Health page's Apple Watch row), so it has no (x) there; it
 * still rests after SHOW_DAYS. 'workouts' and 'reconnect' never bring Apple's sheet (it is asked once, ever).
 *
 * The optional phone alert for 'workouts' and 'reconnect' is migration 248 (Settings → Notifications → "Tracker
 * reminders"). Health words stay training information, never medical advice.
 */

export type TrackerHelpCase = 'connect' | 'workouts' | 'reconnect';
export type HelpSource = 'apple-health' | 'whoop' | TrackerId;

const DAY_MS = 86_400_000;
/** Apple Health connected this long with not one workout: Workouts is most likely off. */
export const SETTLE_MS = 3 * DAY_MS;
/** A tracker the server syncs every half hour, silent this long: it has stopped. */
export const STALE_MS = 3 * DAY_MS;
/** Each reminder shows on this many days at most. */
export const SHOW_DAYS = 2;

/** The exact steps, said where "Turn on" leads (the Health page, under the Apple Watch row). */
export const WORKOUT_STEPS = 'On your iPhone, open Settings → Health → Data Access & Devices → CourtSide, then tap Turn On All.';
export const WORKOUT_WATCH = 'Next time you play, start a Tennis workout on your watch.';
/** Under a tracker's row on the Health page while it is not sending sessions. */
export const reconnectLine = (name: string) => `${name} isn’t syncing. Reconnect it to keep heart rate and calories coming.`;

const NAME: Record<HelpSource, string> = { 'apple-health': 'Apple Health', whoop: 'WHOOP', fitbit: 'Fitbit', oura: 'Oura', polar: 'Polar', garmin: 'Garmin' };
/** What a player wears, for 'connect' ("Apple Watch, WHOOP or Fitbit"). */
const WEARS: Record<'apple-health' | 'whoop' | 'fitbit', string> = { 'apple-health': 'Apple Watch', whoop: 'WHOOP', fitbit: 'Fitbit' };
const orList = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0] ?? '');

export interface TrackerHelp {
  case: TrackerHelpCase;
  /** The source it is about: the one to reconnect, Apple Health; null for 'connect'. */
  source: HelpSource | null;
  /** This reminder's own name in the shown-on store ("reconnect:fitbit"). */
  key: string;
  /** The card's words, the middle one strong ("No workouts from " / "Apple Health" / " yet"). */
  words: [string, string, string];
  /** The Notifications row: its first line, and the line under it. */
  title: string;
  line: string;
  /** "Connect", "Turn on", "Reconnect". */
  button: string;
  /** It may have an (x): never 'connect' on an iPhone (see the note at the top). */
  closable: boolean;
  /** Fitbit can be connected and is not: 'workouts' offers it too. */
  fitbitToo: boolean;
}

/* ------------------------------------------------------------------ what is due */

/** Facts the reminder is worked out from: everything is already in the app (useApp), nothing is asked of the server. */
export interface HelpFacts {
  me: string;
  now: number;
  integrations: Integration[];
  /** Sources this phone can connect (connectChoices). */
  choices: ('apple-health' | 'whoop' | 'fitbit')[];
  /** Each tracker's switch is on for this player (a reconnect is only offered where it can work). */
  trackerOn: (p: 'whoop' | TrackerId) => boolean;
  /** Days of health numbers held (health_days). */
  healthDays: number;
  /** A workout ever held from Apple Health, or any session of theirs that came from a tracker. */
  anyFromTracker: boolean;
  /** Tennis they logged by hand. */
  byHand: boolean;
  /** Drawn as an iPhone's (an iPhone or iPad, or the demo's ?nudge=iphone). */
  iphone: boolean;
}

const ago = (iso: string | undefined, now: number) => {
  const at = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(at) ? now - at : 0;
};

/** (c) A tracker that stopped sending sessions, or null. */
export function reconnectHelp(f: HelpFacts): TrackerHelp | null {
  for (const p of ['fitbit', 'oura', 'polar', 'garmin', 'whoop'] as const) {
    const i = f.integrations.find((x) => x.provider === p && x.connected);
    if (!i || !f.trackerOn(p)) continue;
    // WHOOP and Garmin send their sessions themselves (webhooks, pushes): days without one is days without a workout, not a fault.
    const stopped = p === 'whoop' || p === 'garmin' ? !i.readsWorkouts : !i.readsWorkouts || ago(i.lastSyncedAt, f.now) > STALE_MS;
    if (!stopped) continue;
    return {
      case: 'reconnect', source: p, key: `reconnect:${p}`,
      words: ['', NAME[p], ' isn’t syncing'],
      title: `${NAME[p]} isn’t syncing`,
      line: 'Reconnect it to keep heart rate and calories coming.',
      button: 'Reconnect', closable: true, fitbitToo: false,
    };
  }
  return null;
}

/** (b) Apple Health connected for a few days, its numbers coming in, and never a workout, or null. */
export function workoutsHelp(f: HelpFacts): TrackerHelp | null {
  if (!f.byHand || f.anyFromTracker || f.healthDays <= 0) return null;
  // Something else already brings sessions in: nothing to say.
  if (f.integrations.some((i) => i.connected && !!i.readsWorkouts && (i.provider === 'whoop' || isTracker(i.provider)))) return null;
  const apple = f.integrations.find((i) => i.provider === 'apple-health' && i.connected);
  if (!apple?.readsWorkouts || ago(apple.connectedAt ?? apple.lastSyncedAt, f.now) < SETTLE_MS) return null;
  const fitbitToo = f.choices.includes('fitbit') && !f.integrations.some((i) => i.provider === 'fitbit' && i.connected);
  return {
    case: 'workouts', source: 'apple-health', key: 'workouts:apple-health',
    words: ['No workouts from ', 'Apple Health', ' yet'],
    title: 'No workouts yet',
    line: fitbitToo ? 'None from Apple Health. Workouts may be off, or connect your Fitbit.' : 'None from Apple Health. Workouts may be off for CourtSide.',
    button: 'Turn on', closable: true, fitbitToo,
  };
}

/** (a) Nothing connected at all (one connected and turned off was their choice), and tennis logged by hand, or null. */
export function connectHelp(f: HelpFacts): TrackerHelp | null {
  if (!f.byHand) return null;
  if (f.integrations.some((i) => i.connected && (i.provider === 'apple-health' || i.provider === 'whoop' || isTracker(i.provider)))) return null;
  // Apple Health only where it can be connected: an iPhone (never a browser or Android).
  const choices = f.choices.filter((c) => c !== 'apple-health' || f.iphone);
  if (!choices.length) return null;
  return {
    case: 'connect', source: null, key: 'connect',
    words: ['Add heart rate from your ', 'watch', ''],
    title: 'Add heart rate',
    line: `Connect ${orList(choices.map((c) => WEARS[c]))} for heart rate and calories.`,
    button: 'Connect', closable: !(f.iphone && choices.includes('apple-health')), fitbitToo: false,
  };
}

/** The one reminder due now, most pressing first, or null. */
export const trackerHelpFor = (f: HelpFacts): TrackerHelp | null => reconnectHelp(f) ?? workoutsHelp(f) ?? connectHelp(f);

/* ------------------------------------------------------- shown on, put away */

type Seen = Record<string, { days: string[]; gone?: boolean }>;
const keyOf = (id: string) => `courtside.tracker-help.v1.${id}`;
const seenBy = new Map<string, Seen>();
const reading = new Set<string>();
let version = 0;
const listeners = new Set<() => void>();
const emit = () => { version += 1; listeners.forEach((fn) => fn()); };
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const today = () => new Date().toDateString();

function read(id: string) {
  if (seenBy.has(id) || reading.has(id)) return;
  reading.add(id);
  void AsyncStorage.getItem(keyOf(id))
    .then((raw) => {
      const got = raw ? (JSON.parse(raw) as Seen) : {};
      seenBy.set(id, { ...got, ...(seenBy.get(id) ?? {}) });
    })
    // Unreadable: taken as all put away, so nothing shows over what it cannot read.
    .catch(() => { if (!seenBy.has(id)) seenBy.set(id, { '*': { days: [], gone: true } }); })
    .finally(() => { reading.delete(id); emit(); });
}

function save(id: string, key: string, change: (e: { days: string[]; gone?: boolean }) => { days: string[]; gone?: boolean }) {
  const all = { ...(seenBy.get(id) ?? {}) };
  all[key] = change(all[key] ?? { days: [] });
  seenBy.set(id, all);
  void AsyncStorage.setItem(keyOf(id), JSON.stringify(all)).catch(() => undefined);
  emit();
}

/** Still to show: not put away, and shown on fewer than SHOW_DAYS days (today counts as one already). Not read yet: no. */
function showable(id: string, key: string): boolean {
  const all = seenBy.get(id);
  if (!all || all['*']?.gone) return false;
  const e = all[key];
  if (!e) return true;
  return !e.gone && (e.days.length < SHOW_DAYS || e.days.includes(today()));
}

/* ------------------------------------------------------------------ demo only */

/**
 * The demo website only (no Supabase): ?trackerHelp=connect|workouts|reconnect shows that reminder (kept for the
 * visit), for the owner's pictures and checks. Never read with a server.
 */
function demoCase(): TrackerHelpCase | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const asked = new URLSearchParams(window.location?.search ?? '').get('trackerHelp');
    if (asked) window.sessionStorage.setItem('courtside-demo-tracker-help', asked);
    const v = window.sessionStorage.getItem('courtside-demo-tracker-help');
    return v === 'connect' || v === 'workouts' || v === 'reconnect' ? v : null;
  } catch {
    return null;
  }
}
const DEMO_CASE = demoCase();

/* ------------------------------------------------------------------ the hook */

export interface TrackerHelpState {
  /** The reminder to show here now, or null. */
  help: TrackerHelp | null;
  /** Its way on is working (a reconnect's sign-in). */
  busy: boolean;
  /** Counted as shown today (call once it is on screen). */
  noteShown: () => void;
  /** The (x): away for good, everywhere. */
  dismiss: () => void;
  /** Its button (and a tap on it): the Health page, or the sign-in again. */
  act: () => void;
}

/** What the reminders are worked out from, once this account's switches, connections and sessions have loaded (the demo's at once). */
function useHelpFacts(): HelpFacts | null {
  const { currentUserId: me, isGuest, integrations, detectedActivities, sessions, healthHistory, remoteLoaded } = useApp();
  const auto = useAutoLog();
  const flags = useTennisFlags();
  if (!me || isGuest || !auto.ready || !(isDemo(me) || remoteLoaded)) return null;
  return {
    me,
    now: Date.now(),
    integrations,
    choices: connectChoices(auto),
    trackerOn: (p) => (p === 'whoop' ? flags.whoop || flags.workoutsWhoop : flags[p]),
    healthDays: healthHistory.length,
    anyFromTracker: detectedActivities.some((a) => a.userId === me && a.source === 'apple-health')
      || sessions.some((x) => x.userId === me && (!!x.activityId || !!x.autoLogged)),
    byHand: sessions.some((x) => x.userId === me && !x.activityId && !x.autoLogged && !x.fromSessionId && x.kind !== 'fitness'),
    iphone: nudgeAsIphone(),
  };
}

export function useTrackerHelp(): TrackerHelpState {
  const { currentUserId: me, isGuest, integrations, actions } = useApp();
  const facts = useHelpFacts();
  useSyncExternalStore(subscribe, () => version, () => 0);
  useEffect(() => { if (me && !isGuest) read(me); }, [me, isGuest]);
  const [busy, setBusy] = useState(false);
  let help = facts ? (DEMO_CASE ? demoHelp(DEMO_CASE, facts) : trackerHelpFor(facts)) : null;
  if (help && (!me || !showable(me, help.key))) help = null;
  const key = help?.key;
  const noteShown = useCallback(() => {
    if (!me || !key) return;
    save(me, key, (e) => (e.days.includes(today()) ? e : { ...e, days: [...e.days, today()].slice(-SHOW_DAYS) }));
  }, [me, key]);
  const dismiss = useCallback(() => {
    if (!me || !key) return;
    haptics.untap();
    save(me, key, (e) => ({ ...e, gone: true }));
  }, [me, key]);
  const which = help?.case;
  const source = help?.source;
  const act = useCallback(() => {
    if (!which || busy) return;
    haptics.tap();
    if (which !== 'reconnect' || !source || source === 'apple-health') { router.push('/health'); return; }
    // Its own sign-in again (WHOOP keeps its every-workout yes).
    const all = !!integrations.find((i) => i.provider === 'whoop')?.readsAllWorkouts;
    setBusy(true);
    void actions.turnOnTennis(source, source === 'whoop' ? { workouts: all } : {})
      .then(() => {
        if (me && key) save(me, key, (e) => ({ ...e, gone: true }));
        showToast({ title: `${NAME[source]} reconnected`, body: 'New sessions show up in Notifications, ready to log.', icon: 'checkmark-circle-outline' });
      })
      .catch((err: unknown) => showToast({ title: 'Couldn’t reconnect', body: err instanceof Error ? err.message : 'Try again in a moment.', icon: 'alert-circle-outline' }))
      .finally(() => setBusy(false));
  }, [which, source, busy, integrations, actions, me, key]);
  return { help, busy, noteShown, dismiss, act };
}

/** The demo's ?trackerHelp=…: that reminder, as a player in that spot would see it. */
function demoHelp(c: TrackerHelpCase, f: HelpFacts): TrackerHelp | null {
  const at = new Date(f.now - SETTLE_MS - DAY_MS).toISOString();
  const base = f.integrations.map((i) => ({ ...i, connected: false, readsWorkouts: false }));
  const set = (p: string, over: Partial<Integration>) => base.map((i) => (i.provider === p ? { ...i, ...over } : i));
  if (c === 'reconnect') return trackerHelpFor({ ...f, integrations: set('fitbit', { connected: true, readsWorkouts: false }), trackerOn: () => true });
  if (c === 'workouts') return trackerHelpFor({ ...f, byHand: true, anyFromTracker: false, healthDays: Math.max(1, f.healthDays), integrations: set('apple-health', { connected: true, readsWorkouts: true, connectedAt: at, lastSyncedAt: at }) });
  return trackerHelpFor({ ...f, byHand: true, integrations: base });
}

/**
 * What the Health page says under a row, for as long as it holds (shown on the reminder's days or not): under Apple
 * Health, the steps for Workouts ('workouts'); under a tracker that stopped, Reconnect ('reconnect'). The phone alert
 * (migration 248) opens this page, as does the reminder's Turn on.
 */
export function useHealthPageHelp(): { workouts: boolean; fitbitToo: boolean; reconnect: HelpSource | null } {
  const facts = useHelpFacts();
  if (!facts) return { workouts: false, fitbitToo: false, reconnect: null };
  const w = DEMO_CASE ? (DEMO_CASE === 'workouts' ? demoHelp('workouts', facts) : null) : workoutsHelp(facts);
  const r = DEMO_CASE ? null : reconnectHelp(facts);
  return { workouts: !!w, fitbitToo: !!w?.fitbitToo, reconnect: r?.source ?? null };
}
