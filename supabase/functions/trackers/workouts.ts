// Fitbit (through Google's Health API since Oct 10), Oura, Polar and COROS
// (Dec 16) workouts, and what of each CourtSide keeps. Pure, so Node can test
// it too. Every tracker's tennis session becomes the same payload WHOOP's does
// (record_activity, migrations 58, 69 and 234).

export type ProviderId = 'fitbit' | 'oura' | 'polar' | 'coros';
export const PROVIDERS: ProviderId[] = ['fitbit', 'oura', 'polar', 'coros'];
export const isProvider = (p: unknown): p is ProviderId => typeof p === 'string' && (PROVIDERS as string[]).includes(p);

/** What record_activity checks and stores. Missing numbers are null; nothing else is sent. */
export type Payload = {
  sport: 'tennis'; started_at: string; ended_at: string; tz_offset_min: number | null;
  avg_hr: number | null; max_hr: number | null; kcal: number | null; device: string;
  /** Minutes in each heart-rate zone, easiest first (migration 65). Fitbit's only, and only when Google has them. */
  hr_zones?: number[];
  /**
   * A session that may well be tennis but the tracker did not say so (Fitbit's
   * generic Sport or racket catch-all): filed to ask "Was this tennis?", never
   * logged by itself (migration 185). Left out when the tracker said Tennis.
   */
  unsure?: true;
};
/** One tennis session, ready to file: the tracker's own id for it and the payload. */
export type Session = { ext: string; payload: Payload };

const lower = (s: unknown) => (typeof s === 'string' ? s.trim().toLowerCase() : '');
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : null);

/** ISO 8601 duration ('PT1H24M30.5S') in milliseconds, or null. */
export function isoDurationMs(s: unknown): number | null {
  if (typeof s !== 'string') return null;
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(s.trim());
  if (!m || s.trim() === 'P' || s.trim() === 'PT') return null;
  const [, d, h, mi, se] = m;
  return ((Number(d ?? 0) * 24 + Number(h ?? 0)) * 60 + Number(mi ?? 0)) * 60_000 + Math.round(Number(se ?? 0) * 1000);
}

