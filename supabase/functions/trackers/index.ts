// CourtSide ↔ Fitbit, Oura, Polar and COROS — one Supabase Edge Function for all four.
// Fitbit goes through Google's Health API since Oct 10, 2026 (owner, Oct 10:
// "Also can we make fibit work too"): Fitbit's own Web API shuts on Oct 30,
// 2026, and a Fitbit now signs in with the Google account it belongs to.
// COROS since Dec 16 (owner: "corous needs to be another build we add for like
// linking health tracker"), through COROS's Partner API, which COROS opens
// only after approving CourtSide: its addresses are in workouts.ts's COROS
// block, marked "CONFIRM against COROS's API docs after approval".
//
// Each tracker only brings in tennis sessions, the same way WHOOP's do
// (migration 58): its tennis workouts are read and filed with
// record_activity, so the same checks, the same duplicate rule (the same
// match from two trackers files one alert) and the same 30 days apply.
// A tracker whose keys are not in the server's secrets yet answers
// {on: false}, and the app does not list it at all (Oct 4: no "Coming soon"
// rows for Apple's review to find).
//
// Paths:
//   /status             — which trackers are set up: {fitbit: {on}, oura: {on}, polar: {on}, coros: {on}}
//   /start              — (signed-in) {provider, back}: the tracker's sign-in page,
//                         good for ten minutes. {on: false} when it is not set up
//                         or its switch is off for this person
//   /callback/<provider> — the tracker sends the browser back here; the code
//                         becomes keys, which wait (?tracker=pending&p=…&n=…)
//                         until the phone that started it collects them.
//                         Fitbit: ?tracker=notlinked when the Google account
//                         has no Google Health profile yet (or is an old
//                         Fitbit login), ?tracker=unavailable when Google has
//                         not let CourtSide's project in
//   /finish             — (signed-in) {n}: that phone collects the sign-in, as the
//                         same player. Only then is the tracker put on the account
//                         (so a sign-in link sent to someone else can never put
//                         their tracker on the sender's account), and the past
//                         30 days are looked through for tennis (Oct 24; was a week)
//   Sync problems go to app_errors (screen 'trackers', message '[trackers] …').
//   /sync               — (signed-in) {provider, days?}: tennis in the last 36
//                         hours (or `days`, at most 30; 30 while nothing has
//                         come from that tracker yet). Answers {fresh, days}:
//                         the sessions it just filed and how many days it
//                         looked back. The app asks when it opens, at most
//                         hourly, and on "Sync now". Always quiet (the phone
//                         shows its own banner)
//   /sync-all           — (the server's hourly pg_cron job only, migration 184:
//                         header x-courtside-sync = Vault "trackers_sync_secret")
//                         the same 36-hour look for every connection that reads
//                         tennis, 4 at a time, for at most 100 s, with the
//                         lock-screen alert on for sessions of 20 minutes or
//                         more. Answers 202 at once and carries on. Owner, Oct 24:
//                         "Do auto sync"
//   /disconnect        — (signed-in) {provider}: tells the tracker, removes what
//                         it sent (forget_tracker_data), forgets the keys
//
// Deploy:   supabase functions deploy trackers --no-verify-jwt
//           (the trackers' redirects carry no app token; /start, /finish,
//            /sync and /disconnect check the person's token themselves;
//            /sync-all checks the scheduler's secret).
//           Run migration 69 first; 183 and 184 for the hourly run; 234 for COROS.
// Secrets:  FITBIT_CLIENT_ID / FITBIT_CLIENT_SECRET (a Google Cloud OAuth
//           client of type "Web application", with the Google Health API
//           switched on), OURA_CLIENT_ID / OURA_CLIENT_SECRET,
//           POLAR_CLIENT_ID / POLAR_CLIENT_SECRET,
//           COROS_CLIENT_ID / COROS_CLIENT_SECRET (COROS's Client ID and
//           Secret, after it approves CourtSide; COROS_API_HOST, optional,
//           points at COROS's test server instead).
//           Any pair left out keeps that tracker hidden in the app.
// Redirect URL to give each tracker:
//           https://auth.courtsidebase.com/functions/v1/trackers/callback/<provider>
//           (TRACKERS_CALLBACK_BASE overrides the part before /callback).
// Full steps for the owner: docs/trackers-setup.md.
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  isProvider, PROVIDERS, type ProviderId, type Session,
  fitbitCounts, fitbitFromOtherApp, fitbitSession, type FitbitExercise,
  ouraIsTennis, ouraSession, type OuraBeat, type OuraWorkout,
  polarIsTennis, polarSession, type PolarExercise,
  COROS, corosCounts, corosKeyRefused, corosKind, corosList, corosMore, corosOk, corosSays, corosSession,
} from './workouts.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const BASE = (Deno.env.get('TRACKERS_CALLBACK_BASE') ?? 'https://auth.courtsidebase.com/functions/v1/trackers').replace(/\/+$/, '');
const redirectFor = (p: ProviderId) => `${BASE}/callback/${p}`;

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NAME: Record<ProviderId, string> = { fitbit: 'Fitbit', oura: 'Oura', polar: 'Polar', coros: 'COROS' };

/** Each tracker's addresses and how it signs in. */
type Config = {
  auth: string; token: string; scope: string;
  /** Fitbit's sign-in (Google's) takes PKCE as well as the secret. */
  pkce: boolean;
  /** The secret goes in a Basic header (Polar) rather than the form (Google for Fitbit, Oura). */
  basic: boolean;
  /** More for the sign-in page's address, when the tracker needs it. */
  extra?: Record<string, string>;
  /** Where a refresh goes, when not to `token` (COROS). */
  refresh?: string;
  /** How long before a key runs out it is refreshed (COROS's 30-day keys: days early, so a missed hour never loses one). */
  refreshEarlyMs?: number;
  id: string; secret: string;
};
const env = (k: string) => (Deno.env.get(k) ?? '').trim();
/**
 * What CourtSide asks Google for, both read-only: workouts (with their
 * average heart rate, zones and calories), and heart rate, for a session's
 * highest beat. The player may untick either on Google's page.
 */
const FITBIT_WORKOUTS = 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly';
const FITBIT_HEART = 'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly';
const GOOGLE_HEALTH = 'https://health.googleapis.com/v4/users/me';
/** COROS's server: its live one, or its test server while COROS_API_HOST says so. */
const COROS_HOST = (env('COROS_API_HOST') || COROS.host).replace(/\/+$/, '');
const CONFIG: Record<ProviderId, Config> = {
  // FITBIT_CLIENT_ID / FITBIT_CLIENT_SECRET now hold a Google Cloud OAuth client's (docs/trackers-setup.md).
  // A refresh key comes only with access_type=offline, and on a second sign-in (after Disconnect) only when
  // Google asks again (consent); select_account lets someone with two Google accounts pick their Fitbit's.
  fitbit: {
    auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: `${FITBIT_WORKOUTS} ${FITBIT_HEART}`,
    pkce: true, basic: false, extra: { access_type: 'offline', prompt: 'consent select_account' },
    id: env('FITBIT_CLIENT_ID'), secret: env('FITBIT_CLIENT_SECRET'),
  },
  oura: { auth: 'https://cloud.ouraring.com/oauth/authorize', token: 'https://api.ouraring.com/oauth/token', scope: 'workout heartrate', pkce: false, basic: false, id: env('OURA_CLIENT_ID'), secret: env('OURA_CLIENT_SECRET') },
  polar: { auth: 'https://flow.polar.com/oauth2/authorization', token: 'https://polarremote.com/v2/oauth2/token', scope: 'accesslink.read_all', pkce: false, basic: true, id: env('POLAR_CLIENT_ID'), secret: env('POLAR_CLIENT_SECRET') },
  // Every COROS address comes from workouts.ts's COROS block (CONFIRM against COROS's API docs after approval).
  coros: {
    auth: `${COROS_HOST}${COROS.authorize}`, token: `${COROS_HOST}${COROS.token}`, refresh: `${COROS_HOST}${COROS.refresh}`, scope: COROS.scope,
    pkce: false, basic: false, refreshEarlyMs: 3 * 86_400_000,
    id: env('COROS_CLIENT_ID'), secret: env('COROS_CLIENT_SECRET'),
  },
};
const isSetUp = (p: ProviderId) => !!(CONFIG[p].id && CONFIG[p].secret);

