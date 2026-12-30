import { isSupabaseConfigured } from '@/lib/supabase';

/*
 * A GIF is only ever an address: the picture stays on KLIPY's own servers (their rules: loaded straight from the
 * address they gave, never copied to ours). It is kept where a photo's address goes on a comment or a reply, and
 * in a chat it is a plain message: "Sent a GIF" and the address, so the phone's alert and an app that has not
 * updated yet show a readable line with a link that works (as a group's invite does: groups/inviteMessage).
 *
 * Its size rides on the end of the address ("#320x240"), which is never sent to KLIPY: the picture's room is
 * known before it arrives, so nothing jumps.
 */

/** Only KLIPY's picture servers, over https: a message can never make a phone load a picture from anywhere else. */
const FROM_KLIPY = String.raw`https://static\d{0,2}\.klipy\.com/[A-Za-z0-9._~%/?=&+-]{1,500}`;
/** The demo's own drawings: only in the demo. */
const FROM_DEMO = String.raw`data:image/gif;base64,[A-Za-z0-9+/=]{1,3500}`;
const ADDRESS = isSupabaseConfigured ? FROM_KLIPY : `(?:${FROM_KLIPY}|${FROM_DEMO})`;
const SIZE = String.raw`(?:#(\d{1,4})x(\d{1,4}))?`;

const GIF_RE = new RegExp(`^(${ADDRESS})${SIZE}$`);
const PLAIN_RE = new RegExp(`^${ADDRESS}$`);
const LEAD = 'Sent a GIF ';

export interface GifLink {
  /** The address to load, exactly as KLIPY gave it. */
  uri: string;
  /** Its width over its height; square when it is not known. */
  ratio: number;
}

/** The address with its size on the end, as it is kept; null for one that is not from KLIPY. */
export const gifAddress = (uri: string, width: number, height: number): string | null =>
  (PLAIN_RE.test(uri) ? `${uri}#${Math.min(9999, Math.max(1, Math.round(width)))}x${Math.min(9999, Math.max(1, Math.round(height)))}` : null);

/** A kept address read back, when it is a GIF's; otherwise null (a photo's, or anything else). */
export function readGif(address: string | undefined): GifLink | null {
  const m = address ? GIF_RE.exec(address) : null;
  if (!m) return null;
  const w = Number(m[2]);
  const h = Number(m[3]);
  // Held to sensible shapes: a made-up size can't draw a sliver, or a picture taller than the chat.
  return { uri: m[1], ratio: w > 0 && h > 0 ? Math.min(2.4, Math.max(0.6, w / h)) : 1 };
}

/** A GIF as a chat message's words. */
export const gifMessage = (address: string) => `${LEAD}${address}`;

/** The GIF a chat message is, when it is exactly one's words; otherwise null. */
export const readGifMessage = (body: string | undefined): GifLink | null =>
  (body?.startsWith(LEAD) ? readGif(body.slice(LEAD.length).trim()) : null);
