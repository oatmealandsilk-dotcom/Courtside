// CourtSide — tennis courts near a spot, from our own database.
//
// The app asks with {lat, lng, km}. Each square of the map (a quarter of a
// degree, about 25 km across) is fetched from OpenStreetMap once, every
// court in it is kept in public.courts, and later asks are answered from
// there; a square is looked at again after two months, behind an answer that
// never waits for it. Only a signed-in player
// (or the seeding token) can make the function go to OpenStreetMap; anyone
// else gets what is already stored.
//
// Each court also keeps what the map says about who may play there (public,
// members only, pay to book, private), fees, indoors and a Book link
// (migration 60; read by tags.ts). Players' corrections are never
// overwritten: the database keeps them and works out what the app shows.
//
// Deploy:   supabase functions deploy courts --no-verify-jwt
// Secrets:  COURTS_SEED_TOKEN   (optional — lets a script fill in many cities, or the whole country from a map extract, at once; unset it after)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { cleanLink, courtTagFacts, type CourtAccess } from './tags.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const CELL = 0.25;
const FRESH_MS = 60 * 24 * 60 * 60 * 1000;
// The public query servers, tried in turn when one is busy.
const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

interface Element { id: number; type: string; lat?: number; lon?: number; center?: { lat: number; lon: number }; bounds?: { minlat: number; minlon: number; maxlat: number; maxlon: number }; tags?: Record<string, string> }

/**
 * The query for one square: every tennis court in it, and every named place
 * a court can sit inside (a park, a school, a club, a neighbourhood), since
 * most courts carry no name of their own and the place around them does.
 */
export function squareQuery(box: string, timeout = 25) {
  const tennis = `["leisure"="pitch"]["sport"~"(^|;)tennis(;|$)"](${box})`;
  const places = [
    `["leisure"~"^(park|sports_centre|recreation_ground|stadium|golf_course|garden|nature_reserve|common)$"]["name"](${box})`,
    `["amenity"~"^(school|college|university|community_centre|social_facility|place_of_worship)$"]["name"](${box})`,
    `["club"]["name"](${box})`,
    `["landuse"~"^(residential|recreation_ground|education|religious)$"]["name"](${box})`,
    `["building"~"^(apartments|school|university)$"]["name"](${box})`,
  ];
  return `[out:json][timeout:${timeout}];(node${tennis};way${tennis};relation${tennis};way${places.join(';way')};relation${places.join(';relation')};);out tags bb;`;
}

/** Where a court or a place is: its point, or the middle of its outline. */
function spotOf(el: Element): { lat: number; lng: number } | null {
  if (el.lat !== undefined && el.lon !== undefined) return { lat: el.lat, lng: el.lon };
  if (el.center) return { lat: el.center.lat, lng: el.center.lon };
  if (el.bounds) return { lat: (el.bounds.minlat + el.bounds.maxlat) / 2, lng: (el.bounds.minlon + el.bounds.maxlon) / 2 };
  return null;
}

/** How specific a surrounding place is: a club or a park names courts better than a whole neighbourhood. */
const placeRank = (tags: Record<string, string>) =>
  tags.club || tags.leisure === 'sports_centre' || tags.leisure === 'stadium' ? 0
  : tags.leisure ? 1
  : tags.amenity || tags.building ? 2
  : 3;

/** A court's own name only when it says more than "Court 3". */
const ownName = (tags?: Record<string, string>) => {
  const n = tags?.name?.trim();
  return n && !/^(tennis\s*)?courts?\s*#?\s*\d*[a-z]?$/i.test(n) ? n : null;
};

/** Trails and game lands are long or huge: a court inside their outline's box is rarely really in them. */
const tooLoose = (tags: Record<string, string>) => /greenway|trail\b|game land|state park|national|state forest/i.test(tags.name ?? '') && !tags.club;
/** Bigger than this (about 4 km², a club's golf course is allowed a little more), an outline's box says little about what is inside it. */
const maxArea = (rank: number) => (rank === 0 ? 0.0006 : 0.0004);

