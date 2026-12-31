import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { requireOptionalNativeModule } from 'expo-modules-core';

import { remote } from '@/data/remote';
import { isSupabaseConfigured } from '@/lib/supabase';
import { getPosition, isRoughFix } from '@/lib/geo';
import { CHANNEL, setUpNotificationChannels } from '@/features/push/channels';
import { fetchCourts, peekCourts, type Court } from '@/features/players/courts';
import { milesBetween } from '@/features/players/geo';
import { atCourtMiles, courtAt, placeCourts } from '@/features/places/courtReach';
import { isMapCourtId } from '@/features/places/courtName';
import { show as showToast } from '@/lib/toast';

/*
 * Court detection (Dec 22, owner: "we'd be able to light courts up if [people] are there for a couple minutes
 * automatically" and "we'd have the proximity logging"). Two switches, both off until the person turns them on in
 * Settings → Privacy center → Court detection (app/court-detect), each with its own words first:
 *
 *   * Light up courts I'm at: arriving at a court tells the server (arrive_at_court, migration 257). From 2 minutes
 *     there you add one to the court's count, and nothing else: never your name, face or pin, to friends or anyone
 *     (App Review 5.1.2(i): a place someone is at is shown only after their own tap, each time). Leaving takes it
 *     away at once (leave_court). Then, once a court a day, "You're at Larkspur. Show friends?" on this phone, whose
 *     tap opens the court's page, where "I'm playing here" is the one tap that shows you to friends.
 *   * Log sessions at courts: leaving a court after 20 minutes or more puts up an alert on this phone, "Log your
 *     tennis at Larkspur? 6:02–7:30pm", that opens Log a session with that day and length. Nothing is posted or
 *     shared by itself; it never reaches the server until you save it.
 *
 * How the phone knows: with Location set to Always, iOS watches up to 20 circles around the nearest courts (region
 * monitoring) and wakes the app only on crossing one. No continuous tracking, no "location" background mode. With
 * While Using only, the same thing happens while CourtSide is open, and the court goes dark when it is put away.
 *
 * App Store builds before the one with expo-task-manager have no task manager: everything here then does nothing
 * in the background (requireOptionalNativeModule finds none), so it is safe to reach them as an instant update.
 * The website has its twin, courtDetect.web.ts, which does nothing.
 */

/**
 * The switch for the whole thing: off hides the Settings row and stops every watch. iPhone only for now: Android
 * blocks background location in app.config.js, and its Play declaration comes first (docs/android-setup.md, part 9).
 * Off everywhere since Dec 25 (owner): left out of the 1.0.1 App Store build so Apple reviews the friends map alone.
 * To bring it back: `Platform.OS === 'ios'` here, the Always texts in app.config.js and the privacy policy's part.
 */
export const COURT_DETECT_ON: boolean = false;

export type CourtDetectPrefs = { lightUp: boolean; logSessions: boolean };
/** How it can work on this phone right now. */
export type DetectMode = 'pocket' | 'open' | 'off';

const PREFS_KEY = 'courtside-court-detect';
const STAY_KEY = 'courtside-court-stay';
const NAMES_KEY = 'courtside-court-regions';
const ASKED_KEY = 'courtside-court-show-asked';
const PENDING_KEY = 'courtside-court-log-pending';
/** Courts whose leave_court did not go through (offline): tried again on the next open, so nobody stays counted. */
const LEAVES_KEY = 'courtside-court-leaves';
/** The circles iOS watches now ("id,id,…"), so an open with the same nearest courts leaves them alone. */
const WATCHED_KEY = 'courtside-court-watched';
const TASK = 'courtside-courts';
/**
 * Each court's circle, in metres: as far as the open app counts you at it (courtAt: about 240 m, more at a big club),
 * so the two never disagree about whether you are there. Capped at the server's own 300 m (arrive_at_court).
 */
