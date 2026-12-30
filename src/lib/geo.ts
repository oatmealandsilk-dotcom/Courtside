import { Platform } from 'react-native';
import * as Location from 'expo-location';

/**
 * Where the device says it is, through its own permission prompt.
 *
 * The browser goes through `navigator.geolocation`; the phone through
 * expo-location. Either way the device handles asking, remembering, and
 * revoking — nothing is stored here.
 */
export type GeoResult =
  | { ok: true; lat: number; lng: number; /** How far off it may be, in metres, when the device says. */ accuracy?: number }
  | { ok: false; reason: 'unavailable' | 'denied' | 'timeout' };

/**
 * `recentMs`: the oldest answer that will do. Without it, a phone that cannot
 * get a fix in time falls back on the last place it knew, however old (fine
 * for a city); with it, an older one counts as no answer (for "where are you
 * standing right now").
 *
 * `quiet`: never shows the device's own prompt. Only a device that already
 * allows it answers; one that would have to ask counts as 'unavailable'
 * (for checking again in the background, which must never pop a question).
 *
 * `onAllowed`: the phone has said the app may know where it is (its own
 * question answered yes, or yes before), told before it starts finding you
 * (the check-in zoom readies its pictures then). Not told in a browser.
 */
interface Ask { recentMs?: number; quiet?: boolean; onAllowed?: () => void }

