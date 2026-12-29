import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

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

/** Every request, with that one refusal heard here, before whoever asked has its answer: they only know it did not go through. */
const appFetch: typeof fetch = async (input, init) => {
  const answer = await readsInTime(input, init);
  if (answer.status >= 400 && answer.status < 500 && suspendedListeners.size) {
    const address = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const said = SAID_OF_THEM.test(address) ? '' : await answer.clone().text().catch(() => '');
    if (/"message"\s*:\s*"suspended"/.test(said)) suspendedListeners.forEach((fn) => fn());
  }
  return answer;
};

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        global: { fetch: appFetch },
        auth: {
          storage: Platform.OS === 'web' ? undefined : AsyncStorage,
          storageKey: AUTH_STORAGE_KEY,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: Platform.OS === 'web',
        },
      })
    : null;

export const isSupabaseConfigured = supabase !== null;

/**
 * The account whose login this device keeps, read straight from where it is kept, without the
 * check against the server that getSession makes (after an hour away, a trip to renew it). Only
 * ever a hint for opening on last time's saved copy; the check still decides (see AppContext).
 */
export async function storedLoginId(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const raw = Platform.OS === 'web' ? window.localStorage.getItem(AUTH_STORAGE_KEY) : await AsyncStorage.getItem(AUTH_STORAGE_KEY);
    const kept = raw ? (JSON.parse(raw) as { user?: { id?: unknown }; refresh_token?: unknown }) : null;
    return kept && typeof kept.user?.id === 'string' && typeof kept.refresh_token === 'string' ? kept.user.id : null;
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
