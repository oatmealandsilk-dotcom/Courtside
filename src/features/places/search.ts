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

interface PhotonProps { name?: string; city?: string; district?: string; county?: string; state?: string; country?: string; countrycode?: string; osm_value?: string; type?: string }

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

/** Canada's provinces, as the built-in list writes them. */
const PROVINCES: Record<string, string> = {
  Alberta: 'AB', 'British Columbia': 'BC', Manitoba: 'MB', 'New Brunswick': 'NB', 'Newfoundland and Labrador': 'NL', 'Northwest Territories': 'NT',
  'Nova Scotia': 'NS', Nunavut: 'NU', Ontario: 'ON', 'Prince Edward Island': 'PE', Quebec: 'QC', Saskatchewan: 'SK', Yukon: 'YT',
};
/** The countries of the built-in list's cities, by the letters it writes them with. */
const COUNTRIES: Record<string, string> = {
  MX: 'Mexico', UK: 'United Kingdom', IE: 'Ireland', FR: 'France', ES: 'Spain', PT: 'Portugal', IT: 'Italy', DE: 'Germany', NL: 'Netherlands',
  BE: 'Belgium', CH: 'Switzerland', AT: 'Austria', SE: 'Sweden', DK: 'Denmark', GR: 'Greece', TR: 'Turkey', AE: 'United Arab Emirates', QA: 'Qatar',
  IN: 'India', SG: 'Singapore', HK: 'Hong Kong', CN: 'China', JP: 'Japan', KR: 'South Korea', AU: 'Australia', NZ: 'New Zealand', ZA: 'South Africa',
  BR: 'Brazil', AR: 'Argentina', CL: 'Chile', CO: 'Colombia', CA: 'Canada', US: 'United States', PR: 'Puerto Rico',
};
/** Other everyday names for a state or country. */
const ALSO: Record<string, string[]> = { US: ['USA', 'America'], GB: ['Great Britain', 'Britain'], NL: ['The Netherlands', 'Holland'], TR: ['Türkiye'], KR: ['Korea'], HK: ['China'], Queensland: ['QLD'] };
/** Countries with no city on the built-in list, so a town there is never taken for one that is ("San José, Costa Rica"). */
const ELSEWHERE = new Set(('afghanistan|albania|algeria|andorra|angola|antigua and barbuda|armenia|azerbaijan|bahamas|the bahamas|bahrain|bangladesh|barbados|belarus|belize|benin|bermuda|bhutan|bolivia|bosnia and herzegovina|bosnia|botswana|brunei|bulgaria|burkina faso|burundi|cambodia|cameroon|cape verde|chad|costa rica|croatia|cuba|cyprus|czechia|czech republic|dominica|dominican republic|ecuador|egypt|el salvador|estonia|eswatini|ethiopia|fiji|finland|gabon|gambia|ghana|grenada|guatemala|guinea|guyana|haiti|honduras|hungary|iceland|indonesia|iran|iraq|israel|ivory coast|jamaica|jordan|kazakhstan|kenya|kosovo|kuwait|kyrgyzstan|laos|latvia|lebanon|liberia|libya|liechtenstein|lithuania|luxembourg|macau|madagascar|malawi|malaysia|maldives|mali|malta|mauritania|mauritius|moldova|monaco|mongolia|montenegro|morocco|mozambique|myanmar|namibia|nepal|nicaragua|niger|nigeria|north korea|north macedonia|norway|oman|pakistan|palestine|panama|papua new guinea|paraguay|peru|philippines|the philippines|poland|romania|russia|rwanda|saint lucia|samoa|san marino|saudi arabia|senegal|serbia|seychelles|sierra leone|slovakia|slovenia|somalia|sri lanka|sudan|suriname|syria|taiwan|tajikistan|tanzania|thailand|togo|tonga|trinidad and tobago|trinidad|tunisia|turkmenistan|uganda|ukraine|uruguay|uzbekistan|vanuatu|vatican city|venezuela|vietnam|yemen|zambia|zimbabwe').split('|'));
/** The parts of the United Kingdom, as people write them after a town. */
const UK_PARTS = ['England', 'Scotland', 'Wales', 'Northern Ireland'];
const byCode = (names: Record<string, string>) => Object.fromEntries(Object.entries(names).map(([name, code]) => [code, name]));
const STATE_OF = byCode(US_STATES);
const PROVINCE_OF = byCode(PROVINCES);

