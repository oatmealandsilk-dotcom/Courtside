import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import type { Href } from 'expo-router';

import type { TrackerId } from '@/data/types';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';
import { connectChoices, useAutoLog, type AutoLog, type ConnectSource } from './autoLog';
import { isDemo, isTracker, knownTennisFlags, tennisFlags, TRACKERS } from './flags';
import { knownTrackerStatus, trackerStatus } from './trackers';

/*
 * "Let your watch log it" (owner, Dec 16: "if someone cliciks session they should immediatly get a page that
 * nudges"). Only 28 of 113 accounts have a watch connected. Now a player with nothing connected who taps to start
 * or log a session gets one page first (app/watch-nudge): what their watch would do for them (the session logs
 * itself, with its time, heart rate and calories), the choices this phone can connect, one big button, and
 * "Not now, log it myself", which goes straight on to the session they tapped. Connecting goes on to it too.
 *
 * Where: the three session pages themselves (the Session sheet, Start a session, Log a session by hand), so every
 * button and link that opens them is covered, without touching each one. Never for someone with a watch connected
 * (or who connected one and turned its sessions off: their choice), never while a session is going, never for a
 * guest, never for a tracker's session waiting to be logged, a session being edited, or the live session's Finish.
 *
 * How often (per account, on this phone): every tap for the first FREE_TAPS times it shows, then at most once every
 * AGAIN_MS. A page it sent on (?nudged=1) never shows it again, so + → Session → Start shows it once, not twice.
 * Pages opened in the middle of something send ?nudged=1 too, so it never cuts in there: the post composer's "Add
 * session stats" → Log a session (pick-session), and the log sheet a reload falls back to after a live session's
 * Finish (compose ToLogSheet).
 *
 * iPhone and iPad (Apple's 5.1.1(iv), build 22 review, Nov 12): where Apple Health is the choice, Apple's own Health
 * sheet comes next, so the page may have no way to close it or put it off: its one button says "Continue", goes to
 * Apple's sheet (where the no is given), and then on to the session whatever the answer, exactly as sign-up's
 * auto-log page (approved in build 31). Never a block: Apple's sheet always lets them say no, and the session
 * follows either way. Android and the website get "Not now, log it myself".
 *
 * SESSION_NUDGE_FOR: 'admins' to try it, 'everyone' (the owner asked for everyone). The demo (no Supabase) shows it
 * to everyone once it is on. Undo: SESSION_NUDGE_LOOK = 'off', then an update: every session page opens exactly as
 * before (the nudged=1 the page adds is read by nothing else).
 */
export const SESSION_NUDGE_LOOK: 'on' | 'off' = 'on';
export const SESSION_NUDGE_FOR: 'admins' | 'everyone' = 'everyone';

/** Shown on every session tap this many times, then at most once a week. */
export const FREE_TAPS = 3;
/** After the first FREE_TAPS, at most once in this long. */
export const AGAIN_MS = 7 * 86_400_000;

/** The pages it may send on to, and only these (an address from a link can never send anyone elsewhere). */
const SESSION_PAGES = ['/start-session', '/new-session', '/log-session'] as const;

type Saved = { shown: number; lastAt: number };
const keyOf = (id: string) => `courtside.session-nudge.v1.${id}`;
const saved = new Map<string, Saved>();
const reading = new Set<string>();

/** Read this account's count ahead of time (as the tabs open), so a session tap knows at once and never waits. */
export function warmSessionNudge(id: string) {
  // Which trackers' sign-ins the server has open, asked now where any tracker's switch is on (Fitbit's is already
  // asked as the tabs open), so Oura or Polar can be among the choices at a tap.
  void tennisFlags(id).then((f) => (TRACKERS.some((t) => onFor(f, t)) ? trackerStatus(id) : undefined)).catch(() => undefined);
  if (saved.has(id) || reading.has(id)) return;
  reading.add(id);
  void AsyncStorage.getItem(keyOf(id))
    .then((raw) => {
      const got = raw ? (JSON.parse(raw) as Partial<Saved>) : {};
      const early = saved.get(id);
      const shown = Number.isFinite(got.shown) ? Number(got.shown) : 0;
      const lastAt = Number.isFinite(got.lastAt) ? Number(got.lastAt) : 0;
      saved.set(id, early ? { shown: Math.max(shown, early.shown), lastAt: Math.max(lastAt, early.lastAt) } : { shown, lastAt });
    })
    // Unreadable: taken as already shown this week, so it rests rather than shows over a count it cannot read.
    .catch(() => { if (!saved.has(id)) saved.set(id, { shown: FREE_TAPS, lastAt: Date.now() }); })
    .finally(() => { reading.delete(id); });
}

/** Its turn: still in the first FREE_TAPS, or a week since it last showed. Not read yet: not its turn (never waited for). */
function due(id: string): boolean {
  const s = saved.get(id);
  if (!s) return false;
  return s.shown < FREE_TAPS || Date.now() - s.lastAt >= AGAIN_MS;
}

/**
 * It came up for this account in the last LATELY_MS: "Want this to log itself next time?" (afterLogConnect) then stays
 * away, so a player who has just said Not now here and logged by hand is never asked again about it a minute later.
 */
export const LATELY_MS = 60 * 60_000;
export function nudgedLately(id: string): boolean {
  const s = saved.get(id);
  return !!s && s.lastAt > 0 && Date.now() - s.lastAt < LATELY_MS;
}

