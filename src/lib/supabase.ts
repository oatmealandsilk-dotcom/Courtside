import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';
import { loginStore, type DeviceStore, type LeavingLogin } from '@/lib/loginStore';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/**
 * The Supabase client, or null when the project is not configured — in which
 * case the app runs entirely on its fixtures, exactly as it did before.
 *
 * Sessions persist in AsyncStorage on the phone and localStorage on the web.
 * Token refresh only runs on the web: on native it needs an AppState hook,
 * which src/store/AppContext.tsx wires up.
 */
if ((!url || !key) && !__DEV__) {
  // A production build without these silently ships the demo sign-in.
  console.error('[supabase] EXPO_PUBLIC_SUPABASE_URL / _KEY are not set — running in demo mode.');
}

/** Where the login is kept on the device. Named after the project, not the address, so moving to auth.courtsidebase.com signs nobody out. */
const AUTH_STORAGE_KEY = 'sb-cgitvbnvchmofqkhtlml-auth-token';

/**
 * How long one read from the database may go without an answer. A request stuck on a dead connection used to hold the
 * opening load, and the bare logo with it, for as long as the phone would wait: a minute on an iPhone, no limit in a
 * browser. Only the wait for an answer to begin is limited: one that is coming, however slowly, is let come.
 */
export const READ_LIMIT_MS = 30_000;
const READ_LIMIT = 'no answer in time';
/** Whether a read was given up for want of an answer in time (readsInTime), rather than failed or refused. */
export const gaveUpWaiting = (error: unknown): boolean => {
  const said = (error as { message?: unknown } | null | undefined)?.message;
  return typeof said === 'string' && said.includes(READ_LIMIT);
};

/**
 * The app's requests as they are, but a read (a GET of the database's tables) with no answer by READ_LIMIT_MS is given up.
 * Nothing else has a limit: never a save, an upload, a function of the database's, or signing in, where giving up would
 * leave it unknown whether it went through.
 */
const readsInTime: typeof fetch = async (input, init) => {
  const address = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const method = init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET');
  if (method.toUpperCase() !== 'GET' || !address.startsWith(`${url}/rest/v1/`) || address.startsWith(`${url}/rest/v1/rpc/`)) return fetch(input, init);
  const stop = new AbortController();
  // Whoever asked can still call it off themselves.
  const asked = init?.signal;
  const calledOff = () => stop.abort();
  if (asked?.aborted) stop.abort(); else asked?.addEventListener('abort', calledOff);
  let late = false;
  let due = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = () => {
    due = Date.now() + READ_LIMIT_MS;
    timer = setTimeout(() => {
      // Long past it: the phone was asleep or the app away, with its clock stopped. The time away is not the server's, so it starts over.
      if (Date.now() - due > 3000) { wait(); return; }
      late = true;
      stop.abort();
    }, READ_LIMIT_MS);
  };
  wait();
  try {
    return await fetch(input, { ...init, signal: stop.signal });
  } catch (error) {
    // Called an abort, so it is not asked three times more by the library (30 s each): whoever asked decides that.
    if (late) throw Object.assign(new Error(READ_LIMIT), { name: 'AbortError' });
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
    asked?.removeEventListener('abort', calledOff);
  }
};

const suspendedListeners = new Set<() => void>();
/** Told each time the database turns something down because this account is suspended (its one word for it, whatever was tried). */
export function onSuspended(fn: () => void): () => void {
  suspendedListeners.add(fn);
  return () => { suspendedListeners.delete(fn); };
}
/** The one place the database says it about somebody else: the person being added to a group's own chat. Whoever asks sorts it out (addGroupMembers). */
const SAID_OF_THEM = /\/rpc\/add_group_members(\?|$)/;
/** Whether an error is that refusal. */
export const isSuspendedRefusal = (error: unknown): boolean => (error as { message?: unknown } | null | undefined)?.message === 'suspended';

/** What the sign-in server says of a login that is over, asked to renew it or whose it is. */
const LOGIN_OVER = /"(?:error_)?code"\s*:\s*"(?:refresh_token_not_found|refresh_token_already_used|session_not_found|session_expired|user_not_found)"/;
const ASKED_OF_LOGIN = /\/auth\/v1\/(?:token\?grant_type=refresh_token|user(?:\?|$))/;
let over: { id: string; at: number } | null = null;
/**
 * The account whose login on this device the sign-in server itself has just said is over (logged out everywhere from another
 * device, the account deleted), told once. Null for one that went any other way: no connection, or a server too busy to
 * look, says nothing about a login, and one logged out in another tab has been seen to there.
 */