/** The name of the place a court sits in: the most specific, smallest one around it, else the nearest park or club within 250 m, or anything within 120 m. */
function nameFor(lat: number, lng: number, places: Element[]): string | null {
  let best: { name: string; rank: number; area: number } | null = null;
  for (const p of places) {
    const b = p.bounds;
    if (!b || lat < b.minlat || lat > b.maxlat || lng < b.minlon || lng > b.maxlon || tooLoose(p.tags!)) continue;
    const rank = placeRank(p.tags!);
    const area = (b.maxlat - b.minlat) * (b.maxlon - b.minlon);
    if (area > maxArea(rank)) continue;
    if (!best || rank < best.rank || (rank === best.rank && area < best.area)) best = { name: p.tags!.name, rank, area };
  }
  if (best) return best.name.slice(0, 160);
  let near: { name: string; d: number } | null = null;
  for (const p of places) {
    const c = spotOf(p);
    if (!c || tooLoose(p.tags!)) continue;
    const d = Math.hypot((c.lat - lat) * 111_000, (c.lng - lng) * 111_000 * Math.cos((lat * Math.PI) / 180));
    // A park or club a short walk away, or anything right next door.
    const reach = placeRank(p.tags!) <= 1 ? 250 : 120;
    if (d <= reach && (!near || d < near.d)) near = { name: p.tags!.name, d };
  }
  return near ? near.name.slice(0, 160) : null;
}

/** Fetches one square from OpenStreetMap and keeps every court in it. Says what went wrong, or null. */
async function syncCell(cell: string, until: number): Promise<string | null> {
  const [i, j] = cell.split(':').map(Number);
  const box = `${i * CELL},${j * CELL},${(i + 1) * CELL},${(j + 1) * CELL}`;
  const query = squareQuery(box);
  let elements: Element[] | null = null;
  const tried: string[] = [];
  for (const [n, url] of MIRRORS.entries()) {
    // The main server gets the longest; a backup only what is left of the time.
    const wait = Math.min(n === 0 ? 25000 : 12000, until - Date.now());
    if (wait < 3000) { tried.push('out of time'); break; }
    try {
      // The servers turn away anything that does not say what app is asking.
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'accept': 'application/json', 'user-agent': 'CourtSide/1.0 (https://courtsidebase.com; support@courtsidebase.com)' }, body: `data=${encodeURIComponent(query)}`, signal: AbortSignal.timeout(wait) });
      if (!res.ok) { tried.push(`${new URL(url).host} ${res.status}`); continue; }
      elements = ((await res.json()) as { elements?: Element[] }).elements ?? [];
      break;
    } catch (e) { tried.push(`${new URL(url).host} ${String(e).slice(0, 60)}`); }
  }
  if (!elements) return `no answer: ${tried.join('; ')}`;
  return await saveCell(cell, elements);
}

/** Keeps every court in one square, and notes the square as fetched. */
async function saveCell(cell: string, elements: Element[]): Promise<string | null> {
  const isCourt = (el: Element) => el.tags?.leisure === 'pitch' && /(^|;)tennis(;|$)/.test(el.tags?.sport ?? '');
  const places = elements.filter((el) => !isCourt(el) && el.tags?.name);
  const rows = elements.filter(isCourt).flatMap((el) => {
    const spot = spotOf(el);
    if (!spot || !['node', 'way', 'relation'].includes(el.type)) return [];
    const { lat, lng } = spot;
    return [{
      id: `${el.type}${el.id}`,
      // Its own name when it has a real one; else the park, school or club it sits in.
      name: ownName(el.tags)?.slice(0, 160) ?? nameFor(lat, lng, places),
      lat, lng,
      lit: el.tags?.lit === 'yes' ? true : el.tags?.lit === 'no' ? false : null,
      surface: el.tags?.surface?.slice(0, 40) ?? null,
      ...courtTagFacts(el.tags),
      updated_at: new Date().toISOString(),
    }];
  });
  const problem = await saveCourts(rows);
  if (problem) return problem;
  const { error } = await admin.from('court_areas').upsert({ cell, fetched_at: new Date().toISOString(), found: rows.length });
  return error ? `area: ${error.message}` : null;
}

