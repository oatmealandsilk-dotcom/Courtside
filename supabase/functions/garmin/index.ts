// CourtSide ← Garmin — a Supabase Edge Function that receives Garmin's pushes (Dec 22, owner:
// "get started on garmin"). Garmin's Business Starter tier sends data only by push: when a
// player's watch syncs a finished activity, Garmin's server POSTs it here. Nothing is ever read
// from Garmin on a timer, and there is no history from before connecting (that needs Garmin's
// paid Enterprise tier).
//
// Signing in, Sync now and Disconnect go through the trackers function, as Polar's do
// (trackers/index.ts: /start, /callback/garmin, /finish, /disconnect). This one only listens.
//
// One address, for every kind of push Garmin is set to send (its developer portal's Endpoint
// Configuration):
//   POST /push/<GARMIN_PUSH_TOKEN>
//     {"activities": [ … ]}            — finished activities: tennis is filed with
//                                        record_activity ("Tennis detected", and since
//                                        migration 185 logged by itself at 20 minutes or
//                                        more); anything else is ignored, and a session
//                                        filed earlier that is no longer tennis is taken back
//     {"deregistrations": [{userId}]}  — the player removed CourtSide in Garmin Connect: the
//                                        keys are forgotten and tennis turned off, so the
//                                        Health page offers Reconnect. Sessions stay
//     {"userPermissionsChange": [{userId, permissions}]}
//                                      — without ACTIVITY_EXPORT, tennis is turned off
//   Anything else in a push is ignored with a 200 (Garmin would only send it again).
//
// Garmin does not sign its pushes. So the address itself carries a long random secret
// (GARMIN_PUSH_TOKEN, at least 32 characters), known only to Garmin's portal and the server, and
// a request with Garmin's garmin-client-id header must name CourtSide's own client id. A wrong
// secret gets a plain 404, as if nothing were here.
//
// Garmin waits 30 seconds for an answer and sends the push again when it is not a 200. Work
// that fails within 20 seconds answers 500 (Garmin tries again); slower work carries on after the
// answer and is tried once more here. Repeats are harmless: record_activity keeps one row per
// activity and alerts once.
//
// Deploy:   supabase functions deploy garmin --no-verify-jwt
//           (Garmin's pushes carry no app token). Run migration 258 first.
// Secrets:  GARMIN_CLIENT_ID, GARMIN_CLIENT_SECRET (from Garmin's developer portal) and
//           GARMIN_PUSH_TOKEN (Claude makes it; docs/garmin-setup.md). Until all three are in,
//           every push answers 503 and the app does not list Garmin's sign-in.
// Push URL to paste into Garmin's portal, for Activities, Deregistrations and User Permissions:
//           https://auth.courtsidebase.com/functions/v1/garmin/push/<GARMIN_PUSH_TOKEN>
// Full steps for the owner: docs/garmin-setup.md.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { garminSession, idOf, isTennis, same, type GarminActivity, type Session } from './activity.ts';

