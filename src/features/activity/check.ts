import AsyncStorage from '@react-native-async-storage/async-storage';

import { remote } from '@/data/remote';
import type { DetectedActivity, ID, PracticeSession, TrackerId } from '@/data/types';
import { appleHealthAvailable, readWorkouts, type HealthWorkout } from '@/features/health/appleHealth';
import { dismissWorkoutAlerts, presentedWorkoutAlerts } from '@/features/health/workoutWatch';
import { localDay } from '@/features/practice/stats';
import { isoOrder } from '@/lib/isoOrder';

/*
 * The check for new tennis sessions and (since Oct 5) other workouts, run
 * when the app opens, every couple of minutes while it is open, and when it
 * comes back to the front. Apple Health can only be read on the phone, so
 * the phone reads it and hands each workout to the server; WHOOP lives on
 * WHOOP's servers, so the phone asks ours to look (at most hourly — WHOOP's
 * own alert usually arrives first). Fitbit, Oura and Polar (migration 69)
 * are asked of the server the same way, at most hourly each (Garmin too, from
 * migration 258, though the server answers at once: Garmin pushes its own; and, since
 * Oct 24, the server also looks for them by itself twice an hour and sends the
 * alert: trackers /sync-all, migration 184; this look stays quiet). The server
 * decides, once and under a lock, whether a session is new, so two checks at
 * once never announce it twice.
 *
 * The past week, once (owner, Oct 5): the first look with every workout
 * switched on (the person's own yes to it, migration 107) goes back a week,
 * under a key of its own, so phones that already looked for tennis look
 * back a week too, and each of the past week's workouts gets its row in
 * Notifications. Tennis alone (Apple Health, WHOOP and the trackers) is
 * looked back over for a week once too. WHOOP's every workout (migration
 * 135) the same: its first look after the person's yes goes back a week,
 * under a key of its own, and so does any look while the app holds none of
 * WHOOP's sessions at all (connected on an older version, say, that looked
 * back only a day and a half). All of it waits for
 * 'flag:workouts-apple' to be on for this person (`weekBack`): that switch
 * only exists once the server keeps a week-old session as news (migration
 * 107; before, 48 hours, and a week looked at then would be used up for
 * nothing), and it is tried on the owner's iPhone before everyone has it.
 *
 * Each workout is handed to the server once per app session: the looks
 * every couple of minutes skip any already handed over (and their
 * heart-rate read), so an open app does not send the same ones again.
 *
 * From App Store build 15 an iPhone also puts up its own lock-screen alert
 * the moment Health saves a workout, app closed or not (features/health/
 * workoutWatch). A tap on it hands that one workout over here
 * (reportFromAlert), and with the app open the module asks for a look at
 * once instead of an alert (useWorkoutWatch). Opened from its icon instead,
 * with such an alert still showing: the look files that workout without its
 * in-app note (the lock screen already said it), and takes the alert away
 * once its row is in Notifications.
 *
 * No .web twin: Apple Health is never available in a browser, and the WHOOP
 * call works there as it does on a phone.
 */

const APPLE_EVERY = 2 * 60_000;
const WHOOP_EVERY = 60 * 60_000;
const WEEK = 7 * 86_400_000;
/**
 * A watch can take hours to hand a workout to the phone, and a Garmin or Strava may sync only that night
 * or the next day: each look goes this far behind the last (it was six hours, and one that came later was
 * never found). The server keeps one row per workout, so one read twice is never logged or told twice.
 */
const LAG = 48 * 3_600_000;
/** This close behind the last look everything is handed over again once per app session: its heart rate may have come late. */
const RECENT = 6 * 3_600_000;

/** How far back an Apple Health look reads: two days behind the last one; the first (and the week's) a week and six hours. */
export const appleSince = (last: number | null, week: boolean, now: number) => (week || last === null ? now - WEEK - RECENT : last - LAG);

/** The server takes a hand log saved this soon after a hit ended for that hit (auto_log_activity, migration 193), and never logs it again. */
const HAND_LOG = 12 * 3_600_000;

/**
 * Whether tennis that reached Health late may be logged already, by hand: there is a tennis session of that day, not from
 * a tracker, saved too long after the hit for the server to know it as the same one. Handed over, the hit would be logged
 * a second time and count twice. `log` not known: taken for logged, so it stays in Past workouts, where Log it is.
 */
export function loggedLaterByHand(log: readonly PracticeSession[] | undefined, startedAt: number, endedAt: number): boolean {
  if (!log) return true;
  const day = localDay(startedAt);
  return log.some((s) => !s.activityId && !s.autoLogged && s.kind !== 'fitness' && s.day === day && Date.parse(s.createdAt) > endedAt + HAND_LOG);
}

/** What a look found: the ids just filed (each with its row in Notifications), and whether anything new reached the server at all. */
export type CheckResult = { filed: ID[]; news: boolean };