/** The columns migration 60 added. Until it is applied they are left out, so saving keeps working. */
const FACT_KEYS = ['osm_access', 'fee', 'indoor', 'book_url'] as const;
let noFactColumns = false;
const withoutFacts = <T extends Record<string, unknown>>(row: T) => Object.fromEntries(Object.entries(row).filter(([k]) => !(FACT_KEYS as readonly string[]).includes(k)));
/**
 * Only a missing column means a database before migration 60: PostgREST's
 * PGRST204 or Postgres's 42703 ("column … does not exist"), naming one of
 * those columns. Anything else (a refused value, a network hiccup) must not
 * switch them off for the rest of this copy's life.
 */
const lacksFactColumns = (error: { code?: string; message: string }) =>
  (error.code === 'PGRST204' || error.code === '42703' || /does not exist|schema cache/i.test(error.message))
  && /osm_access|access|book_url|indoor|\bfee\b/.test(error.message);

/** Set once the courts table turns out to have no player_surface (a database before migration 186). */
let noPlayerSurface = false;
const lacksPlayerSurface = (error: { code?: string; message: string }) =>
  (error.code === 'PGRST204' || error.code === '42703' || /does not exist|schema cache/i.test(error.message)) && /player_surface/.test(error.message);

/** Keeps courts, 500 at a time. Says what went wrong, or null. */
async function saveCourts(rows: Record<string, unknown>[]): Promise<string | null> {
  for (let k = 0; k < rows.length; k += 500) {
    const part = rows.slice(k, k + 500);
    let { error } = await admin.from('courts').upsert(noFactColumns ? part.map(withoutFacts) : part);
    // A database before migration 60: save without the access columns from now on.
    if (error && !noFactColumns && lacksFactColumns(error)) {
      noFactColumns = true;
      ({ error } = await admin.from('courts').upsert(part.map(withoutFacts)));
    }
    if (error) return `saving: ${error.message}`;
  }
  return null;
}

/** One square from the country-wide import: its courts, already named, and whether the square is whole (a square on the border is only partly in the map extract). */
interface SeedSquare { cell: string; partial?: boolean; rows: { id: string; name: string | null; lat: number; lng: number; lit: boolean | null; surface: string | null; access?: CourtAccess; fee?: boolean | null; indoor?: boolean | null; book_url?: string | null }[] }

const ACCESS: readonly string[] = ['public', 'members', 'pay', 'private', 'unknown'];

