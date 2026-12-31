// CourtSide: the picture a shared profile shows in iMessage, WhatsApp and the
// rest (a Supabase Edge Function).
//
//   GET /functions/v1/profile-card?id=<player's id>   ->   a 900 x 900 JPEG
//   GET /functions/v1/profile-card?ref=<@handle>&for=group|app   ->   the same, for an invite link:
//                                 the face and name of whoever is inviting, "invited you to hit"
//
// share.courtsidebase.com (cloudflare/share-worker.js) names this address as
// a profile link's preview picture: the player's photo, name, level and town. card.ts draws it.
//
// Who gets a card: it asks share_preview with the PUBLIC key, exactly as a
// signed-out visitor to the shared page does, so it can never show more than
// that page. A private account, a teen, or an account that is gone gets the
// general CourtSide picture instead, and so does anything that goes wrong.
// The service key is never read here.
//
// Deploy:   npx supabase functions deploy profile-card --no-verify-jwt
// --no-verify-jwt because a preview robot has no login. No secrets to set.
// It loads its fonts and its drawing program (resvg) from our own website,
// public/profile-card/, so the website has to be published first.
import { initWasm, Resvg } from 'npm:@resvg/resvg-wasm@2.6.2';
import jpeg from 'npm:jpeg-js@0.4.4';
import { Buffer } from 'node:buffer';
import { backdrop, cardSvg, SMALL, smallSvg, type Measure, type Player } from './card.ts';

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
const KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SITE = Deno.env.get('CARD_FILES') ?? 'https://app.courtsidebase.com';
const FALLBACK = 'https://app.courtsidebase.com/waitlist/og.png';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Where a player's picture may be loaded from: our own storage (both its names), and the picture Google sign-in gives. */
const PHOTO_HOSTS = new Set([hostOf(SUPABASE_URL), 'auth.courtsidebase.com', 'lh3.googleusercontent.com'].filter(Boolean));
function hostOf(url: string) { try { return new URL(url).host; } catch { return ''; } }
const PHOTO_MAX = 3_000_000;
/** Longest side, in pixels. The app saves photos far smaller; a tiny file can unpack into a picture too big to hold. */
const EDGE_MAX = 2048;
/** The picture's side, in pixels: as wide as Apple asks a preview to be, and quicker to draw than anything larger. */
const SIDE = 900;

