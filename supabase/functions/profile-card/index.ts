// CourtSide: the picture a shared profile shows in iMessage, WhatsApp and the
// rest (a Supabase Edge Function).
//
//   GET /functions/v1/profile-card?id=<player's id>   ->   a 1200 x 630 JPEG
//
// share.courtsidebase.com (cloudflare/share-worker.js) names this address as
// a profile link's preview picture: the player's photo, name, handle, level
// and town. card.ts draws it.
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
import { cardSvg, H, W, type Measure, type Player } from './card.ts';

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
const KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SITE = Deno.env.get('CARD_FILES') ?? 'https://app.courtsidebase.com';
const FALLBACK = 'https://app.courtsidebase.com/waitlist/og.png';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Where a player's picture may be loaded from: our own storage (both its names), and the picture Google sign-in gives. */
const PHOTO_HOSTS = new Set([hostOf(SUPABASE_URL), 'auth.courtsidebase.com', 'lh3.googleusercontent.com'].filter(Boolean));
function hostOf(url: string) { try { return new URL(url).host; } catch { return ''; } }
const PHOTO_MAX = 3_000_000;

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

/** Their picture as a data: address; undefined (initials are drawn) when there is none or it cannot be read. */
async function photo(url: unknown): Promise<string | undefined> {
  try {
    const at = new URL(String(url));
    if (at.protocol !== 'https:' || !PHOTO_HOSTS.has(at.host)) return undefined;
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
    return kind ? `data:${kind};base64,${bytes.toString('base64')}` : undefined;
  } catch { return undefined; }
}

/** What a signed-out stranger may see of this player; null when that is nothing. */
async function player(id: string): Promise<Player | null> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/share_preview`, {
    method: 'POST',
    headers: { apikey: KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ p_kind: 'profile', p_id: id }),
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw new Error(`share_preview: ${r.status}`);
  const got = await r.json();
  if (!got || got.open !== true || !got.author) return null;
  const { author, profile } = got;
  // A UTR still waiting for its check comes under another name (unverifiedRating, migration 250) and is left out.
  return {
    id, name: String(author.name ?? ''), handle: String(author.handle ?? ''), location: author.location, isCoach: !!author.isCoach,
    system: profile?.skillSystem, rating: profile?.rating, photo: await photo(author.avatarUrl),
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
  const resvg = new Resvg(cardSvg(p, measure), { font });
  const image = resvg.render();
  // JPEG, not PNG: a photo comes to about 100 KB instead of 800, and WhatsApp drops large pictures.
  const out = jpeg.encode({ data: Buffer.from(image.pixels), width: W, height: H }, 88).data;
  image.free(); resvg.free();
  return new Uint8Array(out);
}

/* The last cards drawn, so a link in a busy group chat is drawn once. */
const CACHE_MAX = 60;
const KEEP = 10 * 60_000;
const cache = new Map<string, { at: number; card: Uint8Array }>();

const general = (seconds: number) => new Response(null, { status: 302, headers: { location: FALLBACK, 'cache-control': `public, max-age=${seconds}` } });

Deno.serve(async (request) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
  const asked = new URL(request.url).searchParams;
  const id = (asked.get('id') ?? '').toLowerCase();
  // The share program's mark for what is on the card: a new photo or level comes with a new mark, so it is drawn afresh.
  const key = `${id} ${(asked.get('v') ?? '').slice(0, 10)}`;
  if (!UUID.test(id)) return general(3600);
  try {
    let hit = cache.get(key);
    if (!hit || Date.now() - hit.at > KEEP) {
      cache.delete(key);
      const p = await player(id);
      if (!p) return general(300);
      hit = { at: Date.now(), card: await draw(p) };
      cache.set(key, hit);
      while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
    }
    return new Response(request.method === 'HEAD' ? null : hit.card, {
      headers: { 'content-type': 'image/jpeg', 'content-length': String(hit.card.length), 'cache-control': 'public, max-age=600', 'x-content-type-options': 'nosniff' },
    });
  } catch (e) {
    console.error('profile-card', (e as Error).message);
    return general(60);
  }
});