/** The '+hh:mm' / '-hh:mm' / 'Z' on the end of an ISO time, as minutes east of UTC, or null when it has none. */
export function offsetOf(iso: unknown): number | null {
  if (typeof iso !== 'string') return null;
  if (/Z$/i.test(iso)) return 0;
  const m = /([+-])(\d{2}):?(\d{2})$/.exec(iso);
  if (!m || !/T/.test(iso)) return null;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

const iso = (ms: number) => new Date(ms).toISOString();

// ------------------------------------------------------------------ Fitbit
// Through Google's Health API since Oct 10, 2026 (owner, Oct 10: "Also can we
// make fibit work too"): Fitbit's own Web API shuts on Oct 30, 2026, and a
// Fitbit now belongs to the Google account it signs in with. One workout is
// one "exercise" in
// GET https://health.googleapis.com/v4/users/me/dataTypes/exercise/dataPoints
// (developers.google.com/health/reference/rest/v4/users.dataTypes.dataPoints).
// Google sends whole numbers as text ("148"), lengths of time as seconds with
// an "s" ("900s", "-18000s"), and every time in UTC ("2026-02-23T06:00:00Z").
export type FitbitExercise = {
  /** "users/<player>/dataTypes/exercise/dataPoints/<the workout's own id>" */
  name?: string;
  dataSource?: { platform?: string; recordingMethod?: string; device?: { displayName?: string } };
  exercise?: {
    interval?: { startTime?: string; endTime?: string; startUtcOffset?: string };
    exerciseType?: string; displayName?: string;
    /** The workout without its pauses. */
    activeDuration?: string;
    metricsSummary?: {
      caloriesKcal?: number; averageHeartRateBeatsPerMinute?: string | number;
      heartRateZoneDurations?: { lightTime?: string; moderateTime?: string; vigorousTime?: string; peakTime?: string };
    };
  };
};

/** Google's "<seconds>s" ("900s", "-18000s", "1.5s") as seconds, or null. */
export function googleSeconds(s: unknown): number | null {
  if (typeof s !== 'string' || !/^-?\d+(\.\d+)?s$/.test(s.trim())) return null;
  return parseFloat(s);
}
/** A number Google may send as text ("148"), kept as num() keeps it. */
const whole = (v: unknown) => num(typeof v === 'string' && /^\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : v);

/**
 * Google's own "TENNIS", exactly: never TABLE_TENNIS, PADEL, PICKELBALL
 * (Google's spelling), SQUASH, BADMINTON, RACQUETBALL or the catch-all
 * RACKET_SPORTS. Also a workout of type OTHER the player named "Tennis"
 * themselves (only OTHER keeps a player's own name; Google names every other
 * type itself). Google has not written down how Fitbit's old "Tennis"
 * (activity type 15675) arrives: TENNIS is the plain reading, to be checked
 * with one real session.
 */
export const fitbitIsTennis = (e: FitbitExercise) =>
  e.exercise?.exerciseType === 'TENNIS' || (e.exercise?.exerciseType === 'OTHER' && namedTennis(e.exercise?.displayName));
/** A player's own name for a workout that says tennis ("Tennis", "Tennis match"), never table tennis. */
const namedTennis = (s: unknown) => /(^|[^a-z])tennis([^a-z]|$)/.test(lower(s)) && !/table|pop|beach|paddle|platform/.test(lower(s));

/**
 * What a Fitbit records when nobody picks Tennis on the watch (Oct 24:
 * Trishiv's Fitbit linked fine and brought nothing). Its automatic
 * recognition (SmartTrack) has no Tennis: a game of tennis comes in as the
 * generic "Sport" (SPORT), or under the racket catch-all. Filed the same way
 * as tennis, as a session the player can log or dismiss (they appear in To
 * do, asking "Was this tennis?"; never logged by themselves, migration 185);
 * a player who also plays football just dismisses that one. Aerobic
 * workouts, walks and runs stay out.
 */
const MAYBE_TENNIS = new Set(['SPORT', 'SPORTS', 'RACKET_SPORTS', 'RACKET_SPORT']);
export const fitbitMaybeTennis = (e: FitbitExercise) => MAYBE_TENNIS.has(e.exercise?.exerciseType ?? '');
/** Tennis, or a session that may well be tennis, for the player to confirm. */
export const fitbitCounts = (e: FitbitExercise) => fitbitIsTennis(e) || fitbitMaybeTennis(e);

/**
 * Workouts another app put into Google Health (an Apple Watch's through Apple
 * Health, a Galaxy Watch's through Health Connect, Google Fit's, an app
 * writing to Google's own API, to Fitbit's old Web API or through a Google
 * partner): never filed as the player's Fitbit. CourtSide reads the phone's
 * Health itself, so they would come in twice, and under the wrong name.
 * index.ts already asks Google for only what a Fitbit or Pixel Watch recorded
 * (its "google-wearables" source family); this is the backstop for when
 * Google refuses that, and a Fitbit's or Pixel Watch's own workouts stay.
 */
const OTHER_APPS = new Set(['HEALTH_KIT', 'HEALTH_CONNECT', 'FIT', 'FITBIT_WEB_API', 'GOOGLE_WEB_API', 'GOOGLE_PARTNER_INTEGRATION']);
export const fitbitFromOtherApp = (e: FitbitExercise) => OTHER_APPS.has(e.dataSource?.platform ?? '');

/**
 * Google's time in its four heart-rate zones as CourtSide's five, in whole
 * minutes, easiest first: [Easy, Light, Moderate, Hard, Peak], Google's
 * "vigorous" being our Hard. Google has no zone below Light, so Easy is the
 * rest of the workout's moving time, the way WHOOP's zone 0 is counted in
 * Easy (zoneMinutes, whoop/workout.ts). A zone Google leaves out had no time
 * in it. Null when Google gave no zones, or no heart rate for the workout at
 * all. The server checks them again (migration 65).
 */
export function fitbitZones(e: FitbitExercise, spanMs: number): number[] | null {
  const m = e.exercise?.metricsSummary;
  const z = m?.heartRateZoneDurations;
  if (!z || typeof z !== 'object' || whole(m?.averageHeartRateBeatsPerMinute) == null) return null;
  const given = [z.lightTime, z.moderateTime, z.vigorousTime, z.peakTime];
  if (given.every((v) => v == null)) return null;
  const secs = given.map((v) => (v == null ? 0 : googleSeconds(v)));
  if (secs.some((v) => v == null || v < 0)) return null;
  const [light, moderate, vigorous, peak] = secs as number[];
  const moving = Math.min(googleSeconds(e.exercise?.activeDuration) ?? Infinity, spanMs / 1000);
  const easy = Math.max(0, moving - (light + moderate + vigorous + peak));
  const out = [easy, light, moderate, vigorous, peak].map((s) => Math.round(s / 60));
  return out.some((v) => v > 0) ? out : null;
}

/**
 * One Fitbit workout as a tennis session. `hr` is Google's heart rate over
 * exactly its time (index.ts asks for it): the highest beat is only there,
 * never in the workout itself, and its average stands in when the workout has
 * none. The workout's own id is the last part of its name.
 */
export function fitbitSession(e: FitbitExercise, hr?: { avg: number | null; max: number | null } | null): Session | null {
  const span = e.exercise?.interval;
  const t0 = Date.parse(span?.startTime ?? '');
  const t1 = Date.parse(span?.endTime ?? '');
  const ext = typeof e.name === 'string' ? e.name.split('/').pop() ?? '' : '';
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0 || !ext || ext.length > 100) return null;
  // Google's times are always UTC: the player's own clock comes apart, in seconds.
  const off = googleSeconds(span?.startUtcOffset);
  const sum = e.exercise?.metricsSummary;
  const zones = fitbitZones(e, t1 - t0);
  return {
    ext,
    payload: {
      sport: 'tennis', started_at: iso(t0), ended_at: iso(t1),
      tz_offset_min: off != null && Math.abs(off) <= 14 * 3600 ? Math.round(off / 60) : null,
      avg_hr: whole(sum?.averageHeartRateBeatsPerMinute) ?? num(hr?.avg), max_hr: num(hr?.max), kcal: num(sum?.caloriesKcal),
      device: (typeof e.dataSource?.device?.displayName === 'string' && e.dataSource.device.displayName.trim()) || 'Fitbit',
      ...(zones ? { hr_zones: zones } : {}),
      ...(!fitbitIsTennis(e) && fitbitMaybeTennis(e) ? { unsure: true as const } : {}),
    },
  };
}