/** Keeps the import's courts as they come, and notes each whole square as fetched so the app never asks OpenStreetMap about it again for two months. */
async function saveNamed(squares: SeedSquare[]): Promise<string | null> {
  const at = new Date().toISOString();
  const rows = [];
  for (const sq of squares) {
    if (typeof sq?.cell !== 'string' || !/^-?[0-9]{1,3}:-?[0-9]{1,4}$/.test(sq.cell) || !Array.isArray(sq.rows)) return 'square?';
    for (const r of sq.rows) {
      if (typeof r?.id !== 'string' || !/^(node|way|relation)[0-9]{1,15}$/.test(r.id) || !Number.isFinite(r.lat) || !Number.isFinite(r.lng)) return `court? ${String(r?.id).slice(0, 30)}`;
      rows.push({
        id: r.id,
        name: typeof r.name === 'string' ? r.name.slice(0, 160) : null,
        lat: r.lat, lng: r.lng,
        lit: typeof r.lit === 'boolean' ? r.lit : null,
        surface: typeof r.surface === 'string' ? r.surface.slice(0, 40) : null,
        // The import reads the tags itself (tags.ts); anything it did not send stays unknown.
        osm_access: typeof r.access === 'string' && ACCESS.includes(r.access) ? r.access : 'unknown',
        fee: typeof r.fee === 'boolean' ? r.fee : null,
        indoor: typeof r.indoor === 'boolean' ? r.indoor : null,
        book_url: cleanLink(r.book_url),
        updated_at: at,
      });
    }
  }
  // An import that sent none of these (an older script) leaves what is stored alone.
  const sentFacts = squares.some((sq) => sq.rows.some((r) => ['access', 'fee', 'indoor', 'book_url'].some((k) => k in r)));
  const problem = await saveCourts(sentFacts ? rows : rows.map(withoutFacts));
  if (problem) return problem;
  const whole = squares.filter((sq) => !sq.partial).map((sq) => ({ cell: sq.cell, fetched_at: at, found: sq.rows.length }));
  for (let k = 0; k < whole.length; k += 500) {
    const { error } = await admin.from('court_areas').upsert(whole.slice(k, k + 500));
    if (error) return `area: ${error.message}`;
  }
  return null;
}

// Work that goes on after the answer has gone out (as whoop, garmin and trackers do).
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
const behind = (work: Promise<unknown>) => {
  const quiet = work.catch((e) => console.warn('[courts] looking again', String(e).slice(0, 200)));
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(quiet);
};
/** After a look that failed, a square is left alone this long before the next. */
const AGAIN_MS = 24 * 60 * 60 * 1000;
/**
 * Squares never fetched that could not be fetched just now, and when: left alone for ten minutes by this copy of the function,
 * so while the map servers are down one such square doesn't hold back a town's own courts for everyone who opens it.
 */
const failed = new Map<string, number>();
const LEFT_ALONE_MS = 10 * 60 * 1000;
/**
 * Squares we have, over two months old, fetched again. Each is claimed first (its date moved on to a day short of two
 * months ago), so many people opening one town ask OpenStreetMap once, and a square it gives no answer for waits a day.
 */
