import { KNOWN_CITY_MILES, PLACES, knownCityNear, nearestPlace, type Place } from '@/data/locations';
import type { LastSeen, User } from '@/data/types';
import { US_STATES, inRegion, readTown, readable, regionOfPlace } from '@/features/places/search';
import { formatMiles, milesBetween } from '@/features/players/geo';
import { plain } from '@/features/search/words';

export interface LatLng { lat: number; lng: number; }
/** A part of the map, corner to corner (south-west, north-east). */
export interface ViewBounds { minLat: number; minLng: number; maxLat: number; maxLng: number }

/** Stable 0–1 pair from a string, so a player always lands in the same spot. */
function spread(seed: string): { x: number; y: number } {
  let hash = 7;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 65521;
  return { x: (hash % 1000) / 1000 - 0.5, y: ((hash >> 4) % 1000) / 1000 - 0.5 };
}

/** Short names people type for a city in the bank. */
const ALIASES: Record<string, string> = { nyc: 'New York, NY', 'new york city': 'New York, NY', la: 'Los Angeles, CA', sf: 'San Francisco, CA', dc: 'Washington, DC', philly: 'Philadelphia, PA' };

/** The place bank entry for a "City, ST" string, if it is one we know. With another state or country after it, it is another town: "Portland, ME" is not Portland, OR.
 *  Anything after the comma that is neither ("London, SW19", "Miami, Fla.") doesn't change which town it is. */
export function placeFor(location: string): Place | undefined {
  const wanted = plain(location);
  if (!wanted) return undefined;
  const alias = ALIASES[wanted];
  const { town, after: said } = readTown(wanted);
  const after = readable(said);
  const named = (p: Place) => plain(p.name).split(',')[0];
  const there = (p: Place, where: string) => inRegion(regionOfPlace(p), where, where.length > 2);
  return PLACES.find((p) => plain(p.name) === wanted)
    ?? PLACES.find((p) => named(p) === town && after.every((where) => there(p, where)))
    ?? (alias ? PLACES.find((p) => p.name === alias) : undefined)
    // "Raleigh NC", written without the comma, is "Raleigh, NC" (but "Paris TX" is not Paris, FR).
    ?? PLACES.find((p) => {
      const [region] = town.startsWith(`${named(p)} `) ? readable([town.slice(named(p).length + 1)]) : [];
      return !!region && [region, ...after].every((where) => there(p, where));
    });
}

/**
 * The town said with the spot you share (Up to hit): your profile's own while you are in or near it ("Cary, NC", not
 * "Raleigh, NC", the big city next door), else the city the app knows there. Far from both, none: a friend's card then
 * says the town on your profile, never the nearest of the app's cities, which can be a state away (sweep Dec 29).
 */
export function townWithSpot(at: LatLng, me: User | undefined): string | undefined {
  const city = knownCityNear(at.lat, at.lng);
  const mine = me?.location.trim() ? me.cityAt ?? placeFor(me.location) : undefined;
  const away = mine ? milesBetween(at, mine) : Infinity;
  return me && away <= KNOWN_CITY_MILES && (!city || away <= milesBetween(at, city)) ? me.location.trim() : city?.name;
}

/**
 * States the bank has no city for, and the bank city nearest them — so
 * "Hoboken, NJ" starts the map by New York, not on the other coast.
 */
const NEAREST_FOR_STATE: Record<string, string> = {
  NJ: 'New York, NY', CT: 'New York, NY', DE: 'Philadelphia, PA', MD: 'Washington, DC', VA: 'Washington, DC',
  WV: 'Pittsburgh, PA', SC: 'Charlotte, NC', AL: 'Atlanta, GA', MS: 'Nashville, TN', KY: 'Cincinnati, OH',
  IN: 'Chicago, IL', WI: 'Chicago, IL', MO: 'Chicago, IL', IA: 'Minneapolis, MN', ND: 'Minneapolis, MN',
  SD: 'Minneapolis, MN', KS: 'Denver, CO', NE: 'Denver, CO', MT: 'Denver, CO', WY: 'Denver, CO',
  OK: 'Dallas, TX', AR: 'Dallas, TX', LA: 'Houston, TX', NM: 'Phoenix, AZ', ID: 'Salt Lake City, UT',
  NH: 'Boston, MA', VT: 'Boston, MA', ME: 'Boston, MA', AB: 'Vancouver, BC',
};

