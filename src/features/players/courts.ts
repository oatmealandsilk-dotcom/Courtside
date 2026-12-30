import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useSyncExternalStore } from 'react';

import { supabase } from '@/lib/supabase';
import { demoCourtsNamed, demoCourtsNear } from '@/data/mock/courts';
import type { CourtAccess } from '@/data/types';
import { milesBetween } from '@/features/players/geo';
import type { LatLng } from '@/features/players/positions';
import { plain } from '@/features/search/words';
import { looksPublic, nameWords } from '@/features/places/courtName';
import { isVotedSurface, type VotedSurface } from '@/features/places/courtSurface';
// The courts function's own reading of a court's map tags, so a court
// fetched straight from OpenStreetMap is read the same way as a stored one.
import { courtTagFacts } from '../../../supabase/functions/courts/tags';

/** A public tennis court, as OpenStreetMap knows it. */
export interface Court {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** How many courts stand together here. */
  count: number;
  lit?: boolean;
  surface?: string;
  /**
   * What five players in a row said it is played on (migration 186), for a
   * court whose map data says nothing. The map's own surface always wins:
   * read the two through courtSurfaceOf.
   */
  playerSurface?: VotedSurface;
  /**
   * Who may play there (migration 60): absent, or 'unknown', when nobody
   * has said. Members-only and private courts are greyed and never suggested.
   */
  access?: CourtAccess;
  fee?: boolean;
  indoor?: boolean;
  /** A booking or website link, from the map data or an admin, never from a player. */
  bookUrl?: string;
}

/** Members only, or someone's own court: shown greyed, never suggested for a hit or in Courts near you. */
export const isClosedCourt = (c: { access?: CourtAccess }) => c.access === 'members' || c.access === 'private';

/** One court as stored: our own database's row, or OpenStreetMap's answer turned into one. The access columns arrive only from a database with migration 60. */
interface Row {
  id: string; name: string | null; lat: number; lng: number; lit: boolean | null; surface: string | null;
  access?: CourtAccess | null; fee?: boolean | null; indoor?: boolean | null; book_url?: string | null;
  /** Players' registered surface; only from a database with migration 186. */
  player_surface?: string | null;
}
interface Element { id: number; type: string; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }

const cache = new Map<string, Court[]>();
const inFlight = new Map<string, Promise<Court[]>>();

/** One area per hundredth of a degree (about a kilometre) and reach: the cache's key. */
const areaKey = (center: LatLng, radiusMeters: number) => `${center.lat.toFixed(2)},${center.lng.toFixed(2)},${radiusMeters}`;

/**
 * The middle of that area, which is all that is ever sent for it: never
 * the exact spot asked about (often where you are standing), least of all
 * to OpenStreetMap's public service. Taken from the key itself, so the
 * answer kept under a key is always the one for its own middle.
 */
const areaMiddle = (center: LatLng): LatLng => ({ lat: Number(center.lat.toFixed(2)), lng: Number(center.lng.toFixed(2)) });

/**
 * Courts around a spot. Signed in, they come from our own database through
 * the "courts" function, which fetches an area from OpenStreetMap the first
 * time anyone looks there and keeps it (migration 47). Otherwise, or if the
 * function cannot be reached, straight from OpenStreetMap's free query
 * service. Cached per area for the session. Both are asked about the area's
 * middle only (areaMiddle); how far each court is from you is worked out
 * on the phone (courtRows).
 */
export function fetchCourts(center: LatLng, radiusMeters = 9000): Promise<Court[]> {
  const key = areaKey(center, radiusMeters);
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  // Two screens asking for the same area at once share one request.
  const asked = inFlight.get(key);
  if (asked) return asked;
  const ask = loadCourts(areaMiddle(center), radiusMeters, key).finally(() => inFlight.delete(key));
  inFlight.set(key, ask);
  return ask;
}

/*
 * Who is told when courts come onto the phone (Oct 24): a hit card drawn
 * before its area's courts arrive asks again once they do, so its surface
 * shows then instead of only on its next redraw. Told whenever an area is
 * fetched, the kept courts are read or changed, or they are forgotten.
 */
const courtListeners = new Set<() => void>();
/** Each court's surface once looked up, until the courts on the phone next change. */
const surfaceFound = new Map<string, string | undefined>();
function courtsChanged() {
  surfaceFound.clear();
  courtListeners.forEach((tell) => tell());
}
function subscribeCourts(tell: () => void): () => void {
  courtListeners.add(tell);
  return () => { courtListeners.delete(tell); };
}

