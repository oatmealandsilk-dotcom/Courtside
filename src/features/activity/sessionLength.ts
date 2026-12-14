import type { DetectedActivity, PracticeSession, SessionDetail } from '@/data/types';
import { duration } from '@/lib/format';
import { postShare, reshare } from './healthShare';
import { cleanZones } from './zones';

/*
 * The length of a session that logged itself, put right by its player (Dec
 * 14, owner, asked whether people can fix it when the watch was never
 * stopped: yes; migration 220). Set on its Edit page, from 5 minutes to 10
 * hours like one logged by hand, and from then on it is the player's: the
 * tracker sending the workout again never changes it back.
 *
 * Heart rate, zones, Strain and calories are the tracker's for its WHOLE
 * recording. Beside a shorter length they would say something that isn't so
 * (a whole evening's calories in an hour), so they are not shown there, and
 * none is ever worked out or guessed. Put back to the recording's length,
 * or longer, they are back, however old the session is: the server deletes a
 * recording after 30 days, so a post keeps its own put by meanwhile (`whole`).
 * The server does the same to the post (put_session_with); this is what shows
 * straight away, and before posting.
 */

type Length = Pick<PracticeSession, 'minutes' | 'autoLogged' | 'trackerMinutes'>;

/**
 * Whether its length can be set: one that logged itself, on a server that
 * keeps it. The session's own row says so (trackerMinutes is there, null
 * until set), so before migration 220 nothing is offered and nothing changes.
 */
export const canSetLength = (s: Length | undefined): boolean => !!s?.autoLogged && s.trackerMinutes !== undefined;

/** Its player has set the length: `minutes` is theirs, no longer the tracker's. */
export const lengthSet = (s: Length | undefined): boolean => s?.trackerMinutes != null;

/** How long a tracker's session was: what its player set, otherwise the tracker's own time. */
export const sessionMinutes = (a: Pick<DetectedActivity, 'minutes'>, log: Length | undefined): number =>
  (log && lengthSet(log) ? log.minutes : a.minutes);

/** Set shorter than the recording (`recorded`: how long it is now, while this phone holds it): its numbers are not this session's. */
export const cutShort = (log: Length | undefined, recorded?: number): boolean =>
  log?.trackerMinutes != null && log.minutes < Math.min(log.trackerMinutes, recorded ?? log.trackerMinutes);

/**
 * The same for a post of it: what its log entry says or, once the session is
 * taken off the log, what the post does (`whole`, the server's mark). Such a
 * post keeps its time and stays without the numbers.
 */
export const postCutShort = (s: SessionDetail | undefined, log: Length | undefined, recorded?: number): boolean =>
  (lengthSet(log) ? cutShort(log, recorded) : !!s?.whole);

/**
 * A session with a new length, as the server will have it (its trigger
 * keep_tracker_minutes does the same): one that logged itself remembers how
 * long the recording is. One that only follows its recording stays unset.
 */
export function withLength<S extends Length>(s: S, minutes: number, recorded?: number): S {
  if (!canSetLength(s) || minutes === s.minutes || (s.trackerMinutes == null && minutes === recorded)) return { ...s, minutes };
  return { ...s, minutes, trackerMinutes: recorded ?? s.trackerMinutes ?? s.minutes };
}

/**
 * A post of that session with its new length, as shown straight away: the
 * recording's numbers put by (`whole`) while it is shorter, and back on once
 * it is not, from the tracker's session (`a`, while this phone holds it) or
 * else from where they were put by. The list of what the player shares never
 * changes here.
 */
export function statsWithLength(s: SessionDetail, log: Length, a?: DetectedActivity): SessionDetail {
  const { whole, ...rest } = s;
  const next: SessionDetail = { ...rest, ...whole, minutes: log.minutes };
  if (s.activityId && cutShort(log, a?.minutes)) {
    const { maxHr, avgHr, zones, strain, kcal, ...cut } = next;
    const put = { maxHr, avgHr, zones, strain, kcal };
    return { ...cut, whole: Object.fromEntries(Object.entries(put).filter(([, v]) => v != null)) };
  }
  return a && Array.isArray(s.share) ? reshare(next, postShare(s), a) : next;
}

/**
 * Why a shortened session has no numbers, in one line for its Edit page:
 * "Heart rate and calories are for the whole 3h 10m, so they won’t show."
 * Only what this recording has (its tracker's, or what your post of it
 * shows); nothing to say when it has none.
 */
export function wholeLine(has: Pick<SessionDetail, 'avgHr' | 'maxHr' | 'zones' | 'strain' | 'kcal'> | undefined, recorded: number): string | undefined {
  const words = [
    has?.avgHr || has?.maxHr || cleanZones(has?.zones) ? 'heart rate' : '',
    has?.strain != null ? 'Strain' : '',
    has?.kcal ? 'calories' : '',
  ].filter(Boolean);
  if (!words.length) return undefined;
  const list = words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
  const many = words.length > 1 || words[0] === 'calories';
  return `${list[0].toUpperCase()}${list.slice(1)} ${many ? 'are' : 'is'} for the whole ${duration(recorded)}, so ${many ? 'they' : 'it'} won’t show.`;
}
