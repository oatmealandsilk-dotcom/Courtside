import { isSupabaseConfigured } from '@/lib/supabase';
import { DEMO_GIFS } from './demoGifs';
import { gifAddress } from './gifLink';

/*
 * The GIFs come from KLIPY (docs.klipy.com): free, and asked straight from the person's own phone or browser, as
 * KLIPY's rules need (no going through our server, no copies kept, their order kept, "Search KLIPY" in the box).
 *
 * What KLIPY is told: the words searched for, and which GIF was sent. Never who is asking: no `customer_id`, no name,
 * nothing about the chat or the post. (Like any picture on the web, loading one shows KLIPY the phone's internet address.)
 *
 * Everyone gets the strictest filter, since players can be as young as 13.
 */

/**
 * CourtSide's KLIPY app key (partner.klipy.com → API Keys). It is made to sit in an app, so it is no secret, like
 * Supabase's publishable key. Empty: there is no GIF button anywhere in the real app.
 */
const KLIPY_KEY: string = '';

/** Whether GIFs can be picked here: always in the demo (its own drawings), and in the real app once there is a key. */
export const gifsOn = !isSupabaseConfigured || !!KLIPY_KEY;

const API = 'https://api.klipy.com/api/v1';
const FILTER = 'high';
const PER_PAGE = 24;
/** Over this, the smaller copy is sent instead: a chat full of GIFs stays quick on a phone's own data. */
const SEND_MAX_BYTES = 900_000;
const WAIT_MS = 12_000;

export interface Gif {
  id: string;
  title: string;
  /** What the picker shows: a small copy. */
  thumb: string;
  /** Its width over its height. */
  ratio: number;
  /** What is kept and sent (gifLink's address). */
  address: string;
  slug?: string;
}
export interface GifPage { gifs: Gif[]; more: boolean }

interface File { url?: string; width?: number; height?: number; size?: number }
type Sizes = Partial<Record<'hd' | 'md' | 'sm' | 'xs', { webp?: File; gif?: File }>>;
interface Item { id?: number | string; slug?: string; title?: string; type?: string; file?: Sizes }

const usable = (f?: File): f is Required<Pick<File, 'url' | 'width' | 'height'>> & File => !!f?.url && !!f.width && !!f.height;

function toGif(item: Item): Gif | null {
  // Anything that is not a GIF (an advert, say) is left out.
  if (item.type && item.type !== 'gif') return null;
  const at = (size: keyof Sizes) => [item.file?.[size]?.webp, item.file?.[size]?.gif].find(usable);
  const small = at('sm') ?? at('xs') ?? at('md');
  const big = at('md');
  if (!small) return null;
  const sent = big && (big.size ?? Infinity) <= SEND_MAX_BYTES ? big : small;
  const address = gifAddress(sent.url, sent.width, sent.height);
  if (!address || !gifAddress(small.url, small.width, small.height)) return null;
  return { id: String(item.id ?? item.slug ?? address), title: item.title?.trim() || 'GIF', thumb: small.url, ratio: small.width / small.height, address, slug: item.slug };
}

function demoPage(words: string): GifPage {
  const want = words.toLowerCase();
  const gifs = DEMO_GIFS.filter((g) => !want || g.title.toLowerCase().includes(want)).map((g) => {
    const uri = `data:image/gif;base64,${g.data}`;
    return { id: g.title, title: g.title, thumb: uri, ratio: g.width / g.height, address: gifAddress(uri, g.width, g.height) ?? uri };
  });
  return { gifs, more: false };
}

/** A page of GIFs for some words, or what is popular now for none. Throws when it could not be read. */
export async function findGifs(words: string, page: number): Promise<GifPage> {
  const q = words.trim().slice(0, 100);
  if (!isSupabaseConfigured) return demoPage(q);
  const ask = new URLSearchParams({ page: String(page), per_page: String(PER_PAGE), content_filter: FILTER, format_filter: 'webp,gif', ...(q ? { q } : {}) });
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  try {
    const res = await fetch(`${API}/${KLIPY_KEY}/gifs/${q ? 'search' : 'trending'}?${ask.toString()}`, { signal: stop.signal });
    if (!res.ok) throw new Error(`KLIPY answered ${res.status}`);
    const got = (await res.json()) as { result?: boolean; data?: { data?: Item[]; has_next?: boolean } };
    if (!got.result || !Array.isArray(got.data?.data)) throw new Error('KLIPY sent no list');
    return { gifs: got.data.data.map(toGif).filter((g): g is Gif => !!g), more: !!got.data.has_next };
  } finally { clearTimeout(timer); }
}

/** Tells KLIPY a GIF was picked (which one, and the words that found it), so its search gets better. Nobody waits for it. */
export function gifPicked(gif: Gif, words: string) {
  if (!isSupabaseConfigured || !gif.slug) return;
  void fetch(`${API}/${KLIPY_KEY}/gifs/share/${encodeURIComponent(gif.slug)}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q: words.trim().slice(0, 100) }),
  }).catch(() => undefined);
}