/** Who is asking, from the app's own token. */
async function whoIs(req: Request): Promise<string | null> {
  const bearer = req.headers.get('authorization')?.replace(/^Bearer /i, '');
  if (!bearer) return null;
  const { data } = await admin.auth.getUser(bearer);
  return data.user?.id ?? null;
}

// ------------------------------------------------- signed state, and PKCE
const key = crypto.subtle.importKey('raw', new TextEncoder().encode(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const mac = async (text: string) => b64(await crypto.subtle.sign('HMAC', await key, new TextEncoder().encode(text)));
type State = { uid: string; back: string; p: ProviderId; n: string; exp: number };
async function sign(payload: State) { const body = b64(new TextEncoder().encode(JSON.stringify(payload))); return `${body}.${await mac(body)}`; }
async function open(state: string): Promise<State | null> {
  const [body, sig] = state.split('.');
  if (!body || !sig) return null;
  try {
    if (!(await crypto.subtle.verify('HMAC', await key, unb64(sig), new TextEncoder().encode(body)))) return null;
    return JSON.parse(new TextDecoder().decode(unb64(body)));
  } catch { return null; }
}
/** Fitbit's (Google's) PKCE secret for one sign-in, worked out again from its code rather than stored or sent anywhere. */
const verifierFor = (n: string) => mac('pkce:' + n);
const challengeOf = async (verifier: string) => b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));

const SIGN_IN_MS = 10 * 60_000;
/**
 * Only the app's own addresses may be returned to. Expo Go's addresses only
 * while ALLOW_DEV_RETURN=1 is set (testing): anyone can open one of those, so
 * in production a sign-in's pick-up code could otherwise be sent to a stranger.
 */
const DEV_RETURN = Deno.env.get('ALLOW_DEV_RETURN') === '1';
const safeBack = (back: string) =>
  /^(courtside:\/\/|https:\/\/app\.courtsidebase\.com\/)/.test(back)
  || (DEV_RETURN && /^(exps?:\/\/[a-z0-9-]+\.exp\.direct\/|exps?:\/\/(localhost|\d{1,3}(\.\d{1,3}){3}):\d+\/)/.test(back))
    ? back : 'courtside://health';

// --------------------------------------------------------------------- keys
/** What a sign-in gave: kept in tracker_pending until collected, then in tracker_tokens. */
type Answer = { access_token: string; refresh_token: string | null; expires_at: string | null; scope: string | null; member: string | null };