async function fromDevice({ recentMs, quiet, onAllowed }: Ask): Promise<GeoResult> {
  try {
    const perm = quiet ? await Location.getForegroundPermissionsAsync() : await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return { ok: false, reason: quiet && perm.canAskAgain ? 'unavailable' : 'denied' };
    try { onAllowed?.(); } catch { /* only a head start */ }
    const fix = await Promise.race<Location.LocationObject | null>([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise((resolve) => setTimeout(() => resolve(null), 9000)),
    ]);
    if (!fix) {
      const last = await Location.getLastKnownPositionAsync(recentMs ? { maxAge: recentMs } : undefined);
      if (!last) return { ok: false, reason: 'timeout' };
      return { ok: true, lat: last.coords.latitude, lng: last.coords.longitude, accuracy: last.coords.accuracy ?? undefined };
    }
    return { ok: true, lat: fix.coords.latitude, lng: fix.coords.longitude, accuracy: fix.coords.accuracy ?? undefined };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

/** What this browser has been told about the page knowing where it is, without asking. Null when it won't say. */
async function browserSays(): Promise<PermissionState | null> {
  try {
    const perms = typeof navigator !== 'undefined' ? navigator.permissions : undefined;
    if (!perms || typeof perms.query !== 'function') return null;
    return (await perms.query({ name: 'geolocation' as PermissionName })).state;
  } catch {
    return null;
  }
}
/** Whether it already lets the page know (`quiet`). Unknown counts as no. */
const browserAllows = async (): Promise<boolean> => (await browserSays()) === 'granted';

/** How long to wait on a browser that never answers: it has 8 seconds of its own to find you. */
const BROWSER_MS = 9000;
/** While its question may still be up: time to read it and answer. */
const ASKING_MS = 60_000;

async function fromBrowser({ recentMs, quiet }: Ask): Promise<GeoResult> {
  if (quiet && !(await browserAllows())) return { ok: false, reason: 'unavailable' };
  return new Promise((resolve) => {
    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined;
    if (!geo || typeof geo.getCurrentPosition !== 'function') {
      resolve({ ok: false, reason: 'unavailable' });
      return;
    }
    let settled = false;
    const done = (result: GeoResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    try {
      geo.getCurrentPosition(
        (position) => done({ ok: true, lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy ?? undefined }),
        (error) => done({ ok: false, reason: error.code === 1 ? 'denied' : 'timeout' }),
        // An older answer will do only when it was a good one: with precise location turned on since, "try again" got the same
        // rough area back for five minutes (sweep Dec 30).
        { enableHighAccuracy: false, timeout: 8000, maximumAge: onlyRoughNow() ? 0 : recentMs ?? 300000 },
      );
    } catch {
      done({ ok: false, reason: 'unavailable' });
    }
    // The browser's own limit starts once its question is answered, so ours leaves time for the answer.
    void browserSays().then((said) => setTimeout(() => done({ ok: false, reason: 'timeout' }), said === 'granted' || said === 'denied' ? BROWSER_MS : ASKING_MS));
  });
}

/** The last place the device answered with this session, and when (only in memory, never kept or sent). */
let lastFix: { lat: number; lng: number; accuracy?: number; at: number } | null = null;

/** Whether the device's last answer was only a rough area: by it, no court is "right here" (players/geo formatMiles). */
export const onlyRoughNow = (): boolean => isRoughFix(lastFix);

/** How many readings are being waited for now, and who wants to know (useNoHomeLine: "Finding you…" only while one is). */
let looking = 0;
const lookers = new Set<() => void>();
const setLooking = (by: 1 | -1) => { looking += by; lookers.forEach((fn) => fn()); };
export const lookingForYou = (): boolean => looking > 0;
export const onLooking = (fn: () => void) => { lookers.add(fn); return () => { lookers.delete(fn); }; };

export function getPosition(ask: Ask = {}): Promise<GeoResult> {
  setLooking(1);
  return (Platform.OS === 'web' ? fromBrowser(ask) : fromDevice(ask)).then((r) => {
    if (r.ok) lastFix = { lat: r.lat, lng: r.lng, accuracy: r.accuracy, at: Date.now() };
    return r;
  }).finally(() => setLooking(-1));
}

/** How far off a spot may be (metres) before it can't tell which court you are at: a phone with its exact location off. */
const ROUGH_M = 1000;
/** And before it is no place at all: miles out, or a computer's guess from its internet. */
const VERY_ROUGH_M = 5000;
export const isRoughFix = (at: { accuracy?: number } | null | undefined): boolean => (at?.accuracy ?? 0) > ROUGH_M;
export const isVeryRoughFix = (at: { accuracy?: number } | null | undefined): boolean => (at?.accuracy ?? 0) > VERY_ROUGH_M;
/** Where the phone is, as the app holds it: `rough` when that is only an area (isRoughFix), so nothing says which court it is at. */
export interface HeldSpot { lat: number; lng: number; rough?: boolean }
export const heldSpot = (at: { lat: number; lng: number; accuracy?: number }): HeldSpot => ({ lat: at.lat, lng: at.lng, ...(isRoughFix(at) ? { rough: true } : {}) });

/** What to do about a rough spot, in the words of what they hold: nothing in the app said why it couldn't tell (sweep Dec 29). */
export function preciseHow(): string {
  if (Platform.OS === 'ios') return 'Your phone only shares a rough area. Turn on Precise Location in Settings → CourtSide → Location.';
  if (Platform.OS === 'android') return 'Your phone only shares a rough area. Turn on precise location in Settings → Apps → CourtSide → Permissions → Location.';
  return 'Your browser only knows roughly where you are. Turn on precise location for it, or try on your phone.';
}

/**
 * Whether the device already lets the app know where it is, without asking anything (no prompt, ever).
 * Unknown counts as no. Up to hit uses it to turn on at once for someone who has said yes before.
 */
export async function locationAllowed(): Promise<boolean> {
  if (Platform.OS === 'web') return browserAllows();
  try { return (await Location.getForegroundPermissionsAsync()).granted; } catch { return false; }
}

/** appleWouldAsk's last answer this session (only in memory). Yes on an iPhone or iPad until its first read. */
let appleWouldLast = Platform.OS === 'ios';

/**
 * Whether a tap would bring Apple's own location question on this iPhone or iPad (never asked, an "Allow Once" run
 * out, or "Ask Next Time"). Read quietly, never asking. Always false off iOS. Apple 5.1.1(iv), Nov 12: while it would,
 * no note or card of ours with a way out may carry a button that leads to that question.
 */
export async function appleWouldAsk(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  let would = false;
  try { would = (await Location.getForegroundPermissionsAsync()).status === Location.PermissionStatus.UNDETERMINED; } catch { would = false; }
  appleWouldLast = would;
  return would;
}
// Read once as the app starts on an iPhone or iPad, so the first card after launch never shows "Continue" for a moment
// on a phone that already answered Apple (review of the Nov 20 fix).
if (Platform.OS === 'ios') void appleWouldAsk();

/**
 * What appleWouldAsk last read, at once and without asking: a label that says "Continue" while Apple would ask
 * starts on it (Apple 5.1.1(iv), Nov 20), so a phone that already answered never shows "Continue" for a moment first.
 */
export function appleWouldAskLast(): boolean {
  return appleWouldLast;
}

/** The one question asked by appleLocationFirst while it is up, so two quick taps share it. */
let appleAsking: Promise<'granted' | 'denied' | null> | null = null;

/**
 * Apple's own location question first, on an iPhone or iPad that has never been asked (or whose "Allow Once" has run
 * out, or that is set to "Ask Next Time"): Apple 5.1.1(iv), Nov 12. No card of ours with a way out on it ("Who can
 * see you on the map?", "Up to hit?", "How long are you here?", all with Not now) may stand in front of Apple's
 * question, so the tap on Up to hit, I'm playing here or Show friends asks Apple straight away, and the card follows
 * Apple's answer (which Apple allows). It shares nothing: it only asks whether the phone may know where it is.
 * 'granted' or 'denied': Apple asked, and that was the answer. null: nothing was asked (Android, the website, or a
 * phone that already answered), so the flow goes on exactly as before; anything going wrong is null too, never a crash.
 */
export function appleLocationFirst(): Promise<'granted' | 'denied' | null> {
  if (Platform.OS !== 'ios') return Promise.resolve(null);
  if (appleAsking) return appleAsking;
  const ask = (async (): Promise<'granted' | 'denied' | null> => {
    try {
      if ((await Location.getForegroundPermissionsAsync()).status !== Location.PermissionStatus.UNDETERMINED) return null;
      return (await Location.requestForegroundPermissionsAsync()).granted ? 'granted' : 'denied';
    } catch {
      return null;
    }
  })();
  appleAsking = ask;
  void ask.then(() => { if (appleAsking === ask) appleAsking = null; });
  return ask;
}

/**
 * Where the device last said it was, if that is at most `maxMs` old: this session's own last answer, else (on a
 * phone) the one the phone itself keeps. Never asks anything and never waits for a new reading; null otherwise.
 */
export async function recentPosition(maxMs: number): Promise<{ lat: number; lng: number; accuracy?: number } | null> {
  if (lastFix && Date.now() - lastFix.at <= maxMs) return { lat: lastFix.lat, lng: lastFix.lng, accuracy: lastFix.accuracy };
  if (Platform.OS === 'web') return null;
  try {
    if (!(await Location.getForegroundPermissionsAsync()).granted) return null;
    const last = await Location.getLastKnownPositionAsync({ maxAge: maxMs });
    return last ? { lat: last.coords.latitude, lng: last.coords.longitude, accuracy: last.coords.accuracy ?? undefined } : null;
  } catch {
    return null;
  }
}