let tools: Promise<Uint8Array[]> | null = null;
/** The drawing program and the two fonts, loaded once for as long as this copy runs. */
function ready(): Promise<Uint8Array[]> {
  const file = async (name: string) => {
    const r = await fetch(`${SITE}/profile-card/${name}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  };
  tools ??= (async () => {
    const [wasm, ...fonts] = await Promise.all([file('resvg-2.6.2.wasm'), file('inter-500Medium.ttf'), file('inter-600SemiBold.ttf')]);
    await initWasm(wasm);
    return fonts;
  })().catch((e) => { tools = null; throw e; });
  return tools;
}

/** A picture's kind by its first bytes: only what the drawing program reads (never an SVG, which can point elsewhere). */
function kindOf(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  return null;
}

/** A JPEG's or PNG's size in pixels, read from its header without unpacking it; null when it is not there. */
function sizeOf(b: Uint8Array, kind: string): [number, number] | null {
  const two = (i: number) => (b[i] << 8) | b[i + 1];
  if (kind === 'image/png') return b.length > 24 ? [two(16) * 65536 + two(18), two(20) * 65536 + two(22)] : null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i += 1; continue; }
    // Marks with no length after them: no real photo has one before its size, and stepping over one would misread it.
    if (m < 0xc0 || (m >= 0xd0 && m <= 0xd9)) return null;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [two(i + 7), two(i + 5)];
    i += 2 + two(i + 2);
  }
  return null;
}

/** Their picture as a data: address; undefined (initials are drawn) when there is none or it cannot be read. */
async function photo(url: unknown): Promise<string | undefined> {
  try {
    const at = new URL(String(url));
    if (at.protocol !== 'https:' || !PHOTO_HOSTS.has(at.host)) return undefined;
    // On our own address, only an uploaded file: never another program there, this one included.
    if (at.host !== 'lh3.googleusercontent.com' && (!at.pathname.startsWith('/storage/v1/object/public/') || at.pathname.includes('%'))) return undefined;
    const r = await fetch(at, { redirect: 'error', signal: AbortSignal.timeout(5000) });
    if (!r.ok || !r.body || Number(r.headers.get('content-length') ?? 0) > PHOTO_MAX) { await r.body?.cancel(); return undefined; }
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const part of r.body) {
      size += part.length;
      if (size > PHOTO_MAX) return undefined;
      parts.push(part);
    }
    const bytes = Buffer.concat(parts);
    const kind = kindOf(bytes);
    const shape = kind && sizeOf(bytes, kind);
    if (!shape || Math.min(...shape) < 1 || Math.max(...shape) > EDGE_MAX) return undefined;
    return kind ? `data:${kind};base64,${bytes.toString('base64')}` : undefined;
  } catch { return undefined; }
}

/** Our own account shows no level, as on its pages (src/features/players/official.ts). */
const OFFICIAL = new Set(['44ea8c4f-3b74-459b-994e-ff3d28598324']);

const HANDLE = /^[a-z0-9_]{2,24}$/;
/** What an invite's card says under the name: only these words, never any from the link. */
const INVITES: Record<string, string> = { group: 'invited you to a tennis group', app: 'invited you to hit' };

type Shown = Omit<Player, 'photo'> & { avatarUrl?: string };

/** What a signed-out stranger may see (share_preview's answer); null when that is nothing. */
async function seen(kind: 'profile' | 'referrer', id: string) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/share_preview`, {
    method: 'POST',
    headers: { apikey: KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ p_kind: kind, p_id: id }),
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw new Error(`share_preview: ${r.status}`);
  const got = await r.json();
  return got && got.open === true && got.author ? got : null;
}

/** Whoever is inviting: their name and face, and what the invite is to. */
async function inviter(handle: string, words: string): Promise<Shown | null> {
  const author = (await seen('referrer', handle))?.author;
  return author ? { id: String(author.id ?? ''), name: String(author.name ?? ''), handle: String(author.handle ?? ''), avatarUrl: author.avatarUrl, invite: words } : null;
}

async function player(id: string): Promise<Shown | null> {
  const got = await seen('profile', id);
  if (!got) return null;
  const { author, profile } = got;
  // A UTR still waiting for its check comes under another name (unverifiedRating, migration 250) and is left out.
  return {
    id, name: String(author.name ?? ''), handle: String(author.handle ?? ''), location: author.location, isCoach: !!author.isCoach,
    system: profile?.skillSystem, rating: OFFICIAL.has(id) ? undefined : profile?.rating, avatarUrl: author.avatarUrl,
  };
}

async function draw(p: Player): Promise<Uint8Array> {
  const fontBuffers = await ready();
  const font = { fontBuffers, defaultFontFamily: 'Inter', loadSystemFonts: false };
  const measure: Measure = (text, size, weight) => {
    const safe = text.replace(/[&<>]/g, 'x');
    const probe = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="200"><text x="0" y="150" font-family="Inter" font-weight="${weight}" font-size="100">${safe}</text></svg>`, { font });
    const box = probe.getBBox();
    const width = box ? box.x + box.width : 0;
    box?.free(); probe.free();
    return width * size / 100;
  };
  let behind: string | undefined;
  if (p.photo) {
    const tiny = new Resvg(smallSvg(p.photo), { font });
    const drawn = tiny.render();
    const pixels = Buffer.from(backdrop(drawn.pixels));
    drawn.free(); tiny.free();
    behind = `data:image/jpeg;base64,${jpeg.encode({ data: pixels, width: SMALL, height: SMALL }, 95).data.toString('base64')}`;
  }
  const resvg = new Resvg(cardSvg({ ...p, behind }, measure), { font, fitTo: { mode: 'width', value: SIDE } });
  const image = resvg.render();
  // JPEG, not PNG: a photo comes to about 100 KB instead of 800, and WhatsApp drops large pictures.
  const out = jpeg.encode({ data: Buffer.from(image.pixels), width: image.width, height: image.height }, 88).data;
  image.free(); resvg.free();
  return new Uint8Array(out);
}

/* The last cards drawn, so a link in a busy group chat is drawn once. Who may be seen is asked again every time, and a
   card is kept under what is on it: someone who goes private stops at once, and a new photo or level is drawn afresh. */
const CACHE_MAX = 60;
const KEEP = 10 * 60_000;
const cache = new Map<string, { at: number; card: Uint8Array }>();

const general = (seconds: number) => new Response(null, { status: 302, headers: { location: FALLBACK, 'cache-control': `public, max-age=${seconds}` } });

Deno.serve(async (request) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
  const asked = new URL(request.url).searchParams;
  const id = (asked.get('id') ?? '').toLowerCase();
  const ref = (asked.get('ref') ?? '').toLowerCase();
  if (!UUID.test(id) && !HANDLE.test(ref)) return general(3600);
  try {
    const p = UUID.test(id) ? await player(id) : await inviter(ref, asked.get('for') === 'group' ? INVITES.group : INVITES.app);
    if (!p) return general(60);
    const key = JSON.stringify(p);
    let hit = cache.get(key);
    if (!hit || Date.now() - hit.at > KEEP) {
      cache.delete(key);
      const face = await photo(p.avatarUrl);
      hit = { at: Date.now(), card: await draw({ ...p, photo: face }) };
      // A photo that did not load this time is tried again next time, not remembered as initials.
      if (face || !p.avatarUrl) cache.set(key, hit);
      while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
    }
    return new Response(request.method === 'HEAD' ? null : hit.card, {
      headers: { 'content-type': 'image/jpeg', 'content-length': String(hit.card.length), 'cache-control': 'public, max-age=60', 'x-content-type-options': 'nosniff' },
    });
  } catch (e) {
    console.error('profile-card', (e as Error).message);
    return general(60);
  }
});