/** One call to a tracker's token address. The answer's body, or an error word (and the HTTP status, when the tracker answered). */
async function tokenCall(p: ProviderId, form: Record<string, string>): Promise<{ ok: true; t: Record<string, unknown> } | { ok: false; error: string; status?: number }> {
  const c = CONFIG[p];
  const headers: Record<string, string> = { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' };
  if (c.basic) headers.authorization = 'Basic ' + btoa(`${c.id}:${c.secret}`);
  const body = new URLSearchParams(c.basic ? form : { ...form, client_id: c.id, client_secret: c.secret });
  const refreshing = form.grant_type === 'refresh_token';
  let res: Response;
  try { res = await fetch(refreshing && c.refresh ? c.refresh : c.token, { method: 'POST', headers, body, signal: AbortSignal.timeout(10_000) }); } catch (e) { console.error(`[trackers] ${p} token`, e); return { ok: false, error: 'network' }; }
  const t = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (res.ok && typeof t.access_token === 'string') return { ok: true, t };
  // COROS's refresh may lengthen the key it has rather than send a new one: just {result: '0000'} (CONFIRM after approval).
  if (p === 'coros' && refreshing && res.ok && t.result != null && corosOk(t)) return { ok: true, t };
  // Google (for Fitbit), Oura and Polar say {error}; {errors: [{errorType}]} was Fitbit's own API; COROS {result, message}.
  const errs = (t.errors as { errorType?: string }[] | undefined) ?? [];
  return { ok: false, error: String(t.error ?? errs[0]?.errorType ?? (p === 'coros' && t.result != null ? corosSays(t) : res.status)), status: res.status };
}
const expiry = (t: Record<string, unknown>) => (typeof t.expires_in === 'number' && t.expires_in > 0 ? new Date(Date.now() + t.expires_in * 1000).toISOString() : null);
/** When a new (or lengthened) key runs out: COROS's always does, after COROS.keyDays when its answer does not say. */
const expiryFor = (p: ProviderId, t: Record<string, unknown>) =>
  expiry(t) ?? (p === 'coros' ? new Date(Date.now() + COROS.keyDays * 86_400_000).toISOString() : null);

/** Tennis sessions on or off for this person's tracker (the app offers to turn them on again when off). */
const setReadsWorkouts = (uid: string, p: ProviderId, on: boolean) =>
  admin.from('health_connections').update({ reads_workouts: on }).match({ user_id: uid, provider: p }).then(() => undefined);
/**
 * As far back as a sync looks: record_activity keeps 30 days, and Past
 * workouts shows 31. A sync looks this far on connecting, when asked, and
 * while nothing has come from that tracker yet.
 */
const LOOK_BACK_DAYS = 30;
/** When connecting started looking back LOOK_BACK_DAYS (this deploy): older connections get one catch-up look in /sync. */
const FIRST_LOOK_FROM = '2026-10-24T23:00:00Z';
/**
 * A sync problem, filed with the app's crash reports (app_errors, screen
 * "trackers"), so a check of those finds it without the function's log.
 * Best effort; never the keys.
 */
async function report(uid: string, message: string, onceIn?: { tag: string; hours: number }) {
  try {
    if (onceIn) {
      // At most one of these a player every `hours` (a sync runs hourly).
      const { count } = await admin.from('app_errors').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('screen', 'trackers')
        .like('message', `${onceIn.tag}%`).gte('created_at', new Date(Date.now() - onceIn.hours * 3_600_000).toISOString());
      if ((count ?? 0) > 0) return;
    }
    const { error } = await admin.from('app_errors').insert({ user_id: uid, message: message.slice(0, 2000), screen: 'trackers', platform: 'server', fatal: false });
    if (error) console.error('[trackers] report', error.message);
  } catch { /* best effort */ }
}
/**
 * Whether this connection is still owed its one look back over the whole
 * LOOK_BACK_DAYS: it connected before the 30-day first look (Oct 24) and
 * nothing is kept from this tracker. Once only: the "nothing kept" note
 * (syncTennis) marks that it ran, and anything kept ends it. A newer
 * connection already looked 30 days. Asked by the app's /sync and by the
 * hourly run alike, so whichever comes first does the catch-up (the hourly
 * run often comes first, and its 36-hour look would otherwise keep a session
 * and end the catch-up before days 2 to 30 were ever looked at).
 */
async function catchUpDue(uid: string, p: ProviderId): Promise<boolean> {
  const [{ count, error: e1 }, { data: hc, error: e2 }, { count: looked, error: e3 }] = await Promise.all([
    admin.from('detected_activities').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('source', p),
    admin.from('health_connections').select('connected_at').match({ user_id: uid, provider: p }).maybeSingle(),
    admin.from('app_errors').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('screen', 'trackers').like('message', `[trackers] ${p} nothing kept%`),
  ]);
  // Not sure: no catch-up this time (the next sync asks again).
  if (e1 || e2 || e3) return false;
  const before = !hc?.connected_at || Date.parse(hc.connected_at as string) < Date.parse(FIRST_LOOK_FROM);
  return count === 0 && before && (looked ?? 0) === 0;
}
const unlock = (uid: string, p: ProviderId) => admin.from('tracker_tokens').update({ refresh_lock_until: null }).match({ user_id: uid, provider: p }).then(() => undefined);
const tokenRow = async (uid: string, p: ProviderId) => (await admin.from('tracker_tokens').select('*').match({ user_id: uid, provider: p }).maybeSingle()).data as
  { access_token: string; refresh_token: string | null; expires_at: string | null; member_id: string | null } | null;

/**
 * A working key for this person's tracker, refreshed when it is about to run
 * out or when `stale` (a key the tracker just refused) is still the stored
 * one. Oura invalidates the old refresh key on every refresh, so only the
 * request holding claim_tracker_refresh refreshes; others wait for its key.
 * Google (for Fitbit) keeps the same refresh key and usually sends none back:
 * then the stored one stays. Its sign-in keys last an hour (Fitbit's own
 * lasted eight). Tennis is turned off only when the tracker says the refresh
 * key is dead (Google: "invalid_grant", which is also what a Google project
 * still in Testing says after 7 days), never on a network error. Polar's keys
 * do not run out. COROS's last 30 days and are refreshed 3 days early
 * (refreshEarlyMs): if that early refresh fails, the key still works meanwhile;
 * once it has run out, a refresh COROS still says no to turns tennis off.
 * COROS's refresh may lengthen the same key rather than send a new one.
 */
async function tokensFor(uid: string, p: ProviderId, stale?: string): Promise<{ access: string; member: string | null } | null> {
  for (let i = 0; i < 6; i += 1) {
    const row = await tokenRow(uid, p);
    if (!row) return null;
    const fresh = !row.expires_at || Date.parse(row.expires_at) - Date.now() > (CONFIG[p].refreshEarlyMs ?? 60_000);
    if (row.access_token !== stale && fresh) return { access: row.access_token, member: row.member_id };
    if (!row.refresh_token) {
      // Nothing to refresh with (Polar; COROS, should it send no refresh key): a refused key means signing in
      // again. A COROS key without one still works until it runs out (it is only "not fresh" days early), and
      // once it has run out, signing in again is the only way.
      const left = row.expires_at ? Date.parse(row.expires_at) - Date.now() : 0;
      if (p === 'coros' && row.access_token !== stale && left > 60_000) return { access: row.access_token, member: row.member_id };
      if (row.access_token === stale || (p === 'coros' && !!row.expires_at && left <= 0)) await setReadsWorkouts(uid, p, false);
      return null;
    }
    const { data: mine } = await admin.rpc('claim_tracker_refresh', { u: uid, prov: p });
    if (mine !== true) {
      // Another request is refreshing it. Refreshed early (COROS), the key in hand still works meanwhile
      // (never true of Fitbit's or Oura's: theirs are refreshed only in their last minute, or when refused).
      if (row.access_token !== stale && row.expires_at && Date.parse(row.expires_at) - Date.now() > 60_000) return { access: row.access_token, member: row.member_id };
      await wait(1000); continue;
    }
    const cur = await tokenRow(uid, p);
    if (!cur) return null;
    if (cur.refresh_token !== row.refresh_token) { await unlock(uid, p); continue; }
    const r = await tokenCall(p, { grant_type: 'refresh_token', refresh_token: cur.refresh_token! });
    if (!r.ok) {
      await unlock(uid, p);
      // The tracker's words only, never a key (COROS's refresh address is still to be confirmed: this is where a wrong one shows).
      console.error(`[trackers] ${p} refresh`, r.status ?? 'network', r.error.slice(0, 160));
      const left = cur.expires_at ? Date.parse(cur.expires_at) - Date.now() : 0;
      // COROS's words for a dead refresh key are not known yet (COROS.keyRefused). So a COROS key that has
      // already run out, refreshed in vain while COROS answered (not a network error, a COROS outage or a
      // "too many at once"), counts as dead too: the player is asked to connect again, rather than
      // nothing coming in from then on without a word.
      const corosDead = p === 'coros' && (COROS.keyRefused.some((code) => r.error.startsWith(`${code} `) || r.error === code)
        || (!!cur.expires_at && left <= 0 && r.status != null && r.status < 500 && r.status !== 408 && r.status !== 429));
      if (r.error === 'invalid_grant' || r.error === 'invalid_token' || corosDead) {
        const now = await tokenRow(uid, p);
        if (now && now.refresh_token !== cur.refresh_token) continue;
        await setReadsWorkouts(uid, p, false);
        return null;
      }
      // Refreshed early (COROS) and the old key has time left: it still works.
      return cur.access_token !== stale && left > 60_000 ? { access: cur.access_token, member: cur.member_id } : null;
    }
    const t = r.t;
    const access = typeof t.access_token === 'string' ? t.access_token : cur.access_token;
    await admin.from('tracker_tokens').update({
      access_token: access, refresh_token: typeof t.refresh_token === 'string' ? t.refresh_token : cur.refresh_token,
      expires_at: expiryFor(p, t), refresh_lock_until: null, updated_at: new Date().toISOString(),
    }).match({ user_id: uid, provider: p });
    return { access, member: cur.member_id };
  }
  return null;
}

/**
 * One GET from a tracker's API as this person (or, with `post`, one POST of it
 * as JSON: Google's heart-rate roll-up). A refused key is swapped once and the
 * call tried again. Null when there is no key.
 */
async function apiGet(uid: string, p: ProviderId, address: string, post?: unknown): Promise<Response | null> {
  const t = await tokensFor(uid, p);
  if (!t) return null;
  const go = (access: string) => fetch(address, post === undefined
    ? { headers: { authorization: `Bearer ${access}`, accept: 'application/json' }, signal: AbortSignal.timeout(15_000) }
    : { method: 'POST', headers: { authorization: `Bearer ${access}`, accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify(post), signal: AbortSignal.timeout(15_000) });
  const res = await go(t.access);
  if (res.status !== 401) return res;
  await res.body?.cancel();
  const again = await tokensFor(uid, p, t.access);
  return again ? go(again.access) : null;
}

// ----------------------------------------------------------- the workouts
/**
 * Tennis sessions since `since`, the ids of every tennis session the tracker
 * listed, and whether that list was the whole window. `failed`: why the
 * tracker's list could not be read (the sync then reports it, and does not
 * call the tracker synced). `skipped`: Fitbit and COROS only, how many workouts
 * of each other type it listed, so a sync that finds nothing says what it did see.
 */
type Found = { sessions: Session[]; tennisIds: Set<string>; complete: boolean; refused: boolean; failed?: string; skipped?: Record<string, number> };
const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Google's words for why it said no: every reason code in its answer, both
 * ErrorInfo's reason ('ACCOUNT_NOT_LINKED', 'MISSING_OAUTH_SCOPE', …) and the
 * codes in its metadata.detailedReasons, where Google puts a refused filter's
 * exact code (developers.google.com/health/filters); else its status
 * ('PERMISSION_DENIED'). Plus its message, for the log. Reads the answer's body.
 */
type GoogleNo = { reasons: string[]; message: string };
async function googleError(res: Response): Promise<GoogleNo> {
  const b = await res.json().catch(() => ({})) as { error?: { status?: unknown; message?: unknown; details?: unknown } };
  const codes = (v: unknown): string[] => Array.isArray(v) ? v.flatMap(codes) : typeof v === 'string' ? v.match(/[A-Z][A-Z0-9_]{2,}/g) ?? [] : [];
  const details = (Array.isArray(b.error?.details) ? b.error.details : []) as { reason?: unknown; metadata?: { detailedReasons?: unknown } }[];
  const reasons = [...new Set(details.flatMap((d) => [...codes(d?.reason), ...codes(d?.metadata?.detailedReasons)]))];
  if (!reasons.length) reasons.push(...codes(b.error?.status));
  return { reasons, message: typeof b.error?.message === 'string' ? b.error.message.slice(0, 200) : '' };
}
/** Google's codes for a key without the yes CourtSide needs (its error catalog; the second is Google's general one). */
const SCOPE_GONE = new Set(['MISSING_OAUTH_SCOPE', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT']);
/** Google's codes for CourtSide's project not being let in (private preview) or the API not switched on in it. */
const NOT_OPEN = new Set(['API_PRIVATE_PREVIEW_ACCESS_DENIED', 'SERVICE_DISABLED']);
/** A Google refusal as one log line: "403 API_PRIVATE_PREVIEW_ACCESS_DENIED User is not eligible …". */
const said = (status: number | undefined, no: GoogleNo) => [status ?? 'network', no.reasons.join(',') || '-', no.message].join(' ').trim();

/**
 * Hands a Google sign-in back: one POST of either key withdraws CourtSide's
 * whole yes (developers.google.com/identity/protocols/oauth2/web-server).
 * Best effort.
 */
const googleRevoke = (token: string) =>
  fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token }), signal: AbortSignal.timeout(8_000) })
    .then((r) => r.body?.cancel()).catch(() => undefined);