/**
 * What a court already on the phone is played on, by its id: a hit's saved place does not record
 * its surface, so its card asks the courts already loaded (Oct 24). Undefined when not loaded or unknown.
 */
export function loadedSurface(id: string | undefined): string | undefined {
  if (!id) return undefined;
  if (surfaceFound.has(id)) return surfaceFound.get(id);
  let found: string | undefined;
  for (const list of cache.values()) {
    found ??= list.find((x) => x.id === id && x.surface)?.surface;
  }
  for (const list of Object.values(saved ?? {})) {
    found ??= list.find((x) => x.id === id && x.surface)?.surface;
  }
  surfaceFound.set(id, found);
  return found;
}

/**
 * loadedSurface for a card on screen: drawn again when that court's surface
 * arrives later (its area's courts fetched, or the kept ones read). Only a
 * change to this court's surface redraws it; no id, never.
 */
export function useLoadedSurface(id: string | undefined): string | undefined {
  const look = useCallback(() => loadedSurface(id), [id]);
  return useSyncExternalStore(subscribeCourts, look, look);
}

/** The courts around a spot if they are already on the phone, without waiting: a page can open on a full list. */
export function peekCourts(center: LatLng, radiusMeters = 9000): Court[] | undefined {
  const key = areaKey(center, radiusMeters);
  return cache.get(key) ?? saved?.[key];
}

/*
 * The last few areas' courts, kept on the phone between opens (Oct 21: Find
 * Players opened with no courts, then they popped in once the network
 * answered). They show at once on the next open, and the fresh answer
 * replaces them as soon as it comes; a fetch is always made, so a court
 * changed meanwhile is never kept for long. Only the area's middle (about a
 * kilometre, areaKey) is in the key, never where you stood.
 */
const SAVED_KEY = 'courtside-courts-v1';
const SAVED_AREAS = 4;
let saved: Record<string, Court[]> | null = null;
let savedRead: Promise<void> | null = null;
/** Reads the kept courts, once per session. Never throws. */
export function loadSavedCourts(): Promise<void> {
  savedRead ??= AsyncStorage.getItem(SAVED_KEY)
    .then((raw) => { const v: unknown = raw ? JSON.parse(raw) : null; saved = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Court[]>) : {}; })
    .catch(() => { saved = {}; })
    .then(courtsChanged);
  return savedRead;
}
/** The kept courts around a spot, once they are read (peekCourts has them after that too). */
export async function peekSavedCourts(center: LatLng, radiusMeters = 9000): Promise<Court[] | undefined> {
  await loadSavedCourts();
  return peekCourts(center, radiusMeters);
}
function keepCourts(key: string, list: Court[]) {
  if (!list.length) return;
  void loadSavedCourts().then(() => {
    const next = { ...(saved ?? {}) };
    delete next[key];
    next[key] = list;
    const keys = Object.keys(next);
    keys.slice(0, Math.max(0, keys.length - SAVED_AREAS)).forEach((k) => { delete next[k]; });
    saved = next;
    courtsChanged();
    return AsyncStorage.setItem(SAVED_KEY, JSON.stringify(next));
  }).catch(() => undefined);
}
/**
 * Five players in a row just named a court's surface (migration 186): the
 * courts already on the phone take it at once, so Courts near you and the
 * map show it without waiting for the next fetch.
 */
export function notePlayerSurface(courtId: string, surface: VotedSurface) {
  const patch = (list: Court[]) => (list.some((c) => c.id === courtId && c.playerSurface !== surface) ? list.map((c) => (c.id === courtId ? { ...c, playerSurface: surface } : c)) : list);
  for (const [key, list] of cache) cache.set(key, patch(list));
  for (const [key, kept] of named) named.set(key, { ...kept, courts: patch(kept.courts) });
  if (saved) {
    const was = saved;
    const next = Object.fromEntries(Object.entries(was).map(([key, list]) => [key, patch(list)]));
    // Written only when a kept court actually changed.
    if (Object.keys(next).some((key) => next[key] !== was[key])) {
      saved = next;
      void AsyncStorage.setItem(SAVED_KEY, JSON.stringify(next)).catch(() => undefined);
    }
  }
}