async function lookAgain(cells: string[]) {
  const { data: mine, error } = await admin.from('court_areas').update({ fetched_at: new Date(Date.now() - FRESH_MS + AGAIN_MS).toISOString() })
    .in('cell', cells).lt('fetched_at', new Date(Date.now() - FRESH_MS).toISOString()).select('cell');
  if (error) throw error;
  const until = Date.now() + 60000;
  for (const { cell } of mine ?? []) {
    if (until - Date.now() < 5000) break;
    const problem = await syncCell(cell, until);
    if (problem) console.warn('[courts] looking again', `${cell}: ${problem}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'post only' }, 405);
  const body = await req.json().catch(() => ({})) as { lat?: number; lng?: number; km?: number; token?: string; cell?: string; elements?: Element[]; batch?: SeedSquare[] };
  const seedToken = Deno.env.get('COURTS_SEED_TOKEN') ?? '';
  // The country-wide import names its courts itself and hands over many squares at once.
  if (seedToken && body.token === seedToken && Array.isArray(body.batch)) {
    const problem = await saveNamed(body.batch.slice(0, 2000));
    return problem ? json({ error: problem }, 500) : json({ squares: body.batch.length });
  }
  // The seeding script fetches squares itself and hands them over whole.
  if (seedToken && body.token === seedToken && typeof body.cell === 'string' && Array.isArray(body.elements)) {
    if (!/^-?[0-9]{1,3}:-?[0-9]{1,4}$/.test(body.cell)) return json({ error: 'cell?' }, 400);
    const problem = await saveCell(body.cell, body.elements.slice(0, 60000));
    return problem ? json({ error: problem }, 500) : json({ saved: body.elements.length });
  }
  const lat = Number(body.lat), lng = Number(body.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) return json({ error: 'where?' }, 400);
  const km = Math.min(25, Math.max(1, Number(body.km) || 9));

  // Only someone signed in (or the seeding script) sends the function to OpenStreetMap.
  let mayFetch = !!seedToken && body.token === seedToken;
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!mayFetch && bearer) mayFetch = !!(await admin.auth.getUser(bearer)).data.user;

  const dLat = km / 111;
  const dLng = km / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  let synced = 0;
  const problems: string[] = [];
  if (mayFetch) {
    const cells: { cell: string; far: number }[] = [];
    for (let i = Math.floor((lat - dLat) / CELL); i <= Math.floor((lat + dLat) / CELL); i++) {
      for (let j = Math.floor((lng - dLng) / CELL); j <= Math.floor((lng + dLng) / CELL); j++) {
        // How far the square's nearest edge is, 0 for the one you stand in: the nearest go first, as four at most are fetched.
        const up = Math.max(0, i * CELL - lat, lat - (i + 1) * CELL);
        const across = Math.max(0, j * CELL - lng, lng - (j + 1) * CELL) * Math.cos((lat * Math.PI) / 180);
        cells.push({ cell: `${i}:${j}`, far: Math.hypot(up, across) });
      }
    }
    const nearest = cells.sort((x, y) => x.far - y.far).map((c) => c.cell);
    const { data: known, error: unread } = await admin.from('court_areas').select('cell, fetched_at').in('cell', nearest);
    const fetchedAt = new Map((known ?? []).map((a) => [a.cell as string, new Date(a.fetched_at).getTime()]));
    // Only a square never fetched is waited for: at most four a call, one after another, within a minute, so a
    // wide ask cannot flood the servers or keep the app waiting. Where part of the area is known already, its courts
    // wait a few seconds at most. (The list of squares not read is not a list of none: nothing is fetched then.)
    const never = unread ? [] : nearest.filter((c) => !fetchedAt.has(c) && Date.now() - (failed.get(c) ?? 0) > LEFT_ALONE_MS).slice(0, 4);
    const until = Date.now() + (fetchedAt.size ? 15000 : 60000);
    for (const cell of never) {
      if (until - Date.now() < 5000) break;
      const problem = await syncCell(cell, until);
      if (problem) { problems.push(`${cell}: ${problem}`); failed.set(cell, Date.now()); } else { synced++; failed.delete(cell); }
    }
    // One fetched over two months ago has its courts here already: they are sent now, and it is looked at again behind the answer.
    const old = nearest.filter((c) => Date.now() - (fetchedAt.get(c) ?? Infinity) >= FRESH_MS).slice(0, 4 - never.length);
    if (old.length) behind(lookAgain(old));
  }

  // The database hands back a thousand rows at a time; a big city has more.
  const courts: unknown[] = [];
  // player_surface: what five players in a row said (migration 186). The sync above never sends it, so it is never overwritten.
  const columns = (facts: boolean) => `id, name, lat, lng, lit, surface${facts ? ', access, fee, indoor, book_url' : ''}${noPlayerSurface ? '' : ', player_surface'}`;
  for (let from = 0; from < 4000; from += 1000) {
    const page = (facts: boolean) => admin.from('courts').select(columns(facts))
      .gte('lat', lat - dLat).lte('lat', lat + dLat).gte('lng', lng - dLng).lte('lng', lng + dLng)
      .order('id').range(from, from + 999);
    let { data, error } = await page(!noFactColumns);
    // A database before migration 186 answers without players' surface; one before 60, without the access columns.
    for (let tries = 0; error && tries < 2; tries++) {
      if (!noPlayerSurface && lacksPlayerSurface(error)) noPlayerSurface = true;
      else if (!noFactColumns && lacksFactColumns(error)) noFactColumns = true;
      else break;
      ({ data, error } = await page(!noFactColumns));
    }
    if (error) return json({ error: 'courts unavailable' }, 503);
    courts.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return json({ courts, synced, ...(problems.length ? { problems } : {}), ...(mayFetch ? {} : { stored: true }) });
});