/** Supabase's runtime: keeps the function alive for work that finishes after the answer. */
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const env = (k: string) => (Deno.env.get(k) ?? '').trim();
const CLIENT_ID = env('GARMIN_CLIENT_ID');
const PUSH_TOKEN = env('GARMIN_PUSH_TOKEN');
/** Set up: the trackers function's /status says the same (isSetUp there). */
const READY = !!(CLIENT_ID && env('GARMIN_CLIENT_SECRET') && PUSH_TOKEN.length >= 32);

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A push larger than this is refused (Garmin's are a few kilobytes an activity). */
const MAX_BODY = 2_000_000;
/** At most this many items of one kind are read from one push. */
const MAX_ITEMS = 500;
/** Garmin waits 30 seconds; this leaves room to answer. */
const ANSWER_WITHIN_MS = 20_000;
/** Only a session this long may buzz the lock screen (as the trackers' hourly run: owner, Oct 24). */
const ALERT_MIN_MINUTES = 20;
const longEnough = (s: Session) => (Date.parse(s.payload.ended_at) - Date.parse(s.payload.started_at)) / 60_000 >= ALERT_MIN_MINUTES - 0.5;
/** A deregistration this soon after a sign-in is an old one arriving late (Garmin keeps the same id when a player reconnects). */
const JUST_CONNECTED_MS = 5 * 60_000;

/**
 * A problem, filed with the app's crash reports (app_errors, screen "trackers", message
 * "[garmin] …"), so a check of those finds it without the function's log. Best effort; never
 * the keys. `onceIn`: at most one with this start every so many hours per player.
 */
async function report(uid: string, message: string, onceIn?: { tag: string; hours: number }) {
  try {
    if (onceIn) {
      const { count } = await admin.from('app_errors').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('screen', 'trackers')
        .like('message', `${onceIn.tag}%`).gte('created_at', new Date(Date.now() - onceIn.hours * 3_600_000).toISOString());
      if ((count ?? 0) > 0) return;
    }
    const { error } = await admin.from('app_errors').insert({ user_id: uid, message: message.slice(0, 2000), screen: 'trackers', platform: 'server', fatal: false });
    if (error) console.error('[garmin] report', error.message);
  } catch { /* best effort */ }
}

/** The CourtSide accounts connected to this Garmin user (one, normally: trackers' /finish moves a Garmin to the newest account). */
async function accountsFor(garminId: string): Promise<{ user_id: string; updated_at: string }[]> {
  const { data, error } = await admin.from('tracker_tokens').select('user_id, updated_at').eq('provider', 'garmin').eq('member_id', garminId);
  if (error) throw new Error(error.message);
  return (data ?? []) as { user_id: string; updated_at: string }[];
}

const setReadsWorkouts = async (uid: string, on: boolean) => {
  const { error } = await admin.from('health_connections').update({ reads_workouts: on }).match({ user_id: uid, provider: 'garmin' });
  if (error) throw new Error(error.message);
};

/** Groups a push's items by Garmin user, dropping any without one. */
function byUser<T extends { userId?: unknown }>(list: unknown): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of (Array.isArray(list) ? list : []).slice(0, MAX_ITEMS) as T[]) {
    const id = typeof item?.userId === 'string' || typeof item?.userId === 'number' ? String(item.userId).trim() : '';
    if (!id || id.length > 100) continue;
    out.set(id, [...(out.get(id) ?? []), item]);
  }
  return out;
}

/**
 * Finished activities. Tennis is filed for each CourtSide account with Garmin's tennis on
 * (record_activity also checks that: tennis_allowed). Quiet (no lock-screen alert) when shorter
 * than 20 minutes, or when the player also reads tennis from Apple Health: Garmin Connect copies
 * its activities into Apple Health, and the iPhone's own alert (modules/workout-watch) stands in,
 * so one session never buzzes twice (as the trackers' hourly run does for Oura and Polar).
 */
async function onActivities(list: unknown) {
  for (const [garminId, items] of byUser<GarminActivity>(list)) {
    for (const { user_id: uid } of await accountsFor(garminId)) {
      const { data: allowed } = await admin.rpc('tennis_allowed', { u: uid, src: 'garmin' });
      if (allowed !== true) continue;
      const { count: onPhone } = await admin.from('health_connections').select('user_id', { count: 'exact', head: true })
        .match({ user_id: uid, provider: 'apple-health', reads_workouts: true });
      const others: string[] = [];
      for (const a of items) {
        const s = garminSession(a);
        if (!s) {
          const ext = idOf(a);
          if (ext && !isTennis(a)) others.push(ext);
          continue;
        }
        const { error } = await admin.rpc('record_activity', { u: uid, src: 'garmin', ext: s.ext, p: s.payload, quiet: (onPhone ?? 0) > 0 || !longEnough(s) });
        if (error) throw new Error(`record ${error.message}`);
      }
      // Changed in Garmin Connect from Tennis to something else: taken back, unless it was logged (as WHOOP's are).
      if (others.length) {
        const { data: had } = await admin.from('detected_activities').select('external_id').eq('user_id', uid).eq('source', 'garmin')
          .in('status', ['new', 'duplicate']).in('external_id', others);
        for (const r of (had ?? []) as { external_id: string }[]) {
          const { error } = await admin.rpc('withdraw_activity', { u: uid, src: 'garmin', ext: r.external_id });
          if (error) throw new Error(`withdraw ${error.message}`);
        }
      }
      // A push is Garmin syncing: "Synced just now" on the Health page.
      await admin.from('health_connections').update({ last_synced_at: new Date().toISOString() }).match({ user_id: uid, provider: 'garmin' });
    }
  }
}