/** Signing out: the kept courts go with the rest of what this phone held for the account. */
export function forgetSavedCourts() {
  saved = {};
  courtsChanged();
  void AsyncStorage.removeItem(SAVED_KEY).catch(() => undefined);
}

async function loadCourts(center: LatLng, radiusMeters: number, key: string): Promise<Court[]> {
  let rows: Row[] | null = null;
  // The demo (no database) has its own made-up parks around its city, so the
  // courts never depend on the internet there; anywhere else it asks OpenStreetMap.
  if (!supabase) { const demo = demoCourtsNear(center, radiusMeters); if (demo.length) rows = demo; }
  if (supabase) {
    try {
      const { data, error } = await supabase.functions.invoke<{ courts?: Row[] }>('courts', { body: { lat: center.lat, lng: center.lng, km: radiusMeters / 1000 } });
      if (!error && data?.courts) rows = data.courts;
    } catch { /* straight to OpenStreetMap below */ }
  }
  // Nothing stored yet for a place nobody signed in has opened: ask OpenStreetMap directly.
  if (!rows || !rows.length) rows = await fromOpenStreetMap(center, radiusMeters);
  const out = fold(rows, center, radiusMeters);
  cache.set(key, out);
  courtsChanged();
  // The demo's made-up parks are never kept.
  if (supabase) keepCourts(key, out);
  return out;
}

async function fromOpenStreetMap(center: LatLng, radiusMeters: number): Promise<Row[]> {
  const around = `(around:${radiusMeters},${center.lat},${center.lng})`;
  const query = `[out:json][timeout:12];(node["leisure"="pitch"]["sport"="tennis"]${around};way["leisure"="pitch"]["sport"="tennis"]${around};);out center 200;`;
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `data=${encodeURIComponent(query)}`,
  });
  if (!res.ok) throw new Error(`courts ${res.status}`);
  const json = (await res.json()) as { elements?: Element[] };
  return (json.elements ?? []).flatMap((el) => {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (lat === undefined || lng === undefined) return [];
    // Who may play there, as the map's tags say: a backyard or club court is greyed here too.
    const facts = courtTagFacts(el.tags);
    return [{ id: `${el.type}${el.id}`, name: el.tags?.name ?? null, lat, lng, lit: el.tags?.lit === 'yes' ? true : null, surface: el.tags?.surface ?? null, access: facts.osm_access, fee: facts.fee, indoor: facts.indoor, book_url: facts.book_url }];
  });
}

/**
 * Courts a few hundred feet apart are one facility, so they fold into one
 * pin with a count, nearest first. Rows are taken in id order, so the same
 * court always stands for its park — and players' notes stay attached to it.
 * The map's own areas keep the nearest 80 pins; a wider ask (the ~15 miles
 * that searching and Add location look through) keeps every facility, or a
 * park across town would never be found by name.
 */