/**
 * Google's heart rate over exactly one Fitbit workout: its highest beat (the
 * workout itself has only the average) and its average, in one window as long
 * as the workout. Best effort, as Oura's: with no heart rate, or a player who
 * unticked heart rate on Google's page, the session still comes in.
 */
async function fitbitHeart(uid: string, e: FitbitExercise): Promise<{ avg: number | null; max: number | null } | null> {
  const t0 = Date.parse(e.exercise?.interval?.startTime ?? '');
  const t1 = Date.parse(e.exercise?.interval?.endTime ?? '');
  if (!Number.isFinite(t0) || !(t1 > t0)) return null;
  try {
    const res = await apiGet(uid, 'fitbit', `${GOOGLE_HEALTH}/dataTypes/heart-rate/dataPoints:rollUp`, {
      range: { startTime: new Date(t0).toISOString(), endTime: new Date(t1).toISOString() },
      windowSize: `${Math.ceil((t1 - t0) / 1000)}s`,
    });
    if (!res?.ok) { await res?.body?.cancel(); return null; }
    const body = await res.json() as { rollupDataPoints?: { heartRate?: { beatsPerMinuteAvg?: number; beatsPerMinuteMax?: number } }[] };
    const hr = (body.rollupDataPoints ?? []).map((r) => r.heartRate)
      .filter((h): h is { beatsPerMinuteAvg?: number; beatsPerMinuteMax: number } => !!h && typeof h.beatsPerMinuteMax === 'number');
    if (!hr.length) return null;
    // One window; were Google ever to split it, the highest of them, and no average.
    return { avg: hr.length === 1 ? hr[0].beatsPerMinuteAvg ?? null : null, max: Math.max(...hr.map((h) => h.beatsPerMinuteMax)) };
  } catch { return null; }
}

async function fitbitTennis(uid: string, since: Date): Promise<Found> {
  const out: Found = { sessions: [], tennisIds: new Set(), complete: false, refused: false };
  // Google lists workouts newest first, 25 to a page, and picks them only by
  // the local time they started: so from a day early, as Fitbit's own list
  // did. A workout that started before that ends the list.
  const early = since.getTime() - 86_400_000;
  let filter: string | null = `exercise.interval.civil_start_time >= "${day(new Date(early))}"`;
  // Only workouts a Google or Fitbit tracker recorded (a Fitbit, a Pixel
  // Watch): Google's own definition ("google-wearables"), which leaves out
  // other apps' workouts and ones typed in by hand. fitbitFromOtherApp stays
  // as the backstop for when Google refuses this.
  let family: string | null = 'users/me/dataSourceFamilies/google-wearables';
  let retries = 0;
  const tennis: FitbitExercise[] = [];
  let next = '';
  const skipped: Record<string, number> = {};
  out.skipped = skipped;
  // 8 pages of 25: 200 workouts, room for a month of daily training.
  for (let i = 0; i < 8; i += 1) {
    const q = new URLSearchParams({ pageSize: '25', ...(filter ? { filter } : {}), ...(family ? { dataSourceFamily: family } : {}), ...(next ? { pageToken: next } : {}) });
    const res = await apiGet(uid, 'fitbit', `${GOOGLE_HEALTH}/dataTypes/exercise/dataPoints?${q.toString().replace(/\+/g, '%20')}`);
    if (!res) { out.failed = 'no working key (Google refused the refresh, or the keys are gone)'; return out; }
    if (!res.ok) {
      const no = await googleError(res);
      const unlinked = no.reasons.includes('ACCOUNT_NOT_LINKED');
      // One report (June 2026) of Google refusing this filter. Its exact code
      // may sit only in detailedReasons under a general reason, so any 400 on
      // the first page counts: ask again without the part Google named (the
      // source family), else the filter, then the other. Newest come first,
      // so the day early still ends the list.
      if (res.status === 400 && !next && !unlinked && retries < 2 && (filter || family)) {
        if (family && (!filter || no.reasons.some((r) => r.includes('SOURCE_FAMILY')))) family = null; else filter = null;
        retries += 1; i -= 1; continue;
      }
      console.error('[trackers] fitbit list', said(res.status, no));
      out.failed = `list ${said(res.status, no)}`;
      // Only the player's own account turns tennis off (and the app offers to
      // connect again): their Google account has no Google Health profile any
      // more, or the yes to their workouts is missing. Any other refusal is
      // Google's side or CourtSide's project (API_PRIVATE_PREVIEW_ACCESS_DENIED,
      // DATA_ACCESS_DENIED, the API switched off, …): logged, tennis left on,
      // tried again next sync. A player taking back the whole yes shows up as
      // invalid_grant on the refresh instead (tokensFor).
      if (unlinked || no.reasons.some((r) => SCOPE_GONE.has(r))) out.refused = true;
      return out;
    }
    const body = await res.json() as { dataPoints?: FitbitExercise[]; nextPageToken?: string };
    let ended = false;
    for (const e of body.dataPoints ?? []) {
      if (Date.parse(e.exercise?.interval?.startTime ?? '') < early) { ended = true; continue; }
      if (fitbitCounts(e) && !fitbitFromOtherApp(e)) { tennis.push(e); continue; }
      const what = `${e.exercise?.exerciseType ?? 'NO_TYPE'}${fitbitFromOtherApp(e) ? `@${e.dataSource?.platform}` : ''}`.slice(0, 60);
      skipped[what] = (skipped[what] ?? 0) + 1;
    }
    next = body.nextPageToken ?? '';
    if (!next || ended) { out.complete = true; break; }
  }
  // Sessions already filed are not asked for again (Oct 24: a player with 39 of them waited on a
  // heart-rate call to Google for each on every Sync now, and the button spun for a minute).
  const exts = tennis.map((e) => fitbitSession(e)?.ext).filter((x): x is string => !!x);
  const { data: had } = exts.length
    ? await admin.from('detected_activities').select('external_id').eq('user_id', uid).eq('source', 'fitbit').in('external_id', exts)
    : { data: [] as { external_id: string }[] };
  const known = new Set((had ?? []).map((r) => r.external_id as string));
  for (const e of tennis) {
    const s = fitbitSession(e);
    if (!s) continue;
    out.tennisIds.add(s.ext);
    if (Date.parse(s.payload.ended_at) < since.getTime() || known.has(s.ext)) continue;
    out.sessions.push(fitbitSession(e, await fitbitHeart(uid, e)) ?? s);
  }
  return out;
}