// -------------------------------------------------------------------- Oura
// GET /v2/usercollection/workout (cloud.ouraring.com/v2/docs#tag/Workout-Routes)
export type OuraWorkout = { id: string; activity?: string; start_datetime?: string; end_datetime?: string; calories?: number | null };
export type OuraBeat = { bpm: number; timestamp: string };
export const ouraIsTennis = (w: OuraWorkout) => lower(w.activity) === 'tennis';
/** Average and highest heart rate inside a window, from Oura's heart rate samples. Null when there are too few to mean anything. */
export function beatsIn(beats: OuraBeat[], startMs: number, endMs: number): { avg: number; max: number } | null {
  const inside = beats.filter((b) => typeof b.bpm === 'number' && b.bpm > 0).filter((b) => { const t = Date.parse(b.timestamp); return t >= startMs && t <= endMs; }).map((b) => b.bpm);
  if (inside.length < 5) return null;
  return { avg: Math.round(inside.reduce((x, y) => x + y, 0) / inside.length), max: Math.max(...inside) };
}
export function ouraSession(w: OuraWorkout, beats: OuraBeat[] = []): Session | null {
  const t0 = Date.parse(w.start_datetime ?? '');
  const t1 = Date.parse(w.end_datetime ?? '');
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0 || !w.id) return null;
  const hr = beatsIn(beats, t0, t1);
  return {
    ext: String(w.id),
    payload: {
      sport: 'tennis', started_at: iso(t0), ended_at: iso(t1), tz_offset_min: offsetOf(w.start_datetime),
      avg_hr: hr?.avg ?? null, max_hr: hr?.max ?? null, kcal: num(w.calories), device: 'Oura Ring',
    },
  };
}

