import type { MerchItem } from '@/data/types';

/** At most this many pieces are shown, whatever the server's list holds. */
const MOST = 40;

/** An https address, or nothing: a list typed by hand can never open anything else (javascript:, a phone's file). */
function https(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  return /^https:\/\/[^\s/]+\.[^\s]+$/i.test(s) && s.length <= 2000 ? s : undefined;
}

function words(v: unknown, most: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.trim().replace(/\s+/g, ' ');
  return s && s.length <= most ? s : undefined;
}

function dollars(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.trim().replace(/^\$/, '')) : NaN;
  return Number.isFinite(n) && n >= 0 && n < 10_000 ? Math.round(n * 100) / 100 : undefined;
}

/**
 * The server's list (the merch_items table's rows, migration 243, in its order) as pieces the page can show. Either a
 * JSON array or {"items": [...]}; each piece is
 *
 *   {"id": "hoodie-cream", "name": "Hoodie", "colour": "Cream", "price": 67,
 *    "image_url": "https://…", "image_urls": ["https://…front", "https://…back"], "buy_url": "https://…", "soon": false}
 *
 * ("imageUrl"/"image", "imageUrls"/"images", "buyUrl"/"buy"/"url" and "color" are read too; image_urls is migration 252's). A piece with no name or colour is left out, and
 * so is one for sale (not `soon`) without a price and an https buy link. Pictures and links that are not https are
 * dropped. Anything else (no list, not JSON, the wrong shape) is no pieces at all, so the page and its ☰ row stay away.
 */
export function parseMerch(raw: unknown): MerchItem[] {
  let value = raw;
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return []; }
  }
  const list = Array.isArray(value) ? value : value && typeof value === 'object' && Array.isArray((value as { items?: unknown }).items) ? (value as { items: unknown[] }).items : null;
  if (!list) return [];
  const seen = new Set<string>();
  const out: MerchItem[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const r = entry as Record<string, unknown>;
    const name = words(r.name, 60);
    const colour = words(r.colour ?? r.color, 30);
    if (!name || !colour) continue;
    const soon = r.soon === true || r.soon === 'true';
    const price = dollars(r.price);
    const buyUrl = https(r.buyUrl ?? r.buy_url ?? r.buy ?? r.url);
    if (!soon && (price === undefined || !buyUrl)) continue;
    const id = words(r.id, 80) ?? `${name}-${colour}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, colour, price, imageUrl: https(r.imageUrl ?? r.image_url ?? r.image), images: pictures(r.imageUrls ?? r.image_urls ?? r.images), buyUrl, soon: soon || undefined, sizes: sizesOf(r.sizes) });
    if (out.length >= MOST) break;
  }
  return out;
}

/** At most this many pictures of one piece. */
const MOST_PICTURES = 12;

/** A list of https pictures, in order, each once; nothing when there is none. */
function pictures(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: string[] = [];
  for (const x of v) {
    const u = https(x);
    if (u && !out.includes(u)) out.push(u);
    if (out.length >= MOST_PICTURES) break;
  }
  return out.length ? out : undefined;
}

/** The sizes, each once, in the list's order; nothing when there is none. */
function sizesOf(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = [...new Set(v.map((x) => words(x, 20)).filter((x): x is string => !!x))].slice(0, 12);
  return out.length ? out : undefined;
}

/** What a piece costs with a code, rounded as the server rounds it (shop_order_start, migration 282), which has the last word. */
export function priceWithCode(price: number, discountPercent: number): number {
  const list = Math.round(price * 100);
  return (list - Math.round((list * discountPercent) / 100)) / 100;
}

/** "$55", "$54.99". */
export function merchPrice(price: number): string {
  return Number.isInteger(price) ? `$${price}` : `$${price.toFixed(2)}`;
}

/** The piece in every colour the list has, in the list's order: the colour choice on its page. */
export function coloursOf(items: MerchItem[], item: MerchItem): MerchItem[] {
  const key = item.name.toLowerCase();
  return items.filter((x) => x.name.toLowerCase() === key);
}