async function ouraTennis(uid: string, since: Date): Promise<Found> {
  const out: Found = { sessions: [], tennisIds: new Set(), complete: false, refused: false };
  const end = new Date(Date.now() + 86_400_000);
  const tennis: OuraWorkout[] = [];
  let next: string | undefined;
  for (let i = 0; i < 3; i += 1) {
    const q = new URLSearchParams({ start_date: day(new Date(since.getTime() - 86_400_000)), end_date: day(end), ...(next ? { next_token: next } : {}) });
    const res = await apiGet(uid, 'oura', `https://api.ouraring.com/v2/usercollection/workout?${q}`);
    if (!res) return out;
    if (res.status === 401 || res.status === 403) { await res.body?.cancel(); out.refused = true; return out; }
    if (!res.ok) { await res.body?.cancel(); return out; }
    const body = await res.json() as { data?: OuraWorkout[]; next_token?: string | null };
    tennis.push(...(body.data ?? []).filter(ouraIsTennis));
    next = body.next_token ?? undefined;
    if (!next) { out.complete = true; break; }
  }
  for (const w of tennis) {
    out.tennisIds.add(String(w.id));
    if (Date.parse(w.end_datetime ?? '') < since.getTime()) continue;
    // Heart rate during it, when the player let CourtSide read it. Best effort.
    let beats: OuraBeat[] = [];
    try {
      const q = new URLSearchParams({ start_datetime: w.start_datetime ?? '', end_datetime: w.end_datetime ?? '' });
      const hr = await apiGet(uid, 'oura', `https://api.ouraring.com/v2/usercollection/heartrate?${q}`);
      if (hr?.ok) beats = ((await hr.json()) as { data?: OuraBeat[] }).data ?? [];
      else await hr?.body?.cancel();
    } catch { /* no heart rate, still the session */ }
    const s = ouraSession(w, beats);
    if (s) out.sessions.push(s);
  }
  return out;
}

async function polarTennis(uid: string, since: Date): Promise<Found> {
  const out: Found = { sessions: [], tennisIds: new Set(), complete: false, refused: false };
  // Polar lists every exercise of the last 30 days in one go.
  const res = await apiGet(uid, 'polar', 'https://www.polaraccesslink.com/v3/exercises');
  if (!res) return out;
  if (res.status === 401 || res.status === 403) { await res.body?.cancel(); out.refused = true; return out; }
  if (res.status === 204) { out.complete = true; return out; }
  if (!res.ok) { await res.body?.cancel(); return out; }
  const list = await res.json().catch(() => []) as PolarExercise[];
  for (const e of Array.isArray(list) ? list : []) {
    if (!polarIsTennis(e)) continue;
    const s = polarSession(e);
    if (!s) continue;
    out.tennisIds.add(s.ext);
    if (Date.parse(s.payload.ended_at) >= since.getTime()) out.sessions.push(s);
  }
  out.complete = true;
  return out;
}

/**
 * One GET from COROS's API as this person. COROS takes the key and the
 * person's COROS id (openId, kept as member_id) in the address rather than a
 * header, and may say no with a 200 and its own result code. A refused key is
 * refreshed once and the call tried again; refused twice, the player must
 * connect again (`refused`). Anything else is `why`, for the report.
 */