const MIN_RADIUS = 240;
const MAX_RADIUS = 300;
/** iOS watches at most 20 circles for an app. */
const MAX_REGIONS = 20;
/** A stay this long or longer is offered as a session. */
export const LOG_AFTER_MIN = 20;
/** The light-up wait, as the server holds it (migration 257); said in the words. */
export const LIGHT_AFTER_MIN = 2;

/** lit: arrive_at_court took it (the court counts you); false is tried again while you are there. */
type Stay = { courtId: string; name: string; at: number; lit?: boolean };
/** A stay older than this was never ended (a missed exit, a flat battery): it is dropped, never offered as a session. */
const STAY_MAX_MS = 6 * 3_600_000;

/* ----------------------------------------------------------------- stored */

const OFF: CourtDetectPrefs = { lightUp: false, logSessions: false };
let prefsNow: CourtDetectPrefs | null = null;
const listeners = new Set<(p: CourtDetectPrefs) => void>();

export async function readCourtDetect(): Promise<CourtDetectPrefs> {
  // Switched off for everyone: a yes kept on a phone from before counts for nothing.
  if (!COURT_DETECT_ON) return { ...OFF };
  if (prefsNow) return prefsNow;
  try {
    const got = JSON.parse((await AsyncStorage.getItem(PREFS_KEY)) ?? 'null') as Partial<CourtDetectPrefs> | null;
    prefsNow = { lightUp: got?.lightUp === true, logSessions: got?.logSessions === true };
  } catch {
    prefsNow = { ...OFF };
  }
  return prefsNow;
}

export async function saveCourtDetect(next: CourtDetectPrefs): Promise<void> {
  const was = await readCourtDetect();
  prefsNow = next;
  listeners.forEach((l) => l(next));
  await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(next)).catch(() => undefined);
  await queue(async () => {
    const stay = await readStay();
    // Light up switched off while at a court: you go dark there now, not when you leave.
    if (was.lightUp && !next.lightUp && stay) { await leave(stay.courtId); await writeStay({ ...stay, lit: false }); }
    // Switched on while already at a court (logging was on): the court counts you from now.
    if (!was.lightUp && next.lightUp && stay && !stay.lit) await lightStay(stay);
    if (!next.lightUp && !next.logSessions) await writeStay(null);
  });
  await syncCourtRegions();
}

/**
 * Signing out, or switching account: this phone stops watching and the court stops counting you, while the login can
 * still say so. The next account on this phone starts with both switches off, as it never turned them on.
 */
export async function stopCourtDetect(): Promise<void> {
  if (!COURT_DETECT_ON) return;
  const prefs = await readCourtDetect();
  if (!prefs.lightUp && !prefs.logSessions) return;
  // Never holds up signing out on a slow connection: the switches are off at once; a leave still on its way is kept.
  await Promise.race([saveCourtDetect({ ...OFF }), new Promise<void>((r) => { setTimeout(r, 3000); })]);
}