type Region = Pick<PhotonProps, 'city' | 'district' | 'county' | 'state' | 'country' | 'countrycode'>;
const country = (code: string): Region => ({ country: COUNTRIES[code], countrycode: code === 'UK' ? 'GB' : code });
const mark = (s: string) => plain(s).replace(/\./g, '');
/** What a state or country is, however it was typed ("GA", "Georgia", "ON", "France"). Two letters are a US state first, the way the app writes towns. */
function readRegion(typed: string): Region | null {
  const is = (name: string) => mark(name) === mark(typed);
  const code = mark(typed).toUpperCase();
  const state = STATE_OF[code] ?? Object.keys(US_STATES).find(is);
  if (state) return { state, country: 'United States', countrycode: 'US' };
  const province = PROVINCE_OF[code] ?? Object.keys(PROVINCES).find(is);
  if (province) return { state: province, country: 'Canada', countrycode: 'CA' };
  const short = COUNTRIES[code] ? code : Object.keys(COUNTRIES).find((c) => is(COUNTRIES[c]) || ALSO[c]?.some(is));
  if (short) return country(short);
  const part = UK_PARTS.find(is);
  if (part) return { ...country('UK'), state: part };
  return ELSEWHERE.has(mark(typed)) ? { country: typed.trim() } : null;
}
/** What was typed after a town, without the ZIP code or the country people put after a state ("NC 27601", "FL USA"). */
const justRegion = (said: string) => said.replace(/\s*\b\d{5}(-\d{4})?$/, '').replace(/(\S)\s+(usa|us|u\.s\.a?\.?)$/i, '$1').trim();
/** States the way older addresses shorten them ("Melbourne, Fla."). */
const SHORT: Record<string, string> = {
  ala: 'AL', ariz: 'AZ', ark: 'AR', calif: 'CA', cali: 'CA', colo: 'CO', conn: 'CT', del: 'DE', fla: 'FL', ill: 'IL', ind: 'IN', kan: 'KS', kans: 'KS',
  mass: 'MA', mich: 'MI', minn: 'MN', miss: 'MS', mont: 'MT', neb: 'NE', nebr: 'NE', nev: 'NV', okla: 'OK', ore: 'OR', oreg: 'OR', penn: 'PA', penna: 'PA',
  tenn: 'TN', tex: 'TX', wash: 'WA', wis: 'WI', wisc: 'WI', wyo: 'WY', ont: 'ON', que: 'QC', alta: 'AB', sask: 'SK',
};
/** The states and countries among what was typed after a town. A postcode, a neighborhood or a word nobody here can read says nothing about which town it is. */
export const readable = (after: string[]) => after.map(justRegion).map((x) => SHORT[mark(x)] ?? x).filter((x) => !!x && !!readRegion(x));
/** The part of its country people write after some of the built-in cities. */
const WITHIN: Record<string, Region> = {
  'London, UK': { state: 'England' }, 'Wimbledon, UK': { state: 'England', city: 'London' }, 'Manchester, UK': { state: 'England' },
  'Sydney, AU': { state: 'New South Wales' }, 'Melbourne, AU': { state: 'Victoria' }, 'Brisbane, AU': { state: 'Queensland' }, 'Perth, AU': { state: 'Western Australia' },
};
/** Where a city on the built-in list is: "CO" is Colorado after Denver and Colombia after Bogotá. */
export const regionOfPlace = (p: Place): Region => {
  const code = p.name.split(',')[1].trim();
  const abroad = p.lat < 24 || p.lng > -60;
  return abroad && COUNTRIES[code] ? { ...country(code), ...WITHIN[p.name] } : readRegion(code) ?? {};
};

/** Whether what was typed after a town's comma is where that town is: "ME", "Maine", "N.C.", "NSW", "UK". `begun`: or the start of it ("Mai"). */
export function inRegion(at: Region, typed: string, begun = false): boolean {
  const t = mark(typed).replace(/ (county|city|state)$/, '');
  const cc = at.countrycode?.toUpperCase() ?? '';
  const names = [at.state, at.state && (US_STATES[at.state] ?? PROVINCES[at.state]), at.country, cc, at.county, at.city, at.district, ...(ALSO[cc] ?? []), ...(ALSO[at.state ?? ''] ?? [])];
  return names.some((name) => {
    if (!name) return false;
    const n = mark(name);
    const firsts = n.split(/[\s-]+/).filter((w) => w !== 'of' && w !== 'and').map((w) => w[0]).join('');
    return n === t || (t.length > 1 && firsts === t) || (begun && n.startsWith(t));
  });
}

/** "Portland, ME" → its town and what was typed after it. */
export const readTown = (typed: string) => {
  const [town, ...after] = typed.split(',').map((x) => x.trim());
  return { town, after: after.filter(Boolean) };
};