/** "north carolina" → "NC", for a state written out in full. */
const STATE_CODES: Record<string, string> = Object.fromEntries(Object.entries(US_STATES).map(([name, code]) => [name.toLowerCase(), code]));

/**
 * A city in the same state or country as the one typed, when the town itself
 * is not in the bank. Reads "Cary, NC", "Cary NC" and "Cary, North Carolina".
 */
function regionFor(location: string): Place | undefined {
  const t = location.trim();
  const parts = t.split(',');
  const tail = parts.length >= 2 ? parts[parts.length - 1].trim() : (t.match(/\s([A-Za-z]{2})$/)?.[1] ?? '');
  if (!tail) return undefined;
  const code = (STATE_CODES[tail.toLowerCase()] ?? tail).toUpperCase();
  // The state first: "IN" is Indiana here, not India.
  const named = NEAREST_FOR_STATE[code];
  return PLACES.find((p) => (named ? p.name === named : p.name.endsWith(`, ${code}`)));
}

/** Time zones not named after a city in the bank, and the bank city for them. */
const ZONE_CITY: Record<string, string> = {
  'America/Indiana/Indianapolis': 'Chicago, IL', 'America/Kentucky/Louisville': 'Cincinnati, OH', 'America/Boise': 'Salt Lake City, UT',
  'America/Puerto_Rico': 'San Juan, PR', 'America/Edmonton': 'Vancouver, BC', 'America/Halifax': 'Boston, MA',
  'Asia/Kolkata': 'Mumbai, IN', 'Asia/Calcutta': 'Mumbai, IN', 'Asia/Qatar': 'Doha, QA',
};

/**
 * The device's time zone as a starting city: "America/New_York" is New
 * York. Nothing leaves the phone, and it is right about which part of the
 * world you are in, which is all a first view of the map needs.
 */
function placeForTimeZone(): Place | undefined {
  let zone = '';
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''; } catch { return undefined; }
  if (!zone) return undefined;
  const named = ZONE_CITY[zone];
  if (named) return PLACES.find((p) => p.name === named);
  const city = plain(zone.split('/').pop()!.replace(/_/g, ' '));
  return PLACES.find((p) => plain(p.name).split(',')[0] === city);
}

/**
 * Where to draw someone: near where they last had Location on, or else a
 * few streets from their profile city's centre — the same spot every time,
 * never tracked. Someone we know neither for is left off the map rather
 * than set down beside you, where they are not.
 */
export function positionFor(user: User, seen?: LastSeen): LatLng | null {
  // Only where someone last shared their location, the way Snapchat's map
  // works: no spot, no pin. A profile's city is never a position — it put
  // people where they weren't.
  if (!seen) return null;
  // On a court, or exact (you, and people who follow each other with you):
  // just where the server put them. Crowded together, the map gathers them
  // into "+N" and fans them out on a tap (pinEngine).
  if (seen.place === 'court' || seen.place === 'exact') return { lat: seen.lat, lng: seen.lng };
  const { x, y } = spread(user.avatarSeed);
  // A rough spot only needs nudging apart from its neighbours. Before
  // migration 63 every spot was rounded to the same 1 km grid, so they are
  // nudged further; the server's rough spot is already nudged once a day.
  // East–west is shrunk so the scatter stays round.
  const reach = seen.place === 'approx' ? 0.004 : 0.008;
  return { lat: seen.lat + y * reach, lng: seen.lng + (x * reach) / Math.max(0.2, Math.cos((seen.lat * Math.PI) / 180)) };
}

/** Whether a spot is only rough (about a kilometre): anything not on a court or exact, including every spot before migration 63. */
export const isRoughSpot = (seen?: Pick<LastSeen, 'place'> | null) => !seen || (seen.place !== 'court' && seen.place !== 'exact');

/** Whether the map knows where you are, or would only be guessing from the time zone. */
export function homeIsKnown(me: User, fix?: LatLng | null, cityGuess?: LatLng | null): boolean {
  return !!fix || !!me.cityAt || !!placeFor(me.location) || !!cityGuess || !!regionFor(me.location);
}