export function onCourtDetectChange(l: (p: CourtDetectPrefs) => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

async function readStay(): Promise<Stay | null> {
  try {
    const stay = JSON.parse((await AsyncStorage.getItem(STAY_KEY)) ?? 'null') as Stay | null;
    if (stay && !(Date.now() - stay.at < STAY_MAX_MS)) { await AsyncStorage.removeItem(STAY_KEY); return null; }
    return stay;
  } catch {
    return null;
  }
}
async function writeStay(stay: Stay | null) {
  try {
    if (stay) await AsyncStorage.setItem(STAY_KEY, JSON.stringify(stay));
    else await AsyncStorage.removeItem(STAY_KEY);
  } catch { /* the next crossing starts again */ }
}

/* ------------------------------------------------------- the task manager */

type TaskManagerLike = {
  defineTask: (name: string, run: (body: { data?: unknown; error?: unknown }) => Promise<void>) => void;
};
let taskManager: TaskManagerLike | null | undefined;
function tasks(): TaskManagerLike | null {
  if (taskManager !== undefined) return taskManager;
  taskManager = null;
  if (Platform.OS !== 'ios' || !requireOptionalNativeModule('ExpoTaskManager')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    taskManager = require('expo-task-manager') as TaskManagerLike;
  } catch {
    taskManager = null;
  }
  return taskManager;
}

/** Whether this phone can watch courts with CourtSide closed (an iPhone build with the task manager). */
export const pocketAvailable = () => tasks() !== null;

// Defined when the app loads, before anything else, as iOS may wake it only to run this (app/_layout imports this file).
(() => {
  const t = tasks();
  if (!t) return;
  try {
    t.defineTask(TASK, async ({ data, error }) => {
      if (error || !data) return;
      const { eventType, region } = data as { eventType: Location.GeofencingEventType; region: Location.LocationRegion };
      if (!region?.identifier) return;
      await onCourtEvent(eventType === Location.GeofencingEventType.Enter ? 'enter' : 'exit', region.identifier);
    });
  } catch { /* defined already */ }
})();

/* ------------------------------------------------------------ the events */

async function nameOf(courtId: string): Promise<string> {
  try {
    const names = JSON.parse((await AsyncStorage.getItem(NAMES_KEY)) ?? '{}') as Record<string, string>;
    return names[courtId] || 'the court';
  } catch {
    return 'the court';
  }
}

/** Where the phone is now, for the server's check that you are at the court; never kept. A rough spot is none: it is tried again. */
async function here(): Promise<{ lat: number; lng: number } | null> {
  const exact = (fix: Location.LocationObject | null) =>
    (fix && !isRoughFix({ accuracy: fix.coords.accuracy ?? undefined }) ? { lat: fix.coords.latitude, lng: fix.coords.longitude } : null);
  try {
    const fix = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((r) => setTimeout(() => r(null), 8000)),
    ]);
    if (fix) return exact(fix);
  } catch { /* fall back below */ }
  try {
    return exact(await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 }));
  } catch {
    return null;
  }
}

/**
 * One thing at a time: iOS can wake the app for several crossings at once (leaving one court, reaching the next) while
 * the open app looks too. Each waits for the one before, so a stay is read only after the last one wrote it.
 */
let line: Promise<unknown> = Promise.resolve();
function queue<T>(run: () => Promise<T>): Promise<T> {
  const next = line.then(run, run);
  line = next.catch(() => undefined);
  return next;
}

/** Tells the server you are at the court; whether it took it (false: no fix, offline, or too far, tried again later). */
async function arrive(courtId: string, name: string): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  const at = await here();
  if (!at) return false;
  let taken = false;
  try { taken = await remote.arriveAtCourt(courtId, at); } catch { /* tried again while you are there */ }
  if (taken) await offerShow(courtId, name);
  return taken;
}

/** Lights the court of this stay, and keeps whether it did. */
async function lightStay(stay: Stay) {
  const lit = await arrive(stay.courtId, stay.name);
  if (lit) await writeStay({ ...stay, lit: true });
}

const showId = (courtId: string) => `court-show-${courtId}`;

/** "You're at Larkspur. Show friends?" a little after arriving (gone if you leave first), once a court a day. */
async function offerShow(courtId: string, name: string) {
  try {
    const today = new Date().toDateString();
    const asked = JSON.parse((await AsyncStorage.getItem(ASKED_KEY)) ?? 'null') as { day: string; ids: string[] } | null;
    const ids = asked?.day === today ? asked.ids : [];
    if (ids.includes(courtId)) return;
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    await AsyncStorage.setItem(ASKED_KEY, JSON.stringify({ day: today, ids: [...ids, courtId].slice(-20) }));
    await setUpNotificationChannels();
    await Notifications.scheduleNotificationAsync({
      identifier: showId(courtId),
      content: {
        title: `You’re at ${name}`,
        body: 'It’s lit up, with no name on it. Want friends to see you’re playing? Tap to choose.',
        data: { href: `/court/${encodeURIComponent(courtId)}` },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: LIGHT_AFTER_MIN * 60 + 30, channelId: CHANNEL.reminders },
    });
  } catch { /* an offer is a nicety */ }
}