// ------------------------------------------------------------------- Polar
// GET /v3/exercises (www.polar.com/accesslink-api/#list-exercises)
export type PolarExercise = {
  id: string; start_time?: string; start_time_utc_offset?: number; duration?: string; calories?: number;
  heart_rate?: { average?: number; maximum?: number }; sport?: string; detailed_sport_info?: string; device?: string;
};
export const polarIsTennis = (e: PolarExercise) => lower(e.detailed_sport_info) === 'tennis' || lower(e.sport) === 'tennis';
export function polarSession(e: PolarExercise): Session | null {
  // Polar gives the local time with no zone, and the zone apart, in minutes.
  const off = typeof e.start_time_utc_offset === 'number' && Number.isFinite(e.start_time_utc_offset) ? e.start_time_utc_offset : null;
  const local = Date.parse((e.start_time ?? '').replace(/(Z|[+-]\d{2}:?\d{2})$/i, '') + 'Z');
  const dur = isoDurationMs(e.duration);
  if (!Number.isFinite(local) || dur == null || dur <= 0 || !e.id) return null;
  const t0 = local - (off ?? 0) * 60_000;
  return {
    ext: String(e.id),
    payload: {
      sport: 'tennis', started_at: iso(t0), ended_at: iso(t0 + dur), tz_offset_min: off,
      avg_hr: num(e.heart_rate?.average), max_hr: num(e.heart_rate?.maximum), kcal: num(e.calories),
      device: (typeof e.device === 'string' && e.device.trim()) || 'Polar',
    },
  };
}

// ------------------------------------------------------------------- COROS
// Owner, Dec 16: "corous needs to be another build we add for like linking
// health tracker". COROS's Partner API (support.coros.com, "Partner API
// Access") takes an application, and COROS shares its reference only once it
// approves one. So every address, field and code COROS uses is in this one
// block, each from a public but unofficial source.
//
// ===== CONFIRM against COROS's API docs after approval ======================
// Until then COROS stays hidden: no keys, no row in the app. After approval,
// check each line below against COROS's reference, then sync one real tennis
// session recorded on a COROS watch as an admin before 'flag:tennis-coros' is
// opened to everyone (docs/trackers-setup.md, "COROS"). A sync that keeps
// nothing reports what it did see ("[trackers] coros nothing kept … other
// workouts: 23/2×1" in app_errors), and one that files a session only named
// tennis says its code ("[trackers] coros named tennis, codes: …"): either
// shows Tennis's own mode/subMode.
export const COROS = {
  /** COROS's server. Sandbox: https://opentest.coros.com (nango.dev/docs/api-integrations/coros.md). The COROS_API_HOST secret overrides it. */
  host: 'https://open.coros.com',
  /** Sign-in page and key exchange (github.com/FormidableLabs/react-native-app-auth/issues/752). Its answer: access_token, refresh_token, expires_in, openId. */
  authorize: '/oauth2/authorize',
  token: '/oauth2/accesstoken',
  /** Not in any public source: COROS lists "refresh" among its calls (aifitnessapi.com/integrate/coros-api) without its address. */
  refresh: '/oauth2/refresh-token',
  /** Hands the sign-in back, on Disconnect (react-native-app-auth issue 752). Best effort. */
  revoke: '/oauth2/deauthorize',
  /** What CourtSide asks for: seen in one app's settings (issue 752). */
  scope: 'userInfo runData',
  /** A key lasts 30 days (lobehub.com/mcp/coolexer-coros-mcp); a refresh lengthens it. */
  keyDays: 30,
  /**
   * Workouts: GET ?token=&openId=&startDate=YYYYMMDD&endDate=YYYYMMDD (forum.intervals.icu/t/coros-support-added/37006,
   * page 4). Read as one answer holding the whole window (no pages), with the dates running a day past today's in
   * UTC (a player east of UTC is already on tomorrow's date). Only workouts recorded on a COROS watch come back.
   */
  list: '/v2/coros/sport/list',
  /** At most 30 days in one ask, none from more than 3 months ago (error 5011, same forum). */
  windowDays: 30,
  /** COROS answers {result, message, data}: '0000' is yes. */
  okResult: '0000',
  /** Result codes that mean the key itself was refused. None known yet: a message about the token or its expiry counts meanwhile. */
  keyRefused: [] as string[],
  /** COROS's number for Tennis in its own Training Hub (github.com/dreeveapp/dreeve-coros-connector/issues/6): matched only against a `sportType` field. */
  tennisSportTypes: [1005],
  /** "mode/subMode" pairs that are Tennis in the Partner API ('8/1' is an outdoor run, '23/2' strength: lobehub.com/mcp/coolexer-coros-mcp). Tennis's is not public. */
  tennisModes: [] as string[],
  /** A workout's time zone counts quarter hours east of UTC (32 is UTC+8), as COROS's Training Hub does. */
  zoneUnitMinutes: 15,
};
// ============================================================================