/** The page came up: counted once. */
export function noteNudgeShown(id: string) {
  const s = saved.get(id) ?? { shown: 0, lastAt: 0 };
  const next = { shown: s.shown + 1, lastAt: Date.now() };
  saved.set(id, next);
  void AsyncStorage.setItem(keyOf(id), JSON.stringify(next)).catch(() => undefined);
}

/**
 * The demo website only (no Supabase): ?nudge=iphone shows the page as an iPhone does (Apple Health, Continue, no
 * Not now), kept for the visit, for the owner's pictures. Never read with a server.
 */
function demoIphone(): boolean {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    const asked = new URLSearchParams(window.location?.search ?? '').get('nudge');
    if (asked) window.sessionStorage.setItem('courtside-demo-nudge', asked);
    return window.sessionStorage.getItem('courtside-demo-nudge') === 'iphone';
  } catch {
    return false;
  }
}
const DEMO_IPHONE = demoIphone();

/** The page is drawn as an iPhone's: Apple's Health sheet may come next (an iPhone or iPad, or the demo's ?nudge=iphone). */
export const nudgeAsIphone = () => Platform.OS === 'ios' || DEMO_IPHONE;

/** Something the page can connect: what the Connect cards offer, and the other trackers (Oura, Polar). */
export type NudgeSource = ConnectSource | TrackerId;

/** A tracker's switch, read by its own name (TennisFlags has one per tracker). */
const onFor = (flags: object, t: TrackerId) => (flags as Record<string, unknown>)[t] === true;

/**
 * The trackers past Fitbit (Oura, Polar) that can be connected here: their switch on for this player and their sign-in
 * open on the server (the Health page's own rule). Only from what is already known, never waited for; not heard yet: none.
 */
function moreTrackers(userId: string | null): TrackerId[] {
  const flags = knownTennisFlags(userId);
  const demo = isDemo(userId);
  const open: Partial<Record<string, boolean>> | null = demo ? null : knownTrackerStatus();
  if (!flags) return [];
  return TRACKERS.filter((t) => t !== 'fitbit' && onFor(flags, t) && (demo || open?.[t] === true));
}

/**
 * What the page offers on this phone: Apple Health alone on an iPhone where it can be connected (its sheet comes
 * next, so nothing beside it); else WHOOP, Fitbit, Oura and Polar where the server has them set up and switched on for
 * this player. A browser never offers Apple Health (the demo website shows it in other places, for its flow): it can
 * only be connected on an iPhone. Every tracker signs in through a browser tab, so the website offers them too.
 */
export function nudgeChoices(auto: Pick<AutoLog, 'apple' | 'whoop' | 'fitbit'>, userId: string | null): NudgeSource[] {
  const all: NudgeSource[] = [...connectChoices(auto), ...moreTrackers(userId)];
  if (nudgeAsIphone() && all.includes('apple-health')) return ['apple-health'];
  return Platform.OS === 'web' ? all.filter((c) => c !== 'apple-health') : all;
}

/** A session page's own address with its params, for the page to go on to ("/start-session?courtId=…"). */
export function sessionHref(pathname: (typeof SESSION_PAGES)[number], params: Record<string, string | string[] | undefined>): string {
  const q = Object.entries(params)
    .filter(([k, v]) => k !== 'nudged' && typeof v === 'string' && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v as string)}`);
  return q.length ? `${pathname}?${q.join('&')}` : pathname;
}

/** Where the page goes on to: the session page it was sent from, marked so it never shows again there. Null: none given. */
export function onwardHref(then: string | undefined): Href | null {
  if (!then) return null;
  const path = then.split('?')[0];
  if (!(SESSION_PAGES as readonly string[]).includes(path)) return null;
  return `${then}${then.includes('?') ? '&' : '?'}nudged=1` as Href;
}

/**
 * Called by a session page as it opens: the page to show first, or null to open as it always has. Decided once,
 * from what is already known (never waited for), so the session page never shows and then jumps away.
 * `then`: the session page's own address (sessionHref). `skip`: this opening is never one to nudge (sent on by
 * the page already, a tracker's session, an edit, the live session's Finish).
 */
export function useSessionNudge(then: () => string, skip: boolean): Href | null {
  const auto = useAutoLog();
  const { currentUserId, currentUser, isGuest, liveSession, liveSessionRead, integrations } = useApp();
  useEffect(() => { if (currentUserId) warmSessionNudge(currentUserId); }, [currentUserId]);
  const [to] = useState<Href | null>(() => {
    if (SESSION_NUDGE_LOOK !== 'on' || skip || !currentUserId || isGuest) return null;
    if (isSupabaseConfigured && (SESSION_NUDGE_FOR as string) !== 'everyone' && !currentUser?.isAdmin) return null;
    // A session going, or finished and not logged yet: never in the middle of one. Not read from the phone yet (a tap
    // straight after a cold start): not known, so not asked.
    if (liveSession || !liveSessionRead) return null;
    if (!auto.ready || auto.connected) return null;
    // Connected once and its sessions turned off: their choice, never asked over it.
    if (integrations.some((i) => i.connected && (i.provider === 'apple-health' || i.provider === 'whoop' || isTracker(i.provider)))) return null;
    if (!nudgeChoices(auto, currentUserId).length || !due(currentUserId)) return null;
    return { pathname: '/watch-nudge', params: { then: then() } } as Href;
  });
  return to;
}