async function leave(courtId: string) {
  void Notifications.cancelScheduledNotificationAsync(showId(courtId)).catch(() => undefined);
  if (!isSupabaseConfigured) return;
  try {
    await remote.leaveCourt(courtId);
  } catch {
    // Offline: kept, and tried again on the next open (retryLeaves), so the court stops counting you then.
    await keepLeave(courtId, true);
  }
}

async function keepLeave(courtId: string, add: boolean) {
  try {
    const ids = JSON.parse((await AsyncStorage.getItem(LEAVES_KEY)) ?? '[]') as string[];
    const next = add ? [...ids.filter((i) => i !== courtId), courtId].slice(-20) : ids.filter((i) => i !== courtId);
    if (next.length) await AsyncStorage.setItem(LEAVES_KEY, JSON.stringify(next));
    else await AsyncStorage.removeItem(LEAVES_KEY);
  } catch { /* the server forgets an arrival after 4 hours anyway */ }
}

/** Leaves that did not go through, sent again (never the court you are at now). */
async function retryLeaves() {
  if (!isSupabaseConfigured) return;
  let ids: string[] = [];
  try { ids = JSON.parse((await AsyncStorage.getItem(LEAVES_KEY)) ?? '[]') as string[]; } catch { return; }
  const stay = await readStay();
  for (const id of ids) {
    if (stay?.lit && stay.courtId === id) { await keepLeave(id, false); continue; }
    try { await remote.leaveCourt(id); await keepLeave(id, false); } catch { return; }
  }
}

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, '').toLowerCase();
const length = (m: number) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`);
const localDay = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** "Log your tennis at Larkspur?" on this phone: opens Log a session with the day and length filled in. */
async function offerLog(stay: Stay, minutes: number) {
  const end = stay.at + minutes * 60_000;
  // The court goes along (Played at on Log a session), so it can light up there with the session.
  const href = `/log-session?day=${localDay(stay.at)}&minutes=${minutes}&court=${encodeURIComponent(stay.courtId)}&courtName=${encodeURIComponent(stay.name)}`;
  try {
    const allowed = await Notifications.getPermissionsAsync();
    // Alerts off: the open app offers it instead, the next time it opens (takePendingLog).
    if (!allowed.granted) {
      await AsyncStorage.setItem(PENDING_KEY, JSON.stringify({ name: stay.name, at: stay.at, end, href }));
      return;
    }
    await setUpNotificationChannels();
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Log your tennis at ${stay.name}?`,
        body: `${clock(stay.at)}–${clock(end)} · ${length(minutes)}. Only you see it until you save it.`,
        data: { href },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2, channelId: CHANNEL.reminders },
    });
  } catch { /* an offer is a nicety */ }
}

/** One crossing of a court's circle, from iOS (CourtSide closed) or the open app; one at a time (queue). */
export function onCourtEvent(kind: 'enter' | 'exit', courtId: string, name?: string, opts: { log?: boolean } = {}): Promise<void> {
  return queue(() => crossing(kind, courtId, name, opts));
}

async function crossing(kind: 'enter' | 'exit', courtId: string, name: string | undefined, opts: { log?: boolean }) {
  const prefs = await readCourtDetect();
  if (!prefs.lightUp && !prefs.logSessions) return;
  const stay = await readStay();
  if (kind === 'enter') {
    if (stay?.courtId === courtId) return;
    // Straight from one court to the next: the first one ends here.
    if (stay) await crossing('exit', stay.courtId, undefined, opts);
    const fresh: Stay = { courtId, name: name ?? (await nameOf(courtId)), at: Date.now(), lit: false };
    await writeStay(fresh);
    if (prefs.lightUp) await lightStay(fresh);
    return;
  }
  // Only the court you were at: iOS also reports every other circle you are outside of when they are watched anew.
  if (!stay || stay.courtId !== courtId) return;
  // Left whenever light up is on, lit or not: an arrival whose answer was lost on the way is gone too.
  if (prefs.lightUp || stay.lit) await leave(courtId);
  else void Notifications.cancelScheduledNotificationAsync(showId(courtId)).catch(() => undefined);
  await writeStay(null);
  const minutes = Math.round((Date.now() - stay.at) / 60_000);
  if (prefs.logSessions && opts.log !== false && minutes >= LOG_AFTER_MIN) await offerLog(stay, minutes);
}