/** Whether two typed towns can be the same one, by the state or country after them (one that says neither can be either). `loose`: words that can't be read ("Fla.", "Durham") say neither. */
export function regionsAgree(a: string, b: string, loose = false): boolean {
  const [x, y] = [a, b].map((typed) => { const { after } = readTown(typed); return (loose ? readable(after) : after).pop(); });
  if (!x || !y) return true;
  return mark(x) === mark(y) || inRegion(readRegion(x) ?? {}, y) || inRegion(readRegion(y) ?? {}, x);
}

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
 * With a state or country typed after the town, only towns there: none at
 * all rather than another town of the same name.
 */
export async function searchCitiesRemote(query: string, near?: LatLng | null, signal?: AbortSignal): Promise<CityHit[]> {
  const { town, after } = readTown(query);
  if (town.length < 2) return [];
  // Each name once: the first of them.
  const only = (found: FoundCity[]) => found.filter((c, i) => found.findIndex((x) => x.name === c.name) === i).map(({ name, lat, lng }) => ({ name, lat, lng }));
  if (!after.length) {
    const found = await askCities(town, 8, near, signal);
    // "Paris TX", without the comma: no town starts that way, so its last words are read as the state or country.
    const words = town.split(/\s+/);
    if (found.some((c) => plain(c.name).startsWith(plain(town)))) return only(found);
    for (let n = Math.min(3, words.length - 1); n > 0; n -= 1) {
      const last = words.slice(-n).join(' ');
      if (!readRegion(last)) continue;
      const there = await searchCitiesRemote(`${words.slice(0, -n).join(' ')}, ${last}`, near, signal);
      return there.length ? there : only(found);
    }
    return only(found);
  }
  const last = after[after.length - 1];
  const known = !!readRegion(last)?.countrycode;
  const there = (found: FoundCity[]) => {
    const exact = found.filter((c) => after.every((x) => inRegion(c.at, x)));
    // Still being typed ("Columbus, G"): the ones it could be on its way to.
    const fits = exact.length || known ? exact : found.filter((c) => after.every((x) => inRegion(c.at, x, true)));
    return only([...fits].sort((a, b) => Number(plain(b.town) === plain(town)) - Number(plain(a.town) === plain(town))));
  };
  // Asked in full first, as the map search knows them ("Columbus, Georgia"); then by the town's name alone, and picked from those.
  const full = known || last.length > 2 ? after.map((x) => { const r = readRegion(x); return r?.state ?? r?.country ?? x; }).join(', ') : null;
  const first = full ? there(await askCities(`${town}, ${full}`, 8, near, signal)) : [];
  return first.length ? first : there(await askCities(town, 20, near, signal));
}

interface FoundCity extends CityHit { town: string; at: Region }
async function askCities(q: string, limit: number, near?: LatLng | null, signal?: AbortSignal): Promise<FoundCity[]> {
  const bias = near ? `&lat=${near.lat.toFixed(3)}&lon=${near.lng.toFixed(3)}` : '';
  const tags = ['place:city', 'place:town', 'place:village', 'place:suburb'].map((t) => `&osm_tag=${t}`).join('');
  const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=${limit}&lang=en${tags}${bias}`, { signal });
  if (!res.ok) throw new Error(`cities ${res.status}`);
  const json = (await res.json()) as { features?: { properties: PhotonProps; geometry?: { coordinates?: [number, number] } }[] };
  const out: FoundCity[] = [];
  for (const f of json.features ?? []) {
    const p = f.properties;
    const at = f.geometry?.coordinates;
    if (!p.name || !at) continue;
    const region = p.countrycode === 'US' ? (p.state ? US_STATES[p.state] ?? p.state : null) : p.country;
    out.push({ name: region ? `${p.name}, ${region}` : p.name, lat: at[1], lng: at[0], town: p.name, at: p });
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
/** The ones being asked for now, so two parts of one page share an ask. */
const townNameAsks = new Map<string, Promise<string | null>>();

/**
 * The town a spot is in ("Wake Forest"), from the same open map search as
 * the city search above. Null when there is no answer (offline, out at sea).
 */
export async function townNameAt(at: LatLng): Promise<string | null> {
  const key = `${at.lat.toFixed(2)},${at.lng.toFixed(2)}`;
  if (townNameCache.has(key)) return townNameCache.get(key) ?? null;
  const going = townNameAsks.get(key);
  if (going) return going;
  const ask = askTownName(at, key).finally(() => townNameAsks.delete(key));
  townNameAsks.set(key, ask);
  return ask;
}

async function askTownName(at: LatLng, key: string): Promise<string | null> {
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