async function corosGet(uid: string, path: string, q: Record<string, string>): Promise<{ ok: true; body: unknown } | { ok: false; refused: boolean; why: string }> {
  let t = await tokensFor(uid, 'coros');
  if (!t) return { ok: false, refused: false, why: 'no working key (COROS refused the refresh, or the keys are gone)' };
  const openId = t.member;
  if (!openId) return { ok: false, refused: true, why: 'no COROS id kept for this player' };
  for (let i = 0; i < 2; i += 1) {
    let res: Response;
    try {
      res = await fetch(`${COROS_HOST}${path}?${new URLSearchParams({ ...q, token: t.access, openId })}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
    } catch (e) {
      // Deno's network errors quote the whole address, and this one holds the player's key: never that part.
      return { ok: false, refused: false, why: `network ${String(e).replace(/\?[^\s)]*/g, '?…').slice(0, 120)}` };
    }
    const body = await res.json().catch(() => null) as unknown;
    if (res.ok && body != null && corosOk(body)) return { ok: true, body };
    const refusedKey = res.status === 401 || res.status === 403 || corosKeyRefused(body);
    if (!refusedKey) return { ok: false, refused: false, why: `${res.status} ${corosSays(body)}` };
    // Refused twice (a fresh key too): the player must connect again. No fresh key (a refresh that failed):
    // reported, and tennis left on, as for Fitbit (only a refresh key COROS calls dead turns it off, tokensFor).
    if (i === 1) return { ok: false, refused: true, why: `${res.status} ${corosSays(body)}` };
    const again = await tokensFor(uid, 'coros', t.access);
    if (!again) return { ok: false, refused: false, why: `key refused (${res.status} ${corosSays(body)}), and no fresh key` };
    t = again;
  }
  return { ok: false, refused: true, why: 'key refused twice' };
}

/** A day as COROS asks for it: "20261216" (UTC; every window is a day wider on each side). */
const ymd = (ms: number) => day(new Date(ms)).replace(/-/g, '');

async function corosTennis(uid: string, since: Date): Promise<Found> {
  const out: Found = { sessions: [], tennisIds: new Set(), complete: false, refused: false };
  const skipped: Record<string, number> = {};
  out.skipped = skipped;
  // COROS answers at most COROS.windowDays days at a time: a 30-day look is two asks.
  const from = since.getTime() - 86_400_000;
  const to = Date.now() + 86_400_000;
  const all: ReturnType<typeof corosList> = [];
  let cut = false;
  for (let a = from; a <= to; a += COROS.windowDays * 86_400_000) {
    const b = Math.min(to, a + (COROS.windowDays - 1) * 86_400_000);
    const r = await corosGet(uid, COROS.list, { startDate: ymd(a), endDate: ymd(b) });
    if (!r.ok) {
      console.error('[trackers] coros list', r.why);
      if (r.refused) out.refused = true; else out.failed = `list ${r.why}`;
      return out;
    }
    all.push(...corosList(r.body));
    // An answer that says it holds only part of the window (pages, CONFIRM): what it holds is filed, but
    // nothing missing from it is taken back as "no longer tennis".
    if (corosMore(r.body)) { cut = true; console.error('[trackers] coros list has more pages than read'); }
  }
  const seen = new Set<string>();
  const named: Record<string, number> = {};
  for (const w of all) {
    // Anything else is only counted, by its code, so a sync that keeps nothing says what it saw.
    if (!corosCounts(w)) { const k = corosKind(w).slice(0, 60); skipped[k] = (skipped[k] ?? 0) + 1; continue; }
    const s = corosSession(w);
    if (!s || seen.has(s.ext)) continue;
    seen.add(s.ext);
    out.tennisIds.add(s.ext);
    if (Date.parse(s.payload.ended_at) >= since.getTime()) {
      out.sessions.push(s);
      if (s.payload.unsure) { const k = corosKind(w).slice(0, 60); named[k] = (named[k] ?? 0) + 1; }
    }
  }
  // Until Tennis's own code is known (COROS.tennisModes), a session only named tennis comes in asking
  // "Was this tennis?" and keeps no code: its code is said here (crash checks, at most daily a player),
  // which is how Tennis's code shows on the first real COROS Tennis session.
  const kinds = Object.entries(named);
  if (!COROS.tennisModes.length && kinds.length) {
    await report(uid, `[trackers] coros named tennis, codes: ${kinds.map(([k, n]) => `${k}×${n}`).join(', ')}`, { tag: '[trackers] coros named tennis', hours: 24 });
  }
  out.complete = !cut;
  return out;
}

const FIND: Record<ProviderId, (uid: string, since: Date) => Promise<Found>> = { fitbit: fitbitTennis, oura: ouraTennis, polar: polarTennis, coros: corosTennis };

/**
 * Only a session this long or longer may buzz the lock screen (owner, Oct 24:
 * "I like only sessions over 20"). Shorter ones are still filed, quietly, into
 * To do and Notifications. The database has the same rule for every tracker
 * (send_activity_pushes, migration 183); this keeps /sync-all quiet for them
 * even before that migration is in.
 */
const ALERT_MIN_MINUTES = 20;
const longEnough = (s: Session) => (Date.parse(s.payload.ended_at) - Date.parse(s.payload.started_at)) / 60_000 >= ALERT_MIN_MINUTES - 0.5;

/**
 * Files tennis from the last `hours`. Quietly unless `alerts` (the app's own
 * /sync: the phone shows its own banner); with `alerts` (/sync-all, the
 * hourly run on the server) a session of ALERT_MIN_MINUTES or more may send
 * an alert, by the database's usual rules (note_detected_activity: once per
 * session, at any hour, not when switched off, not when it ended over 12
 * hours ago). Since migration 185 a Tennis session of 20 minutes or more is
 * logged privately on the server ("Tennis logged"); a Fitbit Sport session
 * (or a COROS one only named tennis) carries `unsure` and asks "Was this
 * tennis?" instead. A session already filed, by either,
 * is never alerted again (record_activity upserts by the tracker's own id,
 * and note_detected_activity answers 'already' once notified_at is set).
 * A session the tracker no longer lists as tennis (deleted, or changed) is
 * taken back, unless it was logged, as WHOOP's are. `hourly`: the server's
 * run (its failures are reported at most daily). Returns the ids just filed.
 */
async function syncTennis(uid: string, p: ProviderId, hours: number, alerts = false, hourly = alerts): Promise<string[]> {
  const { data: ok } = await admin.rpc('tennis_allowed', { u: uid, src: p });
  if (ok !== true) return [];
  const since = new Date(Date.now() - hours * 3_600_000);
  const found = await FIND[p](uid, since);
  // The hourly run reports a lasting problem at most daily; the app's own sync every 6 hours.
  const quietFor = hourly ? 24 : 6;
  if (found.refused) { await setReadsWorkouts(uid, p, false); await report(uid, `[trackers] ${p} refused: tennis turned off, the player must connect again`); return []; }
  if (found.failed) {
    // Not called synced: the time on the player's screen stays the last one that worked.
    await report(uid, `[trackers] ${p} sync failed: ${found.failed}`, { tag: `[trackers] ${p} sync failed`, hours: quietFor });
    return [];
  }
  const fresh: string[] = [];
  let filed = 0;
  // A failing record is said once per sync, and at most every 6 hours (crash reports share a rate limit);
  // every 24 from the hourly run, so a connection that stays broken does not fill the crash checks.
  let reported = false;
  for (const s of found.sessions) {
    const { data, error } = await admin.rpc('record_activity', { u: uid, src: p, ext: s.ext, p: s.payload, quiet: !(alerts && longEnough(s)) });
    if (error) { console.error(`[trackers] ${p} record`, error.message); if (!reported) { reported = true; await report(uid, `[trackers] ${p} record: ${error.message}`, { tag: `[trackers] ${p} record`, hours: quietFor }); } continue; }
    if (data?.id) filed += 1;
    if (data?.note === 'filed' || data?.note === 'pushed') fresh.push(data.id);
  }
  // A long look (a week or more: connecting, "Sync now", a first look back)
  // that kept nothing: say so, for every tracker, and what it did list
  // (Fitbit), so "my sessions don't show" has an answer without the server's
  // log. None at all means another Google account, or a watch not synced to
  // its app yet. COROS's lists every other workout's code ("23/2×1"), which is
  // how Tennis's own code is seen on a real session. This note is also what
  // marks the one-time catch-up as done (catchUpDue), so Oura and Polar get it too.
  if (hours >= 7 * 24 && filed === 0) {
    const other = found.skipped ? Object.entries(found.skipped) : null;
    const tag = `[trackers] ${p} nothing kept`;
    const listed = other ? `; other workouts: ${other.length ? other.map(([k, n]) => `${k}×${n}`).join(', ') : 'none listed'}` : '';
    await report(uid, `${tag} in ${Math.round(hours / 24)} days; ${found.sessions.length} tennis${listed}${found.complete ? '' : ' (list cut short)'}`, { tag, hours: 24 });
  }
  if (found.complete) {
    const { data: mine } = await admin.from('detected_activities').select('external_id').eq('user_id', uid).eq('source', p)
      .in('status', ['new', 'duplicate']).gte('started_at', since.toISOString()).lt('created_at', new Date(Date.now() - 10 * 60_000).toISOString());
    for (const m of (mine ?? []) as { external_id: string }[]) {
      if (!found.tennisIds.has(m.external_id)) await admin.rpc('withdraw_activity', { u: uid, src: p, ext: m.external_id });
    }
  }
  await admin.from('health_connections').update({ last_synced_at: new Date().toISOString() }).match({ user_id: uid, provider: p });
  return fresh;
}

/**
 * Puts a collected sign-in on this account, turns tennis sessions on, and
 * looks through the past 30 days (Oct 24: a week left a new player's older
 * sessions out). Those from the last 8 days land in Notifications; every one
 * waits in To do / Past workouts to log.
 */
async function link(uid: string, p: ProviderId, a: Answer): Promise<{ error?: string; fresh: string[] }> {
  const { error } = await admin.from('tracker_tokens').upsert({
    user_id: uid, provider: p, access_token: a.access_token, refresh_token: a.refresh_token, expires_at: a.expires_at,
    scope: a.scope, member_id: a.member, refresh_lock_until: null, updated_at: new Date().toISOString(),
  });
  if (error) return { error: error.message, fresh: [] };
  const { error: e2 } = await admin.from('health_connections').upsert({ user_id: uid, provider: p, connected_at: new Date().toISOString(), reads_workouts: true });
  if (e2) return { error: e2.message, fresh: [] };
  let fresh: string[] = [];
  try { fresh = await syncTennis(uid, p, LOOK_BACK_DAYS * 24); } catch (e) { console.error(`[trackers] ${p} first sync`, e); await report(uid, `[trackers] ${p} first sync: ${String(e)}`); }
  return { fresh };
}

/** Tells the tracker CourtSide's access is withdrawn. Best effort. */
async function revoke(uid: string, p: ProviderId) {
  const row = await tokenRow(uid, p);
  if (!row) return;
  const t = AbortSignal.timeout(8_000);
  try {
    if (p === 'fitbit') {
      // The refresh key, so the whole yes goes (Google needs no secret for this).
      await googleRevoke(row.refresh_token ?? row.access_token);
    } else if (p === 'oura') {
      await fetch(`https://api.ouraring.com/oauth/revoke?${new URLSearchParams({ access_token: row.access_token })}`, { signal: t }).then((r) => r.body?.cancel());
    } else if (p === 'coros') {
      // COROS's deauthorize (workouts.ts's COROS block: CONFIRM after approval).
      await fetch(`${COROS_HOST}${COROS.revoke}?${new URLSearchParams({ token: row.access_token })}`, { method: 'POST', signal: t, headers: { accept: 'application/json' } }).then((r) => r.body?.cancel());
    } else if (p === 'polar' && row.member_id) {
      // Polar only: COROS keeps a member_id too, and its keys must never go to Polar.
      await fetch(`https://www.polaraccesslink.com/v3/users/${encodeURIComponent(row.member_id)}`, { method: 'DELETE', signal: t, headers: { authorization: `Bearer ${row.access_token}` } }).then((r) => r.body?.cancel());
    }
  } catch { /* best effort */ }
}