/**
 * One workout in COROS's list. Every field is optional and several names are
 * accepted, because COROS's own names are not public yet (see COROS above).
 */
export type CorosWorkout = {
  labelId?: string | number; id?: string | number;
  mode?: string | number; subMode?: string | number; sportType?: string | number;
  /** The workout's name, as the watch or the player gave it. */
  name?: string;
  /** Seconds (or milliseconds) since 1970, or an ISO time. */
  startTime?: string | number; endTime?: string | number;
  startTimezone?: number;
  /** Seconds. */
  totalTime?: number; duration?: number;
  calorie?: number; calories?: number;
  avgHeartRate?: number; avgHr?: number; maxHeartRate?: number; maxHr?: number;
  deviceName?: string;
};

/** "mode/subMode", the way COROS's sport codes are written above. */
export const corosKind = (w: CorosWorkout) => (w.mode != null || w.subMode != null ? `${w.mode ?? ''}/${w.subMode ?? ''}` : w.sportType != null ? `sportType ${w.sportType}` : 'NO_TYPE');
/** COROS said Tennis: its own Tennis code, never Padel, Pickleball or Table Tennis (their own codes). */
export const corosIsTennis = (w: CorosWorkout) =>
  (w.sportType != null && COROS.tennisSportTypes.includes(Number(w.sportType))) || COROS.tennisModes.includes(`${w.mode ?? ''}/${w.subMode ?? ''}`);
/**
 * Not COROS's Tennis code, but named tennis ("Tennis", "Tennis match"): a
 * watch with no Tennis mode (PACE 2, APEX Pro and VERTIX 1 have none), a
 * session renamed by the player, or COROS's Tennis before its code is
 * confirmed. Filed to ask "Was this tennis?", never logged by itself
 * (migration 185's unsure), as Fitbit's "Sport" is. Never table tennis,
 * padel or pickleball.
 */
export const corosNamedTennis = (w: CorosWorkout) => !corosIsTennis(w) && namedTennis(w.name) && !/padel|pickle/.test(lower(w.name));
/** Tennis, or one the player named tennis, for them to confirm. */
export const corosCounts = (w: CorosWorkout) => corosIsTennis(w) || corosNamedTennis(w);

/** A COROS time as milliseconds: seconds or milliseconds since 1970 (as a number or digits), or an ISO time. */
function corosTime(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d{9,13}$/.test(v.trim()) ? Number(v) : null;
  if (n != null) return Number.isFinite(n) && n > 0 ? (n < 1e11 ? n * 1000 : n) : null;
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : null;
}
/** The workout's time zone in minutes east of UTC: quarter hours (COROS above), or already minutes when it is too big to be those. */
function corosZone(w: CorosWorkout): number | null {
  const z = w.startTimezone;
  if (typeof z !== 'number' || !Number.isFinite(z) || !Number.isInteger(z)) return null;
  if (Math.abs(z) * COROS.zoneUnitMinutes <= 14 * 60) return z * COROS.zoneUnitMinutes;
  return Math.abs(z) <= 14 * 60 && z % 15 === 0 ? z : null;
}
/**
 * Calories in kcal. COROS's Training Hub counts small calories (712000 for
 * 712 kcal): a number no tennis session reaches in kcal (over 20,000) is read
 * as those. record_activity drops anything past 10,000 kcal anyway.
 */
