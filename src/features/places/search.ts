import { PLACES, type Place } from '@/data/locations';
import { milesBetween } from '@/features/players/geo';
import type { LatLng } from '@/features/players/positions';
import { plain, startsWord } from '@/features/search/words';

/** A place you could say a post was at: a city, a park, a club. */
export interface PlaceHit {
  /** What gets stored on the post: "Name, City" or "City, State". */
  value: string;
  title: string;
  /** Where that is, in a few words. */
  sub: string;
}

interface PhotonProps { name?: string; city?: string; state?: string; country?: string; countrycode?: string; osm_value?: string; type?: string }

/** Streets and single buildings are not places a post is "at". */
const SKIP = new Set(['house', 'street']);

/**
 * Places from the whole world, from Photon — OpenStreetMap's free search,
 * built for typing-as-you-go, no key, no account. Biased toward where you
 * are, so "Central" finds your Central Park before another city's. The
 * small local bank answers first, instantly, and stands in when offline.
 */
export async function searchPlacesRemote(query: string, near?: LatLng | null, signal?: AbortSignal): Promise<PlaceHit[]> {
  const q = query.trim();
  // From the first letter: with the bias toward you, "P" already brings Pullen Park.
  if (!q) return [];
  const bias = near ? `&lat=${near.lat.toFixed(4)}&lon=${near.lng.toFixed(4)}` : '';
  const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=12&lang=en${bias}`, { signal });
  if (!res.ok) throw new Error(`places ${res.status}`);
  const json = (await res.json()) as { features?: { properties: PhotonProps }[] };
  const seen = new Set<string>();
  const out: PlaceHit[] = [];
  for (const f of json.features ?? []) {
    const p = f.properties;
    if (p.type && SKIP.has(p.type)) continue;
    const title = p.name ?? p.city;
    if (!title) continue;
    const parts = [p.city && p.city !== title ? p.city : null, p.state && p.state !== title ? p.state : null, p.countrycode === 'US' ? null : p.country].filter((x): x is string => !!x);
    const value = parts.length ? `${title}, ${parts[0]}` : title;
    if (seen.has(value)) continue;
    seen.add(value);
    out.push({ value, title, sub: parts.join(', ') });
  }
  return out;
}

/**
 * The built-in list of big cities, in the same shape, for the first instant
 * and for offline: a city whose name has a word starting with what was typed
 * ("r" finds Raleigh, not every city with an r in it, nor "Detroit, MI" for
 * "mi"), nearest to you first, a few at most. For one or two letters only
 * the ones within a couple of hours' drive: "r" is Raleigh, not Rome.
 */
export function searchPlacesLocal(query: string, near?: LatLng | null, limit = 3): PlaceHit[] {
  const text = plain(query);
  const words = text.split(' ').filter(Boolean);
  if (!words.length) return [];
  const away = (p: Place) => (near ? milesBetween(near, p) : 0);
  return PLACES
    .filter((p) => startsWord(plain(p.name.split(',')[0]), words[0]) && words.every((w) => startsWord(plain(p.name), w)))
    .filter((p) => text.length >= 3 || !near || away(p) <= 150)
    .sort((a, b) => away(a) - away(b))
    .slice(0, limit)
    .map((p) => ({ value: p.name, title: p.name.split(',')[0], sub: p.name.split(',').slice(1).join(',').trim() }));
}

/** Where a profile's town is, looked up by its name once per visit ("Cary NC" → Cary). Null when it cannot say. */
const towns = new Map<string, Promise<LatLng | null>>();
export function townAt(location: string): Promise<LatLng | null> {
  const key = location.trim().toLowerCase();
  if (!key) return Promise.resolve(null);
  const known = towns.get(key);
  if (known) return known;
  const ask = searchCitiesRemote(location)
    .then(([hit]) => (hit ? { lat: hit.lat, lng: hit.lng } : null))
    .catch(() => null);
  towns.set(key, ask);
  // Not found, or offline: asked again next time.
  void ask.then((at) => { if (!at) towns.delete(key); });
  return ask;
}

export const US_STATES: Record<string, string> = {
  Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA', Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE',
  'District of Columbia': 'DC', Florida: 'FL', Georgia: 'GA', Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA',
  Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME', Maryland: 'MD', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN',
  Mississippi: 'MS', Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ',
  'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR',
  Pennsylvania: 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD', Tennessee: 'TN', Texas: 'TX', Utah: 'UT',
  Vermont: 'VT', Virginia: 'VA', Washington: 'WA', 'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY',
};

/** How long a town left half typed waits for the world's towns before the built-in list alone decides. */
const FINISH_WAIT = 2500;

/**
 * The town a half-typed name was on its way to ("Los Ang" is Los Angeles, CA), or null when what is typed is a town as it
 * stands (Orland is a town, not half of Orlando) or could be several. The world's towns are asked, so a small one is known.
 */
export async function finishTown(typed: string, near?: LatLng | null): Promise<CityHit | null> {
  const start = plain(typed);
  if (start.length < 3) return null;
  const control = new AbortController();
  const late = setTimeout(() => control.abort(), FINISH_WAIT);
  const world = await searchCitiesRemote(typed, near, control.signal).catch(() => [] as CityHit[]);
  clearTimeout(late);
  const all: CityHit[] = [...PLACES, ...world];
  if (all.some((p) => plain(p.name) === start || plain(p.name.split(',')[0]) === start)) return null;
  // Only when it can be one town: "San" could be a dozen, so it is left for them to finish. The big cities decide first.
  const only = (from: CityHit[]) => {
    const on = from.filter((p) => plain(p.name).startsWith(start));
    return { any: on.length > 0, hit: new Set(on.map((p) => plain(p.name.split(',')[0]))).size === 1 ? on[0] : null };
  };
  const big = only(PLACES);
  const hit = big.any ? big.hit : only(world).hit;
  return hit ? { name: hit.name, lat: hit.lat, lng: hit.lng } : null;
}

/** A town anywhere, with where it is: what a profile's city is. */
export interface CityHit { name: string; lat: number; lng: number }

/**
 * Cities, towns and villages from Photon, so a profile can say Cary, NC or
 * any other town, not only the built-in list of big cities. US places read
 * "Town, ST"; elsewhere "Town, Country". Biased toward where you are.
 */
export async function searchCitiesRemote(query: string, near?: LatLng | null, signal?: AbortSignal): Promise<CityHit[]> {
  const q = query.split(',')[0].trim();
  if (q.length < 2) return [];
  const bias = near ? `&lat=${near.lat.toFixed(3)}&lon=${near.lng.toFixed(3)}` : '';
  const tags = ['place:city', 'place:town', 'place:village', 'place:suburb'].map((t) => `&osm_tag=${t}`).join('');
  const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lang=en${tags}${bias}`, { signal });
  if (!res.ok) throw new Error(`cities ${res.status}`);
  const json = (await res.json()) as { features?: { properties: PhotonProps; geometry?: { coordinates?: [number, number] } }[] };
  const seen = new Set<string>();
  const out: CityHit[] = [];
  for (const f of json.features ?? []) {
    const p = f.properties;
    const at = f.geometry?.coordinates;
    if (!p.name || !at) continue;
    const region = p.countrycode === 'US' ? (p.state ? US_STATES[p.state] ?? p.state : null) : p.country;
    const name = region ? `${p.name}, ${region}` : p.name;
    if (seen.has(name)) continue;
    seen.add(name);
    out.push({ name, lat: at[1], lng: at[0] });
  }
  return out;
}

