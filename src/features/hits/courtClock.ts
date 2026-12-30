import type { HitRequest } from '@/data/types';
import { dayMoment, isAnytime } from '@/features/hits/anytime';
import { hitTime, hitWhen } from '@/features/hits/format';
import { SHORT_WEEKDAY, inWords } from '@/lib/format';

/*
 * The clock on the wall at a hit's court.
 *
 * The app says a hit's time on the reader's own clock. The server's alerts, and the lines it writes in a hit's chat, say it
 * on the court's (private.hit_zone, migration 285). For someone in another time zone that made two times for one hit, with
 * nothing to say which was which. Where the two clocks differ, the app's time now says whose it is: "Fri 12:00pm your time".
 */

type Placed = Pick<HitRequest, 'startsAt' | 'place'>;

/** Where a hit is: its court, or the rough area of one with no court yet. Null for a place that was only typed. */
function pointOf(place: Placed['place']): { lat: number; lng: number } | null {
  const at = typeof place.lat === 'number' && typeof place.lng === 'number' ? { lat: place.lat, lng: place.lng } : place.flexible ? place.area : undefined;
  return at && Number.isFinite(at.lat) && Number.isFinite(at.lng) ? at : null;
}

/**
 * The time zone at a spot in the US, by the states' own borders. These are private.hit_zone's lines (migration 285), so the
 * app and the server's words agree: change both together. Null anywhere else.
 */
export function zoneAt(lat: number, lng: number): string | null {
  if (lat < 23 && lng < -154) return 'Pacific/Honolulu';
  if (lat > 51 && lng < -129) return 'America/Anchorage';
  const mexico = lng < -114.8 ? 32.53 : lng < -106.5 ? 31.33 : lng < -104.9 ? 30.6 : lng < -97 ? 25.84 : 24.4;
  const canada = lng < -123.25 ? 48.3 : lng < -95.2 ? 49 : 49.4;
  if (lng < -125 || lng > -66.9 || lat < mexico || lat >= canada) return null;
  const eastern = lat >= 46.2 ? -90 : lat >= 45.5 ? -87.3 : lat >= 41.76 ? -87 : lat >= 40.75 ? -86.61 : lat >= 38.2 ? -87.53 : lat >= 37.75 ? -86.35
    : lat >= 37.3 ? -86 : lat >= 35.55 ? -84.9 : lat >= 35.1 ? -85.36 : lat >= 34.4 ? -85.6 : lat >= 33.3 ? -85.35 : -85.1;
  if (lng >= eastern) return 'America/New_York';
  if (lng >= (lat >= 47.3 ? -104.05 : lat >= 37 ? -101.5 : lat >= 32 ? -103.05 : -104.95)) return 'America/Chicago';
  // Arizona, whose clocks never change.
  if (lat < 37 && lng < -109.05 && lng >= (lat >= 36.1 ? -114.05 : lat >= 33 ? -114.58 : -114.82)) return 'America/Phoenix';
  return lng >= (lat >= 47 ? -115.95 : lat >= 45.5 ? -114.6 : lat >= 42 ? -117.1 : -114.06) ? 'America/Denver' : 'America/Los_Angeles';
}

// One per zone, kept: making one costs far more than using it.
const readers = new Map<string, Intl.DateTimeFormat>();

/** Minutes a zone's clock is ahead of UTC at a moment. Null where this phone can't tell. */
function minutesAhead(at: Date, zone: string): number | null {
  try {
    let reader = readers.get(zone);
    if (!reader) {
      reader = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
      readers.set(zone, reader);
    }
    const part = Object.fromEntries(reader.formatToParts(at).map((p) => [p.type, Number(p.value)]));
    const there = Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute);
    // (To the minute: the parts have no seconds, and a start saved with some would read as another clock.)
    return Number.isFinite(there) ? Math.round((there - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000) : null;
  } catch { return null; }
}

/** Minutes the court's clock is ahead of UTC when the hit starts, and this phone's. `there` is null when only a guess is possible. */
function clocks(hit: Placed): { here: number; there: number | null; lng: number } | null {
  const at = pointOf(hit.place);
  const moment = dayMoment(hit.startsAt);
  if (!at || Number.isNaN(moment.getTime())) return null;
  const zone = zoneAt(at.lat, at.lng);
  return { here: -moment.getTimezoneOffset(), there: zone ? minutesAhead(moment, zone) : null, lng: at.lng };
}

/**
 * Whether the clock at the court shows another time than this phone's. Outside the US only the court's place on the globe is
 * known: a clock strays from the sun by three hours at most, so only a gap wider than that is surely another clock.
 */
export function clocksDiffer(hit: Placed): boolean {
  const c = clocks(hit);
  if (!c) return false;
  if (c.there !== null) return c.there !== c.here;
  const gap = (((c.here - c.lng * 4) % 1440) + 1440 + 720) % 1440 - 720;
  return Math.abs(gap) > 210;
}

/** "Sat 9:00am" on the reader's clock, and "Sat 9:00am your time" when the court's shows something else. */
export function hitWhenHere(hit: Placed): string {
  return `${hitWhen(hit.startsAt)}${!isAnytime(hit.startsAt) && clocksDiffer(hit) ? ' your time' : ''}`;
}

/** The hit's start and now, each moved so that this phone's clock reads what the court's does. Null when the two agree, or it can't tell. */
function atCourt(hit: Placed): { startsAt: string; now: Date } | null {
  const c = clocks(hit);
  if (!c || c.there === null || c.there === c.here) return null;
  const move = (d: Date, by: number) => {
    const moved = new Date(d.getTime() + by * 60_000);
    // Moved over one of this phone's own clock changes: that hour is taken back out.
    const drift = d.getTimezoneOffset() - moved.getTimezoneOffset();
    return drift ? new Date(moved.getTime() - drift * 60_000) : moved;
  };
  // Now, by how far apart the clocks are today: one of them may change before the day of the hit.
  const now = new Date();
  const today = clocks({ startsAt: now.toISOString(), place: hit.place });
  return { startsAt: move(new Date(hit.startsAt), c.there - c.here).toISOString(), now: move(now, (today?.there ?? c.there) - (today?.here ?? c.here)) };
}

/**
 * A hit's time in words sent to other people, outside the app: on the court's clock, as they will read it there. Where that
 * clock surely differs but isn't known (outside the US), the sender's, and it says so: "Fri 3:30pm my time".
 */
export function hitWhenThere(hit: Placed): string {
  const there = atCourt(hit);
  if (there) return hitWhen(there.startsAt, there.now);
  return `${hitWhen(hit.startsAt)}${!isAnytime(hit.startsAt) && clocksDiffer(hit) ? ' my time' : ''}`;
}

/** Under a time being picked for a court with another clock: "On your clock. It’s 12:00pm at the court." Nothing when they agree. */
export function otherClockLine(startsAt: string, place: Placed['place'] | null | undefined): string | null {
  if (!place || isAnytime(startsAt)) return null;
  const there = atCourt({ startsAt, place });
  // Another clock, but not known which: whose time this is still goes without guessing.
  if (!there) return clocksDiffer({ startsAt, place }) ? 'On your clock, not the court’s.' : null;
  // Far enough away it is another day there too: "It’s Fri 5:00pm at the court."
  const day = new Date(there.startsAt);
  const otherDay = day.getDate() !== new Date(startsAt).getDate();
  return `On your clock. It’s ${otherDay ? `${inWords(day, SHORT_WEEKDAY)} ` : ''}${hitTime(there.startsAt)} at the court.`;
}