function corosKcal(w: CorosWorkout): number | null {
  const v = typeof w.calorie === 'number' ? w.calorie : w.calories;
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return null;
  return num(v > 20_000 ? v / 1000 : v);
}

/** One COROS workout as a tennis session (unsure when only its name says tennis). Null for anything else: never a run as tennis. */
export function corosSession(w: CorosWorkout): Session | null {
  if (!corosCounts(w)) return null;
  const ext = String(w.labelId ?? w.id ?? '').trim();
  const t0 = corosTime(w.startTime);
  const secs = typeof w.totalTime === 'number' ? w.totalTime : w.duration;
  const t1 = corosTime(w.endTime) ?? (t0 != null && typeof secs === 'number' && secs > 0 ? t0 + secs * 1000 : null);
  if (t0 == null || t1 == null || t1 <= t0 || !ext || ext.length > 100) return null;
  return {
    ext,
    payload: {
      sport: 'tennis', started_at: iso(t0), ended_at: iso(t1), tz_offset_min: corosZone(w),
      avg_hr: num(w.avgHeartRate ?? w.avgHr), max_hr: num(w.maxHeartRate ?? w.maxHr), kcal: corosKcal(w),
      device: (typeof w.deviceName === 'string' && w.deviceName.trim()) || 'COROS',
      ...(corosNamedTennis(w) ? { unsure: true as const } : {}),
    },
  };
}

/** The workouts in one COROS answer: `data` as a list, or a list inside it. */
export function corosList(body: unknown): CorosWorkout[] {
  const d = (body as { data?: unknown } | null)?.data;
  const list = Array.isArray(d) ? d
    : Array.isArray((d as { dataList?: unknown })?.dataList) ? (d as { dataList: unknown[] }).dataList
    : Array.isArray((d as { list?: unknown })?.list) ? (d as { list: unknown[] }).list : [];
  return list.filter((w): w is CorosWorkout => !!w && typeof w === 'object');
}
/**
 * The answer says it holds only part of what was asked: more pages than this
 * one, or a total bigger than its list. COROS's list is read as one whole
 * answer (COROS above); if it turns out to come in pages, the sync keeps what
 * it read but takes nothing back for being missing from it.
 */
export function corosMore(body: unknown): boolean {
  const d = (body as { data?: unknown } | null)?.data;
  if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
  const o = d as Record<string, unknown>;
  const n = (...keys: string[]) => {
    for (const k of keys) {
      const v = o[k];
      if (typeof v === 'number' && Number.isFinite(v)) return v;
      if (typeof v === 'string' && /^\d{1,9}$/.test(v)) return Number(v);
    }
    return null;
  };
  const pages = n('totalPage', 'totalPages', 'pageCount', 'pages');
  const page = n('pageNumber', 'pageNo', 'page') ?? 1;
  const total = n('totalCount', 'total', 'count');
  return (pages != null && pages > page) || (total != null && total > corosList(body).length);
}
/** COROS said yes ('0000'); an answer with no result but a list counts too. */
export const corosOk = (body: unknown) => {
  const r = (body as { result?: unknown } | null)?.result;
  return r == null ? body != null && typeof body === 'object' && 'data' in body : String(r) === COROS.okResult;
};
/** COROS refused the key itself (not the question). */
export const corosKeyRefused = (body: unknown) => {
  const b = body as { result?: unknown; message?: unknown } | null;
  if (!b || b.result == null || String(b.result) === COROS.okResult) return false;
  return COROS.keyRefused.includes(String(b.result)) || /token|expire|unauthori[sz]ed|auth/i.test(typeof b.message === 'string' ? b.message : '');
};
/** COROS's result and message, for the log: "5011 Date range exceed limit". */
export const corosSays = (body: unknown) => {
  const b = body as { result?: unknown; message?: unknown } | null;
  return [b?.result ?? '-', typeof b?.message === 'string' ? b.message.slice(0, 120) : ''].join(' ').trim();
};