/* ------------------------------------------------------------- watching */

async function stopRegions() {
  try {
    await AsyncStorage.removeItem(WATCHED_KEY);
    if (await Location.hasStartedGeofencingAsync(TASK)) await Location.stopGeofencingAsync(TASK);
  } catch { /* none started */ }
}

/** A court's circle: its reach as the open app measures it (courtAt), in metres, between MIN_RADIUS and MAX_RADIUS. */
const radiusOf = (c: Court, list: Court[]) =>
  Math.round(Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, atCourtMiles(placeCourts(c, list)) * 1609.34)));

/** Whether Location is set to Always for CourtSide (read quietly, never asking). */
async function alwaysAllowed(): Promise<boolean> {
  try { return (await Location.getBackgroundPermissionsAsync()).granted; } catch { return false; }
}

/**
 * Watches the nearest courts (or stops), as the switches and Location allow; how it can work right now. Called when
 * the app opens and comes back, and whenever a switch changes.
 */
export async function syncCourtRegions(): Promise<DetectMode> {
  const prefs = await readCourtDetect();
  if (!COURT_DETECT_ON || (!prefs.lightUp && !prefs.logSessions)) { await stopRegions(); return 'off'; }
  if (!pocketAvailable() || !(await alwaysAllowed())) { await stopRegions(); return 'open'; }
  const fix = await getPosition({ quiet: true, recentMs: 10 * 60_000 });
  if (!fix.ok) return 'pocket';
  const at = { lat: fix.lat, lng: fix.lng };
  const list = peekCourts(at) ?? (await fetchCourts(at).catch(() => [] as Court[]));
  const near = list
    .filter((c) => isMapCourtId(c.id) && c.access !== 'private')
    .sort((a, b) => milesBetween(at, a) - milesBetween(at, b))
    .slice(0, MAX_REGIONS);
  if (!near.length) return 'pocket';
  const regions = near.map((c) => ({ identifier: c.id, latitude: c.lat, longitude: c.lng, radius: radiusOf(c, list), notifyOnEnter: true, notifyOnExit: true }));
  const watched = regions.map((r) => `${r.identifier}:${r.radius}`).join(',');
  try {
    // The same nearest courts as last time: left alone, as watching them anew makes iOS report every circle again.
    if ((await AsyncStorage.getItem(WATCHED_KEY)) === watched && (await Location.hasStartedGeofencingAsync(TASK))) return 'pocket';
    await AsyncStorage.setItem(NAMES_KEY, JSON.stringify(Object.fromEntries(near.map((c) => [c.id, c.name]))));
    await Location.startGeofencingAsync(TASK, regions);
    await AsyncStorage.setItem(WATCHED_KEY, watched);
  } catch { return 'open'; }
  return 'pocket';
}

/** How it can work on this phone now, read quietly (the Settings page's line). */
export async function detectMode(): Promise<DetectMode> {
  const prefs = await readCourtDetect();
  if (!prefs.lightUp && !prefs.logSessions) return 'off';
  return pocketAvailable() && (await alwaysAllowed()) ? 'pocket' : 'open';
}

/**
 * Asks for Location the way Apple asks for it, from the switch's own tap: While Using first (the phone's prompt),
 * then, on an iPhone that can watch courts closed, "Change to Always Allow?". 'denied': Location is off for CourtSide.
 */
export async function askCourtLocation(): Promise<DetectMode | 'denied'> {
  try {
    let fg = await Location.getForegroundPermissionsAsync();
    if (!fg.granted && fg.canAskAgain) fg = await Location.requestForegroundPermissionsAsync();
    if (!fg.granted) return 'denied';
    if (!pocketAvailable()) return 'open';
    let bg = await Location.getBackgroundPermissionsAsync();
    if (!bg.granted && bg.canAskAgain) bg = await Location.requestBackgroundPermissionsAsync();
    return bg.granted ? 'pocket' : 'open';
  } catch {
    return 'denied';
  }
}