export function takeLoginOver(): string | null {
  const id = over && Date.now() - over.at < 60_000 ? over.id : null;
  over = null;
  return id;
}

/** Every request, with those two answers heard here, before whoever asked has theirs: they only know it did not go through. */
const appFetch: typeof fetch = async (input, init) => {
  const answer = await readsInTime(input, init);
  if (answer.status >= 400 && answer.status < 500) {
    const address = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const said = SAID_OF_THEM.test(address) ? '' : await answer.clone().text().catch(() => '');
    if (/"message"\s*:\s*"suspended"/.test(said)) suspendedListeners.forEach((fn) => fn());
    if (LOGIN_OVER.test(said) && ASKED_OF_LOGIN.test(address)) {
      // Only of the login kept here now: another tab may have logged somebody else in since it was asked.
      const kept = await keptLogin();
      const asked = JSON.stringify([init?.headers, init?.body]);
      if (kept?.tokens.some((token) => asked.includes(token))) over = { id: kept.id, at: Date.now() };
    }
  }
  return answer;
};

/** The saved copies of what was on screen (data/snapshot): the only big things kept, and only there to make the next open quicker. */
const SAVED_COPIES = /^courtside-(snapshot|mapcopy)-/;
/**
 * The browser's own storage; null when it may not be written to (some private windows), where the library keeps the login
 * in the page's memory. A login always finds room in it: the saved copies make way (with several accounts' there, logging
 * in could say "The quota has been exceeded").
 */
const browserStorage = (): DeviceStore | null => {
  const setItem = (k: string, value: string) => {
    const kept = window.localStorage;
    try { kept.setItem(k, value); } catch {
      Object.keys(kept).filter((name) => SAVED_COPIES.test(name)).forEach((name) => kept.removeItem(name));
      kept.setItem(k, value);
    }
  };
  try {
    setItem('courtside-probe', '1');
    window.localStorage.removeItem('courtside-probe');
    return { getItem: (k) => window.localStorage.getItem(k), setItem, removeItem: (k) => window.localStorage.removeItem(k) };
  } catch { return null; }
};
const device = Platform.OS === 'web' ? browserStorage() : AsyncStorage;
const logins = url && key && device ? loginStore(device, AUTH_STORAGE_KEY, Platform.OS === 'web') : null;