/**
 * Your own spot: where the device says you are; else your profile's city,
 * or a city in the same state; else the city your phone's time zone is
 * named after; and only then Los Angeles.
 */
export function homeFor(me: User, fix?: LatLng | null, cityGuess?: LatLng | null): LatLng {
  if (fix) return fix;
  if (me.cityAt) return me.cityAt;
  const known = placeFor(me.location);
  if (!known && cityGuess) return cityGuess;
  const place = known ?? regionFor(me.location) ?? placeForTimeZone() ?? PLACES[0];
  return { lat: place.lat, lng: place.lng };
}

/**
 * Whether homeFor could only stand in for where you are: no spot, and no town, or a typed one the app doesn't know and
 * could not look up, so another city of its state (or your time zone's) answered. Good enough for where a map opens and
 * for which court found by name comes first, never for "x mi": from Boise every distance was Salt Lake City's, 296 miles
 * off (sweep Dec 29).
 *
 * One rule for every page that offers courts (Schedule a hit, Edit hit, Set the court, Send a court, Add location, Search,
 * the map): while it is so, no court is chosen for you and none is called near. The page says noHomeLine instead, and what
 * is typed finds courts by name anywhere. Schedule a hit used to open filled in with a court in New York, from the time
 * zone alone, and one tap put a hit there (sweep Dec 29).
 */
export const homeIsStandIn = (me: User, fix?: LatLng | null, cityGuess?: LatLng | null): boolean => !fix && !me.cityAt && !placeFor(me.location) && !cityGuess;

/**
 * What such a page says in place of the courts near you: what to do about it. A town that couldn't be found is said, never
 * asked for as if there were none (as NoCityMap does). `location`: off, on with the phone still looking, or on with nothing
 * found (useNoHomeLine).
 */
export function noHomeLine(me: Pick<User, 'location'>, location: 'off' | 'looking' | 'lost' = 'off'): string {
  if (location === 'looking') return 'Finding you… You can search for a court too.';
  const town = me.location.split(',')[0].trim();
  if (town) return `We couldn’t find ${town} on the map. ${location === 'off' ? 'Turn on Location, or search for a court.' : 'Search for a court.'}`;
  return location === 'off' ? 'Turn on Location or add your town, or search for a court.' : 'We can’t find you right now. Add your town, or search for a court.';
}

/**
 * Where a court found by name anywhere is, so one of many Central Parks can be told from the rest: "near Raleigh, NC", or
 * further out how far it is from the nearest city the app knows ("about 100 mi from Charlotte, NC"). Most US cities are
 * further than that from all of them, and their courts said nothing (sweep Dec 30). (A court's own row has no town.)
 */
export function nearCityWords(at: LatLng): string {
  const city = nearestPlace(at.lat, at.lng);
  const miles = milesBetween(at, city);
  return miles <= KNOWN_CITY_MILES ? `near ${city.name}` : `about ${formatMiles(Math.round(miles / 10) * 10)} from ${city.name}`;
}

/**
 * Where the map starts when it doesn't know your town: your part of the
 * world, zoomed out, rather than a big city you may not be anywhere near.
 * US time zones show the whole country; elsewhere, the zone's own region.
 */
export function wideView(): { center: LatLng; zoom: number } {
  let zone = '';
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''; } catch { /* no zone */ }
  if (/^America\/(New_York|Detroit|Chicago|Denver|Phoenix|Los_Angeles|Anchorage|Boise|Indiana|Kentucky|North_Dakota|Menominee)/.test(zone) || zone.startsWith('US/')) {
    return { center: { lat: 38.5, lng: -96.5 }, zoom: 3.2 };
  }
  const city = placeForTimeZone();
  return city ? { center: { lat: city.lat, lng: city.lng }, zoom: 4.5 } : { center: { lat: 25, lng: 0 }, zoom: 1.5 };
}

/**
 * The same view pulled back until it fits a picture `width` points across: a phone's card at the full map's zoom
 * showed only the blank middle of the country, with no coast to know it by.
 */
export function wideOn(width: number): { center: LatLng; zoom: number } {
  const view = wideView();
  return { ...view, zoom: Math.min(view.zoom, Math.max(1, Math.log2((width * 360) / (62 * 512)))) };
}