function fold(rows: Row[], center: LatLng, radiusMeters: number, cap = radiusMeters > 9000 ? 600 : 80): Court[] {
  const groups = new Map<string, Court>();
  for (const row of [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    // ~250 m cells: the courts of one park land in the same cell.
    const cell = `${Math.round(row.lat / 0.0022)},${Math.round(row.lng / 0.003)}`;
    const have = groups.get(cell);
    if (have) {
      have.count += 1;
      if (row.name && have.name === 'Tennis courts') have.name = row.name;
      if (row.lit) have.lit = true;
      if (!have.surface && row.surface) have.surface = row.surface;
      if (!have.playerSurface && isVotedSurface(row.player_surface)) have.playerSurface = row.player_surface;
      continue;
    }
    // Who may play there comes with the court whose id the pin stands under: players' answers are saved against it.
    groups.set(cell, {
      id: row.id, name: row.name ?? 'Tennis courts', lat: row.lat, lng: row.lng, count: 1, lit: row.lit ?? undefined, surface: row.surface ?? undefined,
      ...(row.access && row.access !== 'unknown' ? { access: row.access } : {}),
      ...(typeof row.fee === 'boolean' ? { fee: row.fee } : {}),
      ...(typeof row.indoor === 'boolean' ? { indoor: row.indoor } : {}),
      ...(row.book_url ? { bookUrl: row.book_url } : {}),
      ...(isVotedSurface(row.player_surface) ? { playerSurface: row.player_surface } : {}),
    });
  }
  const reach = radiusMeters / 1609.34;
  return [...groups.values()]
    .map((c) => ({ c, miles: milesBetween(center, c) }))
    .filter((x) => x.miles <= reach)
    .sort((a, b) => a.miles - b.miles)
    .slice(0, cap)
    .map((x) => x.c);
}

/** A court with how far it is from you, for a list. */
export interface CourtRow { c: Court; miles: number }

/**
 * Courts as a list reads them: nearest first, and one row per place. A big
 * park's courts can land in a few neighbouring cells, which would put
 * "Millbrook Exchange Park" in four rows; the same name within about a mile
 * and a half is one row, the nearest, with the courts added up. Unnamed
 * courts are each their own place.
 */
export function courtRows(courts: Court[], from: LatLng | null): CourtRow[] {
  const sorted = courts
    .map((c) => ({ c, miles: from ? milesBetween(from, c) : 0 }))
    .sort((a, b) => a.miles - b.miles);
  const out: CourtRow[] = [];
  const byName = new Map<string, CourtRow[]>();
  const seen = new Set<string>();
  for (const row of sorted) {
    if (seen.has(row.c.id)) continue;
    seen.add(row.c.id);
    if (row.c.name === 'Tennis courts') { out.push(row); continue; }
    const name = plain(row.c.name);
    const same = byName.get(name)?.find((kept) => milesBetween(kept.c, row.c) <= 1.5);
    if (same) {
      same.c = { ...same.c, count: same.c.count + row.c.count, lit: same.c.lit || row.c.lit || undefined, surface: same.c.surface ?? row.c.surface, playerSurface: same.c.playerSurface ?? row.c.playerSurface };
      continue;
    }
    const kept = { ...row };
    out.push(kept);
    byName.set(name, [...(byName.get(name) ?? []), kept]);
  }
  return out;
}

/**
 * Bigger parks first, with a limit (the owner, Oct 4): each court past the
 * first counts as a quarter of a mile closer, a mile closer at most. So of
 * two places about as far, the one with more courts leads (more chance one
 * is free), but a big park far away never jumps a close court:
 *   4 courts at 1.6 mi (counts as 0.85) comes before 1 court at 1 mi;
 *   2 courts at 1.2 mi (0.95) comes before 1 court at 1 mi;
 *   6 courts at 3 mi (2) comes after 1 court at 1 mi;
 *   8 courts at 15 mi (14) comes after 1 court at 1 mi.
 * The miles shown on each row stay the real ones.
 */
export const sizeBonusMiles = (count: number) => Math.min(1, 0.25 * (Math.max(1, count) - 1));

/** Rows in that order: by distance less the size bonus, then nearest on a tie. */
export function biggerFirst(rows: CourtRow[]): CourtRow[] {
  return [...rows].sort((a, b) => (a.miles - sizeBonusMiles(a.c.count)) - (b.miles - sizeBonusMiles(b.c.count)) || a.miles - b.miles);
}

/** A searched place, as far as ordering its courts goes (FoundPlace in places/geocode has the rest). */
export interface SearchedPlace { lat: number; lng: number; kind: 'area' | 'spot'; reach: number }

/** Each court past the first, as a share of the place's reach. */
const PER_EXTRA_COURT = 0.1;
/** Each post or open hit there in the last 7 days (the map's ring), as a share of the reach. */
const PER_PLAYED = 0.05;
/** All of it together, never more than this share of the reach… */
const MOST_SHARE = 0.4;
/** …nor more than this many miles. */
const MOST_MILES = 4;
/** Past the place's edge, each mile counts this many. */
const PAST_EDGE = 2;

/**
 * How far a court "counts as" when a whole city, town or neighbourhood was
 * searched (the owner, Oct 5: "bigger courts, more popular ones first
 * because you're just searching a city … if it's at the outskirts maybe
 * still prioritize closer to city"). The round 3 rule for Courts near you
 * (sizeBonusMiles), scaled to the place: "a mile" means little in a big
 * city and a lot in a neighbourhood, so every bonus is a share of how far
 * the place reaches from its middle (its `reach`, from its outline):
 *   - each court past the first: a tenth of the reach closer;
 *   - each post or open hit there this week: a twentieth closer;
 *   - together never more than two fifths of the reach, nor 4 miles, so a
 *     big park can move up the list but never from the edge to the middle;
 *   - past the place's edge each mile counts double, so a big complex on
 *     the outskirts never beats a good park in town.
 * Raleigh reaches about 9 miles (a court is 0.9 mi, a post 0.45 mi, at most 3.6 mi):
 *   4 courts at 1.5 mi (counts as -1.2) comes before
 *   2 courts at 3 mi with 5 posts or hits this week (-0.2), before
 *   1 quiet court at 0.8 mi (0.8), before
 *   23 courts at 6.2 mi (2.6), before
 *   30 courts at 11 mi, past the edge (9.3).
 * The miles shown on each row stay the real ones, from the middle.
 */
export function placeMiles(miles: number, count: number, played: number, place: SearchedPlace): number {
  const reach = Math.max(1, place.reach);
  const far = miles <= reach ? miles : reach + PAST_EDGE * (miles - reach);
  const bonus = Math.min(MOST_SHARE * reach, MOST_MILES, reach * (PER_EXTRA_COURT * (Math.max(1, count) - 1) + PER_PLAYED * Math.max(0, played)));
  return far - bonus;
}

/**
 * The courts of a searched place, best first, as its list reads them. Rows
 * carry their miles from the searched spot (courtRows from there).
 * - An area (a city, a neighbourhood): by placeMiles; the places whose names
 *   read as public (parks, rec centres, schools) first, as Courts near you
 *   does, then the other named ones.
 * - A spot (an address, a street, a park): purely nearest first. Someone who
 *   typed an address wants what is near that door, not the city's best.
 * Members-only and private courts are never listed (they stay greyed on the
 * map). Unnamed courts say too little to list where there are enough named
 * places (five or more); where there are fewer (a small town, or the map's
 * own data with few names), every open court is listed, ranked together, so
 * a court a mile from the middle is never left off for a named one 14 miles out.
 * `played` says how many posts and open hits a court had this week.
 */
export function rankForPlace(rows: CourtRow[], place: SearchedPlace, played: (c: Court) => number, max = 25): CourtRow[] {
  const open = rows.filter((r) => !isClosedCourt(r.c));
  const named = open.filter((r) => r.c.name !== 'Tennis courts');
  const enoughNamed = named.length >= 5;
  const pool = enoughNamed ? named : open;
  if (place.kind === 'spot') return [...pool].sort((a, b) => a.miles - b.miles).slice(0, max);
  const score = new Map(pool.map((r) => [r.c.id, placeMiles(r.miles, r.c.count, played(r.c), place)]));
  const best = (list: CourtRow[]) => [...list].sort((a, b) => (score.get(a.c.id) ?? 0) - (score.get(b.c.id) ?? 0) || a.miles - b.miles);
  if (!enoughNamed) return best(pool).slice(0, max);
  return [...best(pool.filter((r) => looksPublic(r.c.name))), ...best(pool.filter((r) => !looksPublic(r.c.name)))].slice(0, max);
}

/** Courts found by name; `cut`: there were more than fit, so one that is not among them may still exist. */
interface NamedCourts { courts: Court[]; cut: boolean }
const named = new Map<string, NamedCourts>();
/** The most rows one question by name brings back. */
const MOST_NAMED = 500;
const BASE_COLUMNS = 'id,name,lat,lng,lit,surface';
const ACCESS_COLUMNS = 'access,fee,indoor,book_url';
/** Set once the courts table turns out to have no access columns (a database before migration 60). */
let noAccessColumns = false;
/** Set once the courts table turns out to have no player_surface (a database before migration 186). */
let noPlayerSurface = false;

/**
 * Courts within about 140 miles whose name answers every word typed, from our
 * own database, for a place beyond the courts already on the phone: the first
 * word starts a word of the name ("god" finds Robert V. Godbold Park), the
 * others are in it. All of them are asked for, as the first alone brings back
 * more courts than fit where it is a common one: with 600 called "Lake …",
 * "lake johnson" was not found (sweep Dec 30). Two letters at least: one
 * letter matches a thousand courts. The pages narrow the answer themselves
 * (courtName's score). Answers are kept for the session, and one that had
 * room for every court answers what is typed after it too, with no new
 * question. The demo searches its own made-up parks.
 *
 * `anywhere`: no such limit, for someone whose town isn't known (positions
 * homeIsStandIn): `near` then only says which come first.
 *
 * What is typed is read without accents, but the database is not: a word
 * after the first is asked for with any letter where an accent may stand
 * ("jose" is j___), or San José was not found (sweep Dec 30); and a first
 * word may follow Hawaii's mark ("iolani" for ʻIolani School).
 *
 * One question each time. Only when that brings back more than fit are more
 * asked: the names that start with what was typed, so "Lake Park" is there
 * among all the Lake Something Parks, and the words as they were typed, so
 * the loose letters never crowd one of those out (`once`: never).
 */
export async function searchCourtsByName(text: string, near: LatLng, anywhere = false, once = false): Promise<NamedCourts> {
  // Only letters, digits, apostrophes and hyphens reach the query, so nothing typed can change its meaning.
  const words = nameWords(text).filter((w) => !/[^\p{L}\p{N}'-]/u.test(w));
  const typed = words.join(' ');
  if (words.join('').length < 2) return { courts: [], cut: false };
  // The first word of two letters or more; none in "A. E.", the start of "A. E. Finley".
  const main = words.find((w) => w.length >= 2);
  // The demo looks through its own made-up parks.
  const reach = anywhere ? Infinity : 300000;
  if (!supabase) return { courts: fold(demoCourtsNamed(main ?? words[0]), near, reach), cut: false };
  const where = anywhere ? 'anywhere' : `${near.lat.toFixed(1)},${near.lng.toFixed(1)}`;
  for (let n = typed.length; n >= 2; n -= 1) {
    const kept = named.get(`${typed.slice(0, n)}|${where}`);
    if (kept && (n === typed.length || !kept.cut)) return kept;
  }
  const db = supabase;
  // (An apostrophe asks for any mark there: the map's names have both ' and ’.)
  const like = (w: string) => w.replace(/'/g, '_');
  const loose = (w: string) => like(w).replace(/[aeiouyncsz]/g, '_');
  // What a word of the name may start with. Hawaii's mark, in each way the map writes it, stands before a vowel only
  // (never "any one letter": "ark" would bring back every Park).
  const starts = !main ? [] : [like(main), ...(/^[aeiou]/.test(main) ? ['\u02bb', '\u2018', '\u2019', "'"].map((mark) => mark + like(main)) : [])];
  const ask = async (way: 'loose' | 'typed' | 'begins'): Promise<Row[]> => {
    const question = (columns: string) => {
      let q = db.from('courts').select(columns).limit(MOST_NAMED);
      // (By name, so one called just that comes first.)
      if (way === 'begins') q = q.ilike('name', `${plain(text).replace(/[^\p{L}\p{N} -]/gu, '_').split(' ').map((w, i) => (i ? loose(w) : w)).join(' ')}%`).order('name');
      else if (!main) q = q.ilike('name', `${words.join('% ')}%`);
      else {
        q = q.or(starts.flatMap((w) => [`name.ilike."${w}%"`, `name.ilike."% ${w}%"`]).join(','));
        for (const w of words) if (w !== main) q = q.ilike('name', `%${way === 'loose' ? loose(w) : like(w)}%`);
      }
      return anywhere ? q : q.gte('lat', near.lat - 2).lte('lat', near.lat + 2).gte('lng', near.lng - 2.5).lte('lng', near.lng + 2.5);
    };
    const columns = () => [BASE_COLUMNS, noAccessColumns ? null : ACCESS_COLUMNS, noPlayerSurface ? null : 'player_surface'].filter(Boolean).join(',');
    let { data, error } = await question(columns());
    // A database before migration 186 has no player_surface, one before 60 no access columns: ask without them from now on.
    for (let tries = 0; error && tries < 2; tries++) {
      if (!noPlayerSurface && /player_surface/.test(error.message)) noPlayerSurface = true;
      else if (!noAccessColumns && /access|book_url|indoor|\bfee\b/.test(error.message)) noAccessColumns = true;
      else break;
      ({ data, error } = await question(columns()));
    }
    if (error) throw error;
    return (data ?? []) as unknown as Row[];
  };
  let rows = await ask('loose');
  const full = rows.length >= MOST_NAMED;
  if (full && !once) {
    // (One word alone was asked for as it was typed already.)
    const more = await Promise.all([ask('begins').catch(() => []), main && words.length > 1 ? ask('typed').catch(() => []) : []]);
    rows = [...new Map([...rows, ...more.flat()].map((r) => [r.id, r])).values()];
  }
  // (Only first letters so far: a fuller name can be written without the spaces they were looked for with, so they never stand in for it.)
  const out = { courts: fold(rows, near, reach, 3 * MOST_NAMED), cut: full || !main };
  named.set(`${typed}|${where}`, out);
  return out;
}
