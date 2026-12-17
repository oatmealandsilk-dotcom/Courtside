// The asc-campaigns function's own parts that need no server: the App Store
// Connect sign-in token, and reading one of Apple's report files. Kept apart
// so they can be tried on a computer (node) without Supabase.

/** base64url, as a JSON Web Token writes each of its parts. */
export function b64url(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * The .p8 file's text (as pasted into the secret: with or without its
 * BEGIN/END lines, with real line breaks or written-out "\n") as the key's
 * bytes. Null when it is not one.
 */
export function p8Bytes(pem: string): Uint8Array | null {
  const body = pem.replace(/\\n/g, '\n').replace(/-----(BEGIN|END)[^-]*-----/g, '').replace(/[^A-Za-z0-9+/=]/g, '');
  if (body.length < 40) return null;
  try {
    const bin = atob(body);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/**
 * The token App Store Connect asks for (ES256, 19 minutes; Apple allows 20):
 * signed with the team key, never written anywhere.
 */
export async function ascToken(issuerId: string, keyId: string, pem: string, nowSeconds = Math.floor(Date.now() / 1000)): Promise<string> {
  const der = p8Bytes(pem);
  if (!der) throw new Error('not a .p8 key');
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }));
  const body = b64url(JSON.stringify({ iss: issuerId, iat: nowSeconds, exp: nowSeconds + 19 * 60, aud: 'appstoreconnect-v1' }));
  // WebCrypto's ECDSA signature is already r‖s (64 bytes), what ES256 wants.
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${b64url(sig)}`;
}

/** A report file's bytes as text: gunzipped when gzip (Apple's are .gz), as they are when the download already undid it. */
export async function fileText(bytes: Uint8Array): Promise<string> {
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).text();
  }
  return new TextDecoder().decode(bytes);
}

/** One line of a comma-separated file, quotes and all. */
function csvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

/** A column's name or a value, the same however Apple writes it ("First-time download", "First-Time Download"…). */
const plain = (s: string) => s.replace(/^﻿/, '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

/** Apple's Date as YYYY-MM-DD (it writes 2026-12-17; 12/17/2026 is read too). Null when it is neither. */
export function isoDay(v: string): string | null {
  const t = v.trim().replace(/^"|"$/g, '');
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return null;
}

export interface CampaignDay { campaign: string; day: string; firstDownloads: number }
export interface ReadReport {
  /** Every day the file has rows for (any download type): each is replaced whole, so a campaign gone from a day goes. */
  days: string[];
  /** First-time downloads per campaign and day, campaigns in lower case. */
  rows: CampaignDay[];
  /** Column names it needed and did not find (then nothing else is read). */
  missing: string[];
  /** Rows read in all. */
  read: number;
}

/**
 * One "App Downloads Detailed" file (tab separated; commas are read too):
 * adds up Counts of the First-time download rows per Date and Campaign.
 * Rows for another app are left out when the file says which app it is.
 */
export function readDownloads(text: string, appId: string): ReadReport {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (!lines.length) return { days: [], rows: [], missing: [], read: 0 };
  const tab = lines[0].includes('\t');
  const split = (l: string) => (tab ? l.split('\t') : csvLine(l));
  const head = split(lines[0]).map(plain);
  const col = (name: string) => head.indexOf(plain(name));
  const at = { date: col('Date'), type: col('Download Type'), campaign: col('Campaign'), counts: col('Counts'), app: col('App Apple Identifier') };
  const missing = (['Date', 'Download Type', 'Campaign', 'Counts'] as const).filter((n, i) => [at.date, at.type, at.campaign, at.counts][i] < 0);
  if (missing.length) return { days: [], rows: [], missing, read: 0 };
  const days = new Set<string>();
  const sums = new Map<string, number>();
  let read = 0;
  for (const line of lines.slice(1)) {
    const cells = split(line);
    const day = isoDay(cells[at.date] ?? '');
    if (!day) continue;
    if (at.app >= 0) {
      const app = (cells[at.app] ?? '').trim();
      if (app && app !== appId) continue;
    }
    read += 1;
    days.add(day);
    if (plain(cells[at.type] ?? '') !== 'firsttimedownload') continue;
    const campaign = (cells[at.campaign] ?? '').trim().replace(/^"|"$/g, '').toLowerCase();
    if (!campaign) continue;
    const n = Math.round(Number((cells[at.counts] ?? '').trim()));
    if (!Number.isFinite(n) || n <= 0) continue;
    const k = `${campaign}\u0000${day}`;
    sums.set(k, (sums.get(k) ?? 0) + n);
  }
  const rows = [...sums].map(([k, n]) => {
    const [campaign, day] = k.split('\u0000');
    return { campaign, day, firstDownloads: n };
  });
  return { days: [...days].sort(), rows, missing: [], read };
}