const endAddressWith = (end: string) => window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${end}`);
// Back from Google or from a link in an email (kept aside in public/index.html): the library looks for it on the address, as
// it is made, so it is there for just that moment.
const cameWith = Platform.OS === 'web' && typeof window !== 'undefined' ? (window as { __cameWith?: string }).__cameWith : undefined;
if (cameWith && url && key) endAddressWith(cameWith);

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        global: { fetch: appFetch },
        auth: {
          storage: logins?.storage,
          storageKey: AUTH_STORAGE_KEY,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: Platform.OS === 'web',
        },
      })
    : null;

/** In a browser: this page was opened by coming back from Google or from a link in an email, which logs in. */
export const cameWithLogin = !!supabase && Platform.OS === 'web' && /[#&]access_token=/.test(window.location.hash);
if (cameWithLogin) {
  // The library has read it by now (above), so the address is the page's own again before any page is drawn.
  const { hash, pathname, search } = window.location;
  const came = new URLSearchParams(hash.slice(1));
  endAddressWith('');
  void (async () => {
    let { error } = await supabase!.auth.initialize();
    // No connection to check it by just now: tried again by itself, unless somebody has logged in by then.
    for (const wait of [2000, 5000, 15_000]) {
      if (!error || !isAuthRetryableFetchError(error)) return;
      await new Promise((next) => setTimeout(next, wait));
      if (await keptLogin()) return;
      ({ error } = await supabase!.auth.setSession({ access_token: came.get('access_token') ?? '', refresh_token: came.get('refresh_token') ?? '' }));
      // (The page for a new password has nothing for a visitor and was left by then: it is opened again.)
      if (!error && came.get('type') === 'recovery') window.location.replace(`${pathname}${search}`);
    }
  })();
}

export const isSupabaseConfigured = supabase !== null;

/**
 * Logging out begins: the login is off this device at once (in a browser within this very call), and only this page can
 * still ask the server something with it, until loginLeft (see loginStore). The site's other tabs hear of it now too, the
 * way the library tells them at the end, so none of them goes on as an account it can save nothing for (Add an account
 * told them nothing).
 */
export function takeLoginOff(): Promise<LeavingLogin | null> {
  const off = logins?.takeOff() ?? Promise.resolve(null);
  if (logins && Platform.OS === 'web') {
    try { (supabase!.auth as unknown as { broadcastChannel?: BroadcastChannel | null }).broadcastChannel?.postMessage({ event: 'SIGNED_OUT', session: null }); } catch { /* they hear it at the end */ }
  }
  return off.catch(() => null);
}
/** Nothing more is asked with a login on its way out. Gives back what it was, for ending it on the server. */
export const stopLogin = (out: LeavingLogin | null) => (out ? logins?.stop(out) ?? null : null);
/** It has left (stopLogin, and the library told). */
export const loginLeft = (out: LeavingLogin | null) => { if (out) logins?.left(out); };
/** A saved account is picked again: its login is kept as any other, also while it was still on its way out. */
export const loginComesBack = (login: { access_token: string; refresh_token: string }) => logins?.comesBack(login);
/** Whether this login was logged out of here since the app opened. */
export const loginWasLeft = (login: { refresh_token: string }): boolean => !!logins?.wasLeft(login);
/** In a browser: a login another tab speaks of that this device does not keep (any more), as when it is being logged out there. */
export const loginNotKept = (login: { access_token: string; refresh_token: string }): boolean => !!logins && !logins.keeps(login);
/** In a browser: whether another tab logged this one in, rather than this page. */
export const loginFromElsewhere = (login: { access_token: string; refresh_token: string }): boolean => !!logins?.fromElsewhere(login);

/**
 * The account whose login this device keeps, read straight from where it is kept, without the
 * check against the server that getSession makes (after an hour away, a trip to renew it). Only
 * ever a hint for opening on last time's saved copy; the check still decides (see AppContext).
 */
export async function storedLoginId(): Promise<string | null> {
  return supabase ? (await keptLogin())?.id ?? null : null;
}
/** Whose login that is, and the two keys it is made of. */
async function keptLogin(): Promise<{ id: string; tokens: string[] } | null> {
  try {
    const raw = Platform.OS === 'web' ? window.localStorage.getItem(AUTH_STORAGE_KEY) : await AsyncStorage.getItem(AUTH_STORAGE_KEY);
    const kept = raw ? (JSON.parse(raw) as { user?: { id?: unknown }; refresh_token?: unknown; access_token?: unknown }) : null;
    if (typeof kept?.user?.id !== 'string' || typeof kept.refresh_token !== 'string') return null;
    return { id: kept.user.id, tokens: [kept.refresh_token, kept.access_token].filter((t): t is string => typeof t === 'string' && !!t) };
  } catch { return null; }
}

/** In a browser: whether a login (or the demo's ?as= one) is already kept, known before anything loads. */
export function storedLoginNow(): boolean {
  if (Platform.OS !== 'web') return false;
  try {
    return supabase ? !!window.localStorage.getItem(AUTH_STORAGE_KEY) : !!(new URLSearchParams(window.location.search).get('as') || window.sessionStorage.getItem('courtside-demo-as'));
  } catch { return false; }
}

let throwaways = 0;
/**
 * A client that keeps nothing (no storage, no timers), for one job: checking
 * a saved login before it replaces the one in use (Switch account). Its
 * session lives only in its own memory and goes with it, and it never signs
 * out (that would end the login being checked). Each gets its own name, so
 * Supabase never takes two of them for the same client.
 */
export function throwawayAuthClient(): SupabaseClient | null {
  if (!url || !key) return null;
  throwaways += 1;
  return createClient(url, key, {
    auth: { storageKey: `courtside-check-${throwaways}`, persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Where the Android Google sign-in helper keeps its one-time secret (and nothing else for long). */
export const ANDROID_OAUTH_KEY = 'courtside-android-oauth';
let androidOAuth: SupabaseClient | null | undefined;

/**
 * Android only (Oct 5): a second, short-lived client used for one thing,
 * Continue with Google, so that sign-in uses PKCE. With it, the address
 * Google sends the phone back to carries only a one-time code, useless
 * without a secret kept on this phone; the usual way carried the login
 * itself, and on Android any app can claim the courtside:// address. The
 * session it gets is handed straight to the main client (setSession) and its
 * own copy is wiped. The main client stays as it is: password reset,
 * sign-up confirmation and email change open the website, which could not
 * know this phone's secret. Never signs out (that would end the shared login).
 */
export function androidOAuthClient(): SupabaseClient | null {
  if (Platform.OS !== 'android' || !url || !key) return null;
  if (androidOAuth === undefined) {
    androidOAuth = createClient(url, key, {
      auth: {
        flowType: 'pkce',
        storage: AsyncStorage,
        storageKey: ANDROID_OAUTH_KEY,
        // Kept on the phone, so a sign-in finishes even if Android closed the app while Google was open.
        persistSession: true,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return androidOAuth;
}