// ------------------------------------------------- the hourly run (auto sync)
// Owner, Oct 24: "Do auto sync": "Tennis detected — log it?" arrives on its
// own, with the app closed. pg_cron calls /sync-all once an hour (migration
// 184); before this the trackers were read only when the app opened.
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
/** Players synced at the same time: gentle on Google's, Oura's, Polar's and COROS's rate limits. */
const SYNC_ALL_AT_ONCE = 4;
/** No new player is started after this; the run's wall-clock limit is 150 s (400 s on a paid plan). */
const SYNC_ALL_BUDGET_MS = 100_000;
/**
 * A connection the phone (or a run) synced this recently is left for the next
 * run. The job runs at 20 and 50 past (migration 184); 25 minutes lets each
 * run reach a player the one before it synced.
 */
const SYNC_ALL_FRESH_MS = 25 * 60_000;
/** Rows read a page at a time: the API answers at most 1000 rows a select, whatever .limit asks. */
const PAGE = 1000;
/** The phone's own look: the last 36 hours. */
const SYNC_ALL_HOURS = 36;
/**
 * The trackers whose apps save tennis into Apple Health, so the iPhone alerts
 * for it itself (syncAll). COROS: its app saves workouts to Apple Health
 * (support.coros.com, "Connecting Apple Health with COROS App"); CONFIRM with
 * one real COROS tennis session that it lands there as Tennis, not Other. If
 * it lands as Other, take 'coros' out of this list, so the server alerts.
 */
const WRITES_TO_APPLE_HEALTH = new Set<ProviderId>(['oura', 'polar', 'coros']);

/**
 * The header pg_cron sends, checked against the Vault secret
 * "trackers_sync_secret" (made by migration 184, never typed or seen by
 * anyone) by trackers_sync_ok, which only the server may call. False on any
 * doubt, so nothing but the scheduled job gets in.
 */
async function isScheduler(req: Request): Promise<boolean> {
  const s = req.headers.get('x-courtside-sync') ?? '';
  if (s.length < 32 || s.length > 200) return false;
  const { data, error } = await admin.rpc('trackers_sync_ok', { s });
  if (error) console.error('[trackers] sync-all check', error.message);
  return data === true;
}

/** Every row a select gives, a page at a time (at most 50 pages). */
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < 50; i += 1) {
    const { data, error } = await page(i * PAGE, i * PAGE + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if ((data ?? []).length < PAGE) break;
  }
  return out;
}

/**
 * Every connection that reads tennis (Fitbit, Oura, Polar, COROS, set up on
 * the server, with keys), longest since a sync first, each given the usual
 * 36-hour look with alerts on (or its one 30-day catch-up, catchUpDue). One
 * player's failure never stops the rest: it is reported once (app_errors,
 * screen 'trackers', at most every 24 hours).
 *
 * One session, one alert: Polar Flow, Oura and COROS can save their sessions
 * into Apple Health (WRITES_TO_APPLE_HEALTH), where the iPhone's own watcher
 * (modules/workout-watch) alerts for any tennis workout at once. For a player
 * who also reads tennis from Apple Health, their session is filed quietly
 * here, and the phone's alert stands in. (Fitbit does not write to Apple Health.)
 */
