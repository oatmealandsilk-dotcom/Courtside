/*
 * "Anytime": a hit on a day, with no start time yet (Dec 25, owner: "Schedule a hit could also be able to do a day at
 * anytime"). Whoever joins settles the time with the poster in the hit's chat.
 *
 * No new column: its start is saved as the last second of that day (23:59:59 for the poster). Every other start is on a
 * whole minute, so the 59 seconds say it is one, and the hit stays up, and can be joined or left, until the day is over.
 * The database's own words (hit_when, migration 266) read it the same way.
 */

const HALF_DAY_MS = 12 * 3_600_000;

/** A day's Anytime start. */
export function anytimeOn(day: Date): Date {
  const d = new Date(day);
  d.setHours(23, 59, 59, 0);
  return d;
}

export const isAnytime = (startsAt: string | number | Date): boolean => new Date(startsAt).getUTCSeconds() === 59;

/** The moment a hit's day is read from: an Anytime hit's noon, so someone a few time zones away sees the same day. */
export function dayMoment(startsAt: string | number | Date): Date {
  const d = new Date(startsAt);
  return isAnytime(d) ? new Date(d.getTime() - HALF_DAY_MS) : d;
}

/** From when a hit can be played, in ms: its start, or an Anytime hit's whole day. */
export const earliestStart = (startsAt: string): number => {
  const at = Date.parse(startsAt);
  return isAnytime(startsAt) ? at - 2 * HALF_DAY_MS + 1000 : at;
};