/** A session offer kept for the open app (alerts were off when you left the court), taken once; a day at most. */
async function takePendingLog(): Promise<{ name: string; at: number; end: number; href: string } | null> {
  try {
    const got = JSON.parse((await AsyncStorage.getItem(PENDING_KEY)) ?? 'null') as { name: string; at: number; end: number; href: string } | null;
    await AsyncStorage.removeItem(PENDING_KEY);
    return got && Date.now() - got.end < 24 * 3_600_000 ? got : null;
  } catch {
    return null;
  }
}

/** Alerts for session offers, asked from the switch's own tap when never asked (with alerts off, offers wait in the app). */
export async function askCourtAlerts(): Promise<void> {
  try {
    const n = await Notifications.getPermissionsAsync();
    if (!n.granted && n.canAskAgain) await Notifications.requestPermissionsAsync();
  } catch { /* offers wait in the app */ }
}

/** How often the open app looks where it is, while a switch is on. */
const LOOK_EVERY_MS = 60_000;

/**
 * The open app's side (AppShell): watches the nearest courts again on each open, and while CourtSide is open looks
 * every minute whether you are at a court (courtAt, as "You're at Larkspur? Light it up" does). Location on While
 * Using only: put away, you go dark at the court (nobody is shown there for hours after you left), and no session
 * is offered (you may still be playing).
 */
export function useCourtDetect(signedIn: boolean) {
  const busy = useRef(false);
  useEffect(() => {
    if (!COURT_DETECT_ON || !signedIn) return undefined;
    let timer: ReturnType<typeof setInterval> | null = null;
    const look = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        const prefs = await readCourtDetect();
        if (!prefs.lightUp && !prefs.logSessions) return;
        const fix = await getPosition({ quiet: true, recentMs: 30_000 });
        // Nor by a spot that may be miles off: it can't tell which court you are at, or that you have left one (sweep Dec 30).
        if (!fix.ok || isRoughFix(fix)) return;
        const at = { lat: fix.lat, lng: fix.lng };
        const list = peekCourts(at) ?? (await fetchCourts(at).catch(() => [] as Court[]));
        const found = courtAt(at, list);
        const stay = await readStay();
        if (found && found.id !== stay?.courtId) await onCourtEvent('enter', found.id, found.name);
        else if (!found && stay) await onCourtEvent('exit', stay.courtId);
        // Still here, and the court did not take the arrival yet (no fix, offline): tried again each minute.
        else if (found && stay && prefs.lightUp && !stay.lit) await queue(async () => {
          const now = await readStay();
          if (now?.courtId === found.id && !now.lit) await lightStay(now);
        });
      } finally {
        busy.current = false;
      }
    };
    const start = () => {
      void syncCourtRegions();
      void retryLeaves();
      void takePendingLog().then((p) => {
        if (p) showToast({ title: `Log your tennis at ${p.name}?`, body: `${clock(p.at)}–${clock(p.end)}. Tap to log it. Only you see it until you save it.`, icon: 'tennisball-outline', href: p.href });
      });
      void look();
      if (!timer) timer = setInterval(() => { void look(); }, LOOK_EVERY_MS);
    };
    const stop = async () => {
      if (timer) { clearInterval(timer); timer = null; }
      // While Using only: nothing watches once the app is put away, so you go dark now rather than show for hours.
      if ((await detectMode()) === 'open') {
        const stay = await readStay();
        if (stay) await onCourtEvent('exit', stay.courtId, undefined, { log: false });
      }
    };
    if (AppState.currentState === 'active') start();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') start(); else if (s === 'background') void stop(); });
    const unlisten = onCourtDetectChange(() => start());
    return () => {
      sub.remove();
      unlisten();
      if (timer) clearInterval(timer);
    };
  }, [signedIn]);
}