async function syncAll(): Promise<{ players: number; done: number; failed: number; left: number }> {
  const t0 = Date.now();
  const live = PROVIDERS.filter(isSetUp);
  const tally = { players: 0, done: 0, failed: 0, left: 0 };
  if (!live.length) return tally;
  type Conn = { user_id: string; provider: ProviderId; last_synced_at: string | null };
  let conns: Conn[], keys: { user_id: string; provider: string }[], apple: { user_id: string }[];
  try {
    [conns, keys, apple] = await Promise.all([
      allRows<Conn>((a, b) => admin.from('health_connections').select('user_id, provider, last_synced_at').in('provider', live).eq('reads_workouts', true)
        .order('last_synced_at', { ascending: true, nullsFirst: true }).order('user_id').order('provider').range(a, b)),
      allRows<{ user_id: string; provider: string }>((a, b) => admin.from('tracker_tokens').select('user_id, provider').in('provider', live)
        .order('user_id').order('provider').range(a, b)),
      live.some((p) => WRITES_TO_APPLE_HEALTH.has(p))
        ? allRows<{ user_id: string }>((a, b) => admin.from('health_connections').select('user_id').eq('provider', 'apple-health').eq('reads_workouts', true)
          .order('user_id').range(a, b))
        : Promise.resolve([]),
    ]);
  } catch (e) { console.error('[trackers] sync-all list', String(e)); return tally; }
  const keyed = new Set(keys.map((k) => `${k.user_id}:${k.provider}`));
  const onPhone = new Set(apple.map((r) => r.user_id));
  const todo = conns
    .filter((c) => keyed.has(`${c.user_id}:${c.provider}`))
    .filter((c) => !c.last_synced_at || Date.now() - Date.parse(c.last_synced_at) > SYNC_ALL_FRESH_MS);
  tally.players = todo.length;
  let next = 0;
  const worker = async () => {
    while (next < todo.length && Date.now() - t0 < SYNC_ALL_BUDGET_MS) {
      const c = todo[next++];
      try {
        const hours = (await catchUpDue(c.user_id, c.provider)) ? LOOK_BACK_DAYS * 24 : SYNC_ALL_HOURS;
        await syncTennis(c.user_id, c.provider, hours, !(WRITES_TO_APPLE_HEALTH.has(c.provider) && onPhone.has(c.user_id)), true);
        tally.done += 1;
      } catch (e) {
        tally.failed += 1;
        console.error(`[trackers] ${c.provider} auto sync`, e);
        await report(c.user_id, `[trackers] ${c.provider} auto sync: ${String(e)}`, { tag: `[trackers] ${c.provider} auto sync`, hours: 24 });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(SYNC_ALL_AT_ONCE, todo.length) }, worker));
  tally.left = todo.length - next;
  const said = JSON.stringify({ ...tally, ms: Date.now() - t0 });
  // Players left for the next run: a backlog (too many players for one run) shows in the function's log.
  if (tally.left > 0) console.warn('[trackers] sync-all backlog', said);
  else console.log('[trackers] sync-all', said);
  return tally;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const path = new URL(req.url).pathname.replace(/^.*\/trackers/, '');

  if (path === '/status' || path === '' || path === '/') {
    return json(Object.fromEntries(PROVIDERS.map((p) => [p, { on: isSetUp(p) }])));
  }

  const back = /^\/callback\/([a-z]+)$/.exec(path);
  if (back) {
    const p = back[1];
    const q = new URL(req.url).searchParams;
    const opened = q.get('state') ? await open(q.get('state')!) : null;
    const to = safeBack(opened?.back ?? 'courtside://health');
    const go = (result: string) => Response.redirect(`${to}${to.includes('?') ? '&' : '?'}tracker=${result}`, 302);
    if (!isProvider(p) || !opened || opened.p !== p || !q.get('code')) return go('refused');
    if (!(typeof opened.exp === 'number' && opened.exp > Date.now())) return go('expired');
    if (!isSetUp(p)) return go('failed');
    const r = await tokenCall(p, {
      grant_type: 'authorization_code', code: q.get('code')!, redirect_uri: redirectFor(p),
      ...(CONFIG[p].pkce ? { code_verifier: await verifierFor(opened.n) } : {}),
    });
    if (!r.ok) { console.error(`[trackers] ${p} code`, r.error); return go('failed'); }
    const t = r.t;
    const answer: Answer = {
      access_token: String(t.access_token), refresh_token: typeof t.refresh_token === 'string' ? t.refresh_token : null,
      expires_at: expiryFor(p, t), scope: typeof t.scope === 'string' ? t.scope : null,
      // The tracker's own id for the player: Polar's x_user_id, COROS's openId (every COROS call needs it).
      member: p === 'polar' && t.x_user_id != null ? String(t.x_user_id)
        : p === 'coros' && t.openId != null && String(t.openId).length <= 100 ? String(t.openId) : null,
    };
    if (p === 'coros' && !answer.member) { console.error('[trackers] coros: no openId'); return go('failed'); }
    if (p === 'fitbit') {
      // A sign-in that cannot be used is handed straight back to Google.
      const drop = async (result: string) => { await googleRevoke(answer.refresh_token ?? answer.access_token); return go(result); };
      // Google lets the player untick what CourtSide asks for. Without their
      // workouts there is nothing to connect; without heart rate, sessions
      // come in without their highest beat.
      if (answer.scope != null && !answer.scope.split(/\s+/).includes(FITBIT_WORKOUTS)) return drop('refused');
      // Always sent with access_type=offline and prompt=consent; without one the sign-in would die within the hour.
      if (!answer.refresh_token) { console.error('[trackers] fitbit: no refresh key'); return drop('failed'); }
      // Google's answer names no account, so ask Google Health who this is.
      // Google's rule: never call a Fitbit connected before this answers. A
      // Google account with no Google Health profile yet (its Fitbit not moved
      // over) says ACCOUNT_NOT_LINKED, and the app says what to do.
      const who = await fetch(`${GOOGLE_HEALTH}/identity`, { headers: { authorization: `Bearer ${answer.access_token}`, accept: 'application/json' }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
      if (!who?.ok) {
        const no: GoogleNo = who ? await googleError(who) : { reasons: [], message: '' };
        console.error('[trackers] fitbit identity', said(who?.status, no));
        const why = no.reasons;
        // Google has not let CourtSide's project in (its private preview), or
        // the API is not switched on in it: "Fitbit isn't available yet".
        // Another 403 about the player (Google's troubleshooting: a legacy
        // Fitbit login agreed instead of a Google account) gets the same
        // advice as no Google Health profile: sign in to Google Health with Google.
        return drop(why.includes('ACCOUNT_NOT_LINKED') ? 'notlinked'
          : why.some((r) => NOT_OPEN.has(r)) ? 'unavailable'
          : who?.status === 403 && !why.some((r) => r === 'DISALLOWED_OAUTH_SCOPES' || SCOPE_GONE.has(r)) ? 'notlinked'
          : 'failed');
      }
      const id = await who.json().catch(() => ({})) as { healthUserId?: unknown };
      // Google's id for the player in its Health API (1 to 63 letters), as Fitbit's own user id was kept.
      answer.member = typeof id.healthUserId === 'string' && id.healthUserId && id.healthUserId.length <= 100 ? id.healthUserId : null;
    }
    if (p === 'polar') {
      // Polar shares a person's data only once they are registered with CourtSide's app (409: already are).
      const reg = await fetch('https://www.polaraccesslink.com/v3/users', { method: 'POST', headers: { authorization: `Bearer ${answer.access_token}`, 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ 'member-id': crypto.randomUUID() }) }).catch(() => null);
      await reg?.body?.cancel();
      if (!reg || !(reg.ok || reg.status === 409)) { console.error('[trackers] polar register', reg?.status); return go('failed'); }
    }
    // Parked until the phone that started this collects it, under a fresh code only this browser sees.
    const n = crypto.randomUUID();
    await admin.from('tracker_pending').delete().lt('expires_at', new Date().toISOString());
    const { error } = await admin.from('tracker_pending').insert({ n, user_id: opened.uid, provider: p, answer, expires_at: new Date(Date.now() + SIGN_IN_MS).toISOString() });
    if (error) { console.error('[trackers] pending', error.message); return go('failed'); }
    return go(`pending&p=${p}&n=${n}`);
  }

  if (path === '/sync-all') {
    // The server's own hourly run only: refused, and nothing said why, for anyone else.
    if (req.method !== 'POST' || !(await isScheduler(req))) return json({ error: 'not allowed' }, 403);
    // pg_net waits only seconds: answer at once, and carry on after the answer.
    const run = syncAll().catch((e) => { console.error('[trackers] sync-all', e); return null; });
    if (typeof EdgeRuntime !== 'undefined') { EdgeRuntime.waitUntil(run); return json({ started: true }, 202); }
    return json({ ran: await run });
  }

  const uid = await whoIs(req);
  if (!uid) return json({ error: 'Sign in first.' }, 401);
  const posted = await req.json().catch(() => ({})) as { provider?: unknown; back?: unknown; n?: unknown; days?: unknown };

  if (path === '/finish') {
    const n = typeof posted.n === 'string' && /^[0-9a-f-]{36}$/i.test(posted.n) ? posted.n : null;
    // Collected once, and only by the account that started it (someone else
    // holding the code cannot use it up). Refusals answer 200 with the sentence the app shows.
    const { data: taken } = n ? await admin.from('tracker_pending').delete().eq('n', n).eq('user_id', uid).select() : { data: null };
    const got = ((taken ?? []) as { user_id: string; provider: ProviderId; answer: Answer; expires_at: string }[])[0];
    if (!got && n) {
      const { data: theirs } = await admin.from('tracker_pending').select('n').eq('n', n).gt('expires_at', new Date().toISOString()).limit(1);
      if ((theirs ?? []).length) return json({ error: 'That sign-in was started on another account.' });
    }
    if (!got || Date.parse(got.expires_at) < Date.now()) return json({ error: 'That sign-in has expired. Try again.' });
    const r = await link(uid, got.provider, got.answer);
    if (r.error) { console.error('[trackers] link', r.error); return json({ error: `Could not connect ${NAME[got.provider]} right now. Try again.` }); }
    return json({ ok: true, provider: got.provider, fresh: r.fresh });
  }

  const p = posted.provider;
  if (!isProvider(p)) return json({ error: 'Unknown tracker.' }, 400);

  if (path === '/start') {
    if (!isSetUp(p)) return json({ on: false });
    const { data: allowed } = await admin.rpc('flag_on_for', { flag: `tennis-${p}`, u: uid });
    if (allowed !== true) return json({ on: false });
    const c = CONFIG[p];
    const n = crypto.randomUUID();
    const state = await sign({ uid, back: safeBack(typeof posted.back === 'string' ? posted.back : 'courtside://health'), p, n, exp: Date.now() + SIGN_IN_MS });
    const q = new URLSearchParams({ response_type: 'code', client_id: c.id, redirect_uri: redirectFor(p), scope: c.scope, state });
    if (c.pkce) { q.set('code_challenge', await challengeOf(await verifierFor(n))); q.set('code_challenge_method', 'S256'); }
    for (const [k, v] of Object.entries(c.extra ?? {})) q.set(k, v);
    return json({ on: true, url: `${c.auth}?${q}` });
  }

  if (path === '/sync') {
    if (!(await tokenRow(uid, p))) return json({ error: `${NAME[p]} is not connected.` }, 400);
    let days = typeof posted.days === 'number' && posted.days > 0 ? Math.min(posted.days, LOOK_BACK_DAYS) : 1.5;
    // An older connection still owed its one 30-day look (catchUpDue) gets it now.
    if (days < LOOK_BACK_DAYS && await catchUpDue(uid, p)) days = LOOK_BACK_DAYS;
    try { return json({ fresh: await syncTennis(uid, p, days * 24), days }); } catch (e) { console.error(`[trackers] ${p} sync`, e); await report(uid, `[trackers] ${p} sync: ${String(e)}`, { tag: `[trackers] ${p} sync:`, hours: 6 }); return json({ error: 'sync failed' }, 500); }
  }

  if (path === '/disconnect') {
    // Tennis off first, so no sync files a session while the rest is removed.
    await setReadsWorkouts(uid, p, false);
    await revoke(uid, p);
    // Then remove what it sent. If that fails, keep the keys so trying again finishes the job.
    const { error } = await admin.rpc('forget_tracker_data', { u: uid, prov: p });
    if (error) { console.error('[trackers] forget', error.message); return json({ error: `Could not disconnect ${NAME[p]} right now.` }, 500); }
    await admin.from('tracker_tokens').delete().match({ user_id: uid, provider: p });
    await admin.from('health_connections').delete().match({ user_id: uid, provider: p });
    return json({ ok: true });
  }

  return json({ error: 'unknown path' }, 404);
});