/**
 * The player removed CourtSide in Garmin Connect (or Garmin ended the connection): the keys are
 * dead, so they are forgotten and tennis turned off, and the Health page offers Reconnect. The
 * sessions already in stay (Disconnect in the app removes them). One that arrives just after a
 * sign-in belongs to the connection before it, and is ignored.
 */
async function onDeregistrations(list: unknown) {
  for (const garminId of byUser(list).keys()) {
    for (const a of await accountsFor(garminId)) {
      if (Date.now() - Date.parse(a.updated_at) < JUST_CONNECTED_MS) continue;
      await setReadsWorkouts(a.user_id, false);
      const { error } = await admin.from('tracker_tokens').delete().match({ user_id: a.user_id, provider: 'garmin' });
      if (error) throw new Error(error.message);
      await report(a.user_id, '[garmin] removed in Garmin Connect: tennis turned off, the player must connect again');
    }
  }
}

/** The player changed what CourtSide may see in Garmin Connect. Without activities, tennis is turned off (Reconnect asks again). */
async function onPermissions(list: unknown) {
  for (const [garminId, items] of byUser<{ userId?: unknown; permissions?: unknown }>(list)) {
    const last = items[items.length - 1];
    const perms = Array.isArray(last?.permissions) ? last.permissions.map(String) : null;
    if (!perms || perms.includes('ACTIVITY_EXPORT')) continue;
    for (const a of await accountsFor(garminId)) {
      await setReadsWorkouts(a.user_id, false);
      await report(a.user_id, '[garmin] activities no longer shared in Garmin Connect: tennis turned off', { tag: '[garmin] activities no longer shared', hours: 24 });
    }
  }
}

async function onPush(body: Record<string, unknown>) {
  if (body.activities) await onActivities(body.activities);
  if (body.deregistrations) await onDeregistrations(body.deregistrations);
  if (body.userPermissionsChange) await onPermissions(body.userPermissionsChange);
}

Deno.serve(async (req) => {
  const path = new URL(req.url).pathname.replace(/^.*\/garmin/, '');
  const m = /^\/push\/([A-Za-z0-9_-]{1,200})$/.exec(path);
  // Anything but Garmin's own push address: nothing here.
  if (!m || req.method !== 'POST') return json({ error: 'not found' }, 404);
  if (!READY) return json({ error: 'Garmin is not set up on the server yet.' }, 503);
  if (!same(m[1], PUSH_TOKEN)) return json({ error: 'not found' }, 404);
  const client = req.headers.get('garmin-client-id');
  if (client && !same(client.trim(), CLIENT_ID)) return json({ error: 'not allowed' }, 403);
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return json({ error: 'too large' }, 413);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: 'too large' }, 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return json({ ok: true }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ ok: true });

  const push = body as Record<string, unknown>;
  const attempt = () => onPush(push).then(() => 'done' as const, (e) => { console.error('[garmin push]', e); return 'failed' as const; });
  const settled = attempt();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const outcome = await Promise.race([settled, new Promise<'slow'>((r) => { timer = setTimeout(() => r('slow'), ANSWER_WITHIN_MS); })]);
  clearTimeout(timer);
  // Garmin sends it again.
  if (outcome === 'failed') return json({ error: 'try again' }, 500);
  if (outcome === 'slow' && typeof EdgeRuntime !== 'undefined') {
    // Garmin already has its 200 and will not send this again: a failure from here is tried once more here.
    EdgeRuntime.waitUntil(settled.then(async (o) => { if (o === 'failed') { await wait(5_000); await attempt(); } }));
  }
  return json({ ok: true });
});