/**
 * The look under way, per account: a second call while one runs gets the same
 * answer. Kept per account, so switching accounts mid-look neither hands the
 * new account the other's workouts (its toast) nor skips its own look.
 */
const running = new Map<ID, Promise<CheckResult>>();

/** Apple Health workouts already handed to the server in this app session ('<account>:<Health id>' → when it ended). */
const handed = new Map<string, number>();
/** Lets go of the ones no look reaches any more (a look goes back a week and six hours, or two days behind the last). */
function forgetOld(now: number) {
  for (const [k, ended] of handed) if (ended < now - WEEK - LAG - 86_400_000) handed.delete(k);
}

/**
 * Workouts (by Health's id) whose lock-screen alert was just tapped: the tap
 * opens Log it on the workout itself, so a look that finds it in the same
 * moment (the app coming to the front) files it without its in-app note on
 * top of that page. Also those whose alert is still showing when a look
 * runs: the lock screen already said it, so no second note in the app.
 */
const openedFromAlert = new Set<string>();
export function openingFromAlert(healthId: string) { openedFromAlert.add(healthId); }

/**
 * What the server is handed for one Apple Health workout (report_activity).
 * Its heart-rate zones too, worked out on this phone (appleZones.ts): a
 * server from before migration 160 drops them, as it always has.
 */
export const reportOf = (w: HealthWorkout) => ({
  sport: w.sport, started_at: w.startedAt, ended_at: w.endedAt, tz_offset_min: w.tzOffsetMin,
  avg_hr: w.avgHr ?? null, max_hr: w.maxHr ?? null, kcal: w.kcal ?? null, device: w.device ?? null,
  ...(w.distanceM ? { distance_m: w.distanceM } : {}),
  ...(w.zones ? { hr_zones: w.zones } : {}),
});

/**
 * One workout from the phone's own "Workout detected" alert (workoutWatch),
 * tapped: read from Health by its id, with its heart rate, and handed to the
 * server just as a look hands one over, so it gets its row in Notifications
 * too and a look does not hand it over again. Its id on the server, to open
 * Log it on; null when Health no longer has it or the server turned it
 * away; 'error' when it did not get through. Never throws.
 */
export async function reportFromAlert(me: ID, w: { id: string; startedAt: string; endedAt: string }, zoneMaxHr?: number): Promise<ID | null | 'error'> {
  openingFromAlert(w.id);
  try {
    const from = new Date(Date.parse(w.startedAt) - 60_000).toISOString();
    const to = new Date(Date.parse(w.endedAt) + 60_000).toISOString();
    const [found] = await readWorkouts(from, { untilIso: to, limit: 1, skip: (id) => id !== w.id, zoneMaxHr });
    if (!found) return null;
    const r = await remote.reportActivity(found.id, reportOf(found));
    if (r === 'error') return 'error';
    handed.set(`${me}:${found.id}`, Date.parse(found.endedAt));
    return r?.id ?? null;
  } catch {
    return 'error';
  }
}