/** Town names already asked for, by spot, for the session. */
const areas = new Map<string, Promise<string | null>>();

/**
 * The town a spot is in, the way a profile's city reads: "Town, ST" in the
 * US, "Town, Country" elsewhere. From Photon's reverse lookup, the same free
 * service the place picker uses. Null when it cannot say, or cannot be reached.
 */
export function areaOf(at: LatLng): Promise<string | null> {
  const key = `${at.lat.toFixed(3)},${at.lng.toFixed(3)}`;
  const known = areas.get(key);
  if (known) return known;
  const ask = (async () => {
    const res = await fetch(`https://photon.komoot.io/reverse?lat=${at.lat.toFixed(5)}&lon=${at.lng.toFixed(5)}&lang=en`);
    if (!res.ok) return null;
    const json = (await res.json()) as { features?: { properties: PhotonProps & { district?: string; county?: string } }[] };
    const p = json.features?.[0]?.properties;
    const town = p?.city ?? p?.district ?? p?.county;
    if (!p || !town) return null;
    const region = p.countrycode === 'US' ? (p.state ? US_STATES[p.state] ?? p.state : null) : p.country;
    return region ? `${town}, ${region}` : town;
  })().catch(() => null);
  areas.set(key, ask);
  // A failed ask may be asked again next time.
  void ask.then((v) => { if (v === null) areas.delete(key); });
  return ask;
}

/** Towns already named, by spot rounded to about a kilometre. */
const townNameCache = new Map<string, string | null>();

/**
 * The town a spot is in ("Wake Forest"), from the same open map search as
 * the city search above. Null when there is no answer (offline, out at sea).
 */
export async function townNameAt(at: LatLng): Promise<string | null> {
  const key = `${at.lat.toFixed(2)},${at.lng.toFixed(2)}`;
  if (townNameCache.has(key)) return townNameCache.get(key) ?? null;
  try {
    const res = await fetch(`https://photon.komoot.io/reverse?lat=${at.lat.toFixed(4)}&lon=${at.lng.toFixed(4)}&lang=en&limit=1`);
    if (!res.ok) return null;
    const json = (await res.json()) as { features?: { properties: PhotonProps & { town?: string; village?: string } }[] };
    const p = json.features?.[0]?.properties;
    const name = p ? (p.city ?? p.town ?? p.village ?? (p.type === 'city' || p.type === 'town' ? p.name : undefined) ?? null) : null;
    townNameCache.set(key, name ?? null);
    return name ?? null;
  } catch {
    return null;
  }
}
