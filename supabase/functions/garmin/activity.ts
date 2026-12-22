// Garmin's activity pushes, and what of each CourtSide keeps. Pure, so Node can test it too.
//
// Garmin's Activity API (Garmin Connect Developer Program, Business Starter: push only) sends
// {"activities": [ … ]} to the garmin function each time a player's watch syncs a finished
// activity. Garmin's full field list is only in its developer portal (after approval); the names
// below are the ones every integration uses, and each is read defensively: a missing or odd one
// is left out, never guessed. Check them against the first real push (docs/garmin-setup.md, "After
// Garmin approves").
//
// A tennis activity becomes the same payload Fitbit's, Oura's and Polar's do (record_activity,
// migrations 58, 69 and 258).

export type GarminActivity = {
  userId?: string;
  /** Garmin's id for this summary; the same activity sent again carries the same one. */
  summaryId?: string;
  activityId?: number | string;
  activityType?: string;
  activityName?: string;
  /** Seconds since 1970, UTC. */
  startTimeInSeconds?: number;
  /** Seconds east of UTC where it was played (-18000 in New York in winter). */
  startTimeOffsetInSeconds?: number;
  durationInSeconds?: number;
  averageHeartRateInBeatsPerMinute?: number;
  maxHeartRateInBeatsPerMinute?: number;
  activeKilocalories?: number;
  deviceName?: string;
  /** Typed in by hand in Garmin Connect rather than recorded by a watch. */
  manual?: boolean;
};

/** What record_activity checks and stores. Missing numbers are null; nothing else is sent. */
export type Payload = {
  sport: 'tennis'; started_at: string; ended_at: string; tz_offset_min: number | null;
  avg_hr: number | null; max_hr: number | null; kcal: number | null; device: string;
};
export type Session = { ext: string; payload: Payload };

/**
 * Garmin's names for tennis. TENNIS_V2 is the newer watches' Tennis app. Padel, pickleball, table
 * tennis, squash, badminton and platform tennis are other sports and are left out, as Fitbit's are.
 */
const TENNIS = new Set(['TENNIS', 'TENNIS_V2']);
export const isTennis = (a: GarminActivity) => TENNIS.has(String(a.activityType ?? '').trim().toUpperCase());

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : null);

/** Garmin's own id for one activity, as text (at most 100 characters, as record_activity allows), or null. */
export function idOf(a: GarminActivity): string | null {
  const id = a.summaryId ?? (a.activityId != null ? String(a.activityId) : '');
  const s = String(id).trim();
  return s && s.length <= 100 ? s : null;
}

/**
 * One tennis activity, ready to file, or null: not tennis, typed in by hand (a hit someone noted
 * afterwards is theirs to log, not a recording), or without a start and a length that make sense.
 * record_activity checks the rest again (5 to 600 minutes, the last 30 days, heart rate 30 to 250).
 */
export function garminSession(a: GarminActivity): Session | null {
  if (!isTennis(a) || a.manual === true) return null;
  const ext = idOf(a);
  const start = typeof a.startTimeInSeconds === 'number' && Number.isFinite(a.startTimeInSeconds) ? a.startTimeInSeconds * 1000 : NaN;
  const length = typeof a.durationInSeconds === 'number' && Number.isFinite(a.durationInSeconds) ? a.durationInSeconds * 1000 : NaN;
  if (!ext || !(start > 0) || !(length > 0)) return null;
  const offset = typeof a.startTimeOffsetInSeconds === 'number' && Number.isFinite(a.startTimeOffsetInSeconds)
    ? Math.round(a.startTimeOffsetInSeconds / 60) : null;
  const device = typeof a.deviceName === 'string' && a.deviceName.trim() && a.deviceName.trim().toLowerCase() !== 'unknown'
    ? a.deviceName.trim().slice(0, 60) : 'Garmin';
  return {
    ext,
    payload: {
      sport: 'tennis',
      started_at: new Date(start).toISOString(),
      ended_at: new Date(start + length).toISOString(),
      tz_offset_min: offset != null && offset >= -840 && offset <= 840 ? offset : null,
      avg_hr: num(a.averageHeartRateInBeatsPerMinute),
      max_hr: num(a.maxHeartRateInBeatsPerMinute),
      kcal: num(a.activeKilocalories),
      device,
    },
  };
}

/** Compares in the same time whatever the input, so the answer leaks nothing about the secret. */
export function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i += 1) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