/** When this phone last looked, kept per account. Null when it never has (or storage is unavailable). */
async function lastLook(key: string): Promise<number | null> {
  try {
    const v = await AsyncStorage.getItem(key);
    const n = v ? Number(v) : NaN;
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}
async function noteLook(key: string, at: number) {
  try { await AsyncStorage.setItem(key, String(at)); } catch { /* the next check simply looks again */ }
}

/**
 * What to look at: Apple Health's tennis (`apple`) and its other workouts
 * (`appleWorkouts`), WHOOP's tennis (`whoop`) and its other workouts
 * (`whoopWorkouts`, migration 135), and the trackers'. `weekBack`: the one-time look back
 * over the past week may be used ('flag:workouts-apple' is on for this
 * person, so the server keeps a week-old session as news). `whoopEmpty`:
 * the app holds none of WHOOP's sessions, so WHOOP's look goes back a week.
 * `zoneMaxHr`: the maximum heart rate Apple Health's zones are worked out
 * against (appleZones.ts, from the player's age). `appleHeld`: Health's ids of
 * the workouts the app holds already, so a look does not read and send two days
 * of them again each time the app is opened.
 * `log`: the player's own log, so a hit that came late and was logged by hand since is not
 * logged twice (loggedLaterByHand); left out while the log has not loaded.
 */
export type CheckSources = { apple: boolean; appleWorkouts?: boolean; whoop: boolean; whoopWorkouts?: boolean; whoopEmpty?: boolean; trackers?: TrackerId[]; weekBack?: boolean; zoneMaxHr?: number; appleHeld?: ReadonlySet<string>; log?: readonly PracticeSession[] };

/** New tennis sessions and workouts: Apple Health read on this phone, WHOOP and the other trackers asked of the server. Never throws. */
export function checkForTennis(me: ID, src: CheckSources, force = false): Promise<CheckResult> {
  const under = running.get(me);
  if (under) return under;
  const look = (async () => {
    const filed: ID[] = [];
    /** Each Apple Health workout filed in this look: the server's id → Health's. */
    const fromHealth = new Map<ID, string>();
    let news = false;
    const now = Date.now();
    forgetOld(now);

    if ((src.apple || src.appleWorkouts) && appleHealthAvailable()) {
      // Every workout: a key of its own, whose first look is the past week (see above).
      const key = src.appleWorkouts ? `courtside-workouts-apple:${me}` : `courtside-tennis-apple:${me}`;
      // Tennis alone, already looked for before: its past week once more, with `weekBack` (see above).
      const weekKey = `courtside-apple-week:${me}`;
      const week = !!src.weekBack && (await lastLook(weekKey)) === null;
      const last = await lastLook(key);
      if (force || week || last === null || now - last > APPLE_EVERY) {
        const from = appleSince(last, week, now);
        const since = new Date(from).toISOString();
        // Held already and no longer recent: nothing new to say about it.
        const recent = last === null || week ? from : last - RECENT;
        const known = (id: string, endedAt: number) => !!src.appleHeld?.has(id) && endedAt < recent;
        // Tennis only this longer look back finds: not when the player logged it by hand meanwhile.
        const byHand = (sport: string, startedAt: number, endedAt: number) => sport === 'tennis' && endedAt < recent && loggedLaterByHand(src.log, startedAt, endedAt);
        const sports: ('tennis' | 'other')[] = [...(src.apple ? ['tennis' as const] : []), ...(src.appleWorkouts ? ['other' as const] : [])];
        let failed = false;
        // The phone's own alerts still showing (build 15): their workouts get no in-app note on top.
        const shown = await presentedWorkoutAlerts();
        for (const a of shown) openingFromAlert(a.workoutId);
        // At most 40 a look (the newest not handed over yet), well inside the server's 60 a day.
        // What the WHOOP app copied into Health is left out when WHOOP sends its own (tennis, and every workout once that is on).
        const fresh = await readWorkouts(since, { sports, skipWhoopTennis: src.whoop, skipWhoopOther: !!src.whoopWorkouts, limit: 40, skip: (id, endedAt, startedAt, sport) => handed.has(`${me}:${id}`) || known(id, endedAt) || byHand(sport, startedAt, endedAt), zoneMaxHr: src.zoneMaxHr,
          // Health could not be read (not the same as no workouts): this look does not count, and the next one goes as far back.
          onFail: () => { failed = true; } });
        for (const w of fresh) {
          const r = await remote.reportActivity(w.id, reportOf(w));
          if (r === 'error') { failed = true; continue; }
          // Answered (kept, or turned away as too short or too old): not handed over again this session.
          handed.set(`${me}:${w.id}`, Date.parse(w.endedAt));
          if (r) news = true;
          if (r?.notify) { filed.push(r.id); fromHealth.set(r.id, w.id); }
        }
        // Those alerts' workouts are with the server now (each with its row in Notifications): off the lock screen.
        // A "4 workouts found" alert only once every one of its workouts is.
        const waiting = new Set(shown.filter((a) => !handed.has(`${me}:${a.workoutId}`) && !src.appleHeld?.has(a.workoutId)).map((a) => a.alertId));
        dismissWorkoutAlerts([...new Set(shown.map((a) => a.alertId))].filter((id) => !waiting.has(id)));
        // A workout that did not get through is read again next time.
        if (!failed) {
          await noteLook(key, now);
          if (week) await noteLook(weekKey, now);
        }
      }
    }

    if (src.whoop || src.whoopWorkouts) {
      const key = `courtside-tennis-whoop:${me}`;
      // The past week of WHOOP's tennis, asked for once, and only with
      // `weekBack` (see above). Done only when WHOOP's function says it
      // looked that far: one from before Oct 5 looks 36 hours and does not
      // say, so it is asked again at the next hourly look.
      const weekKey = `courtside-whoop-week:${me}`;
      const week = !!src.weekBack && (await lastLook(weekKey)) === null;
      // Every workout (migration 135): the first look after the yes goes back a week too. Done only when
      // the function says it looked for every workout that far (an older one looks for tennis only).
      const allKey = `courtside-whoop-workouts-week:${me}`;
      const allWeek = !!src.whoopWorkouts && (await lastLook(allKey)) === null;
      const last = await lastLook(key);
      if (force || last === null || now - last > WHOOP_EVERY) {
        // The past week: once (above), or while none of WHOOP's sessions is here at all.
        const back = week || allWeek || !!src.whoopEmpty;
        // A server without the tennis part yet answers with an error, which is simply ignored.
        const r = await remote.whoop<{ fresh?: ID[]; workoutDays?: number; allWorkouts?: boolean }>('sync', { only: 'workouts', ...(back ? { days: 7 } : {}) }).catch(() => null);
        filed.push(...(r?.fresh ?? []));
        if (r) news = true;
        await noteLook(key, now);
        if (week && (r?.workoutDays ?? 0) >= 7) await noteLook(weekKey, now);
        if (allWeek && (r?.workoutDays ?? 0) >= 7 && r?.allWorkouts) await noteLook(allKey, now);
      }
    }

    for (const provider of src.trackers ?? []) {
      const key = `courtside-tennis-${provider}:${me}`;
      const weekKey = `courtside-${provider}-week:${me}`;
      // As WHOOP's: the week only with `weekBack`.
      const week = !!src.weekBack && (await lastLook(weekKey)) === null;
      const last = await lastLook(key);
      if (force || last === null || now - last > WHOOP_EVERY) {
        // A server without the trackers function answers with an error, which is simply ignored.
        const r = await remote.trackers<{ fresh?: ID[]; days?: number }>('sync', { provider, ...(week ? { days: 7 } : {}) }).catch(() => null);
        filed.push(...(r?.fresh ?? []));
        if (r) news = true;
        await noteLook(key, now);
        // The trackers function has taken `days` since it was written (migration 69): any answer means it looked.
        if (week && r) await noteLook(weekKey, now);
      }
    }

    // One whose alert was just tapped is filed all the same, without its note (see openingFromAlert).
    return { filed: filed.filter((id) => !openedFromAlert.has(fromHealth.get(id) ?? '')), news };
  })().catch((): CheckResult => ({ filed: [], news: false })).finally(() => { running.delete(me); });
  running.set(me, look);
  return look;
}

/*
 * Zones for the Apple Health workouts already handed over (Oct 15): until
 * migration 160 the server kept no zone times from a phone, so every Apple
 * Watch session of the last 30 days has its heart rate but no zones. Once
 * per install and account, each of those is read again from Health and its
 * zones handed to the server (report_activity_zones), which keeps them only
 * on your own row that has none yet, and only when they add up to the
 * workout. Anything that fails is skipped quietly; it never holds up the app.
 * A database without the function yet: nothing is sent, and it is tried
 * again on a later open.
 */
const ZONES_FILLED = (me: ID) => `courtside-apple-zones-filled:${me}`;
/** Accounts already tried in this app session: at most one go per open, however often the look runs. */
const zonesTried = new Set<ID>();

/** Your Apple Health workouts of the last 30 days with heart rate but no zones, newest first. */
export function zonesToFill(rows: DetectedActivity[], me: ID, now = Date.now()): DetectedActivity[] {
  const since = now - 30 * 86_400_000;
  return rows
    .filter((a) => a.userId === me && a.source === 'apple-health' && !!a.externalId && (!!a.avgHr || !!a.maxHr) && !a.zones?.length
      && a.status !== 'withdrawn' && Date.parse(a.endedAt) >= since)
    .sort((x, y) => isoOrder(y.startedAt, x.startedAt));
}

/**
 * Fills in the zones, once. `loadRows`: your tracker sessions of the last 30
 * days, from the server (null when they could not be read), asked for only
 * when there is still something to do. The ids of the sessions filled in
 * (your sessions, and the posts that carry these, are worth reading again);
 * none when nothing was. Never throws.
 */
export async function fillAppleZones(me: ID, loadRows: () => Promise<DetectedActivity[] | null>, zoneMaxHr?: number): Promise<ID[]> {
  if (zonesTried.has(me) || !appleHealthAvailable()) return [];
  zonesTried.add(me);
  const filled: ID[] = [];
  try {
    if ((await lastLook(ZONES_FILLED(me))) !== null) return filled;
    const rows = await loadRows();
    if (!rows) return filled;
    let again = false;
    for (const a of zonesToFill(rows, me)) {
      const ext = a.externalId!;
      try {
        const from = new Date(Date.parse(a.startedAt) - 60_000).toISOString();
        const to = new Date(Date.parse(a.endedAt) + 60_000).toISOString();
        const [found] = await readWorkouts(from, { untilIso: to, limit: 1, skip: (id) => id !== ext, zoneMaxHr });
        if (!found?.zones) continue;
        const r = await remote.reportActivityZones(ext, found.zones);
        // A database without the function: nothing more to send, and a later open tries again.
        if (r === 'missing') return filled;
        if (r === 'error') { again = true; continue; }
        if (r === true) filled.push(a.id);
      } catch {
        again = true;
      }
    }
    // Done for good unless something did not get through (no connection, say): then the next open tries the rest.
    if (!again) await noteLook(ZONES_FILLED(me), Date.now());
    return filled;
  } catch {
    return filled;
  }
}
