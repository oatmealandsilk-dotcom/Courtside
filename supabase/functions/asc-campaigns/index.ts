// CourtSide ↔ App Store Connect: App Store downloads per link (migration 242).
//
// Owner, Dec 17: "ok so lets just make it so it send straight to app store
// and ill tell them to use their link. and then also make them a area under
// their invites that show like downloaded with your code but didnt credit
// you. ythose could be 50c per" — "worth .5 of a person".
//
// An affiliate's link sends an iPhone straight to the App Store as Apple's
// campaign link (ct=ref-<handle or code>), and Apple counts downloads per
// campaign. Twice a day (pg_cron, migration 242) this reads those counts:
//
//   1. Signs in to the App Store Connect API with the team key in the
//      secrets: a 19-minute ES256 token, made here, never logged.
//   2. Makes sure Apple is producing CourtSide's analytics reports: an
//      ONGOING report request for the app (POST /v1/analyticsReportRequests),
//      made the first time only. That one step needs a key with the Admin
//      role (Apple: "An Admin role is required to request a new Analytics
//      Report type for the first time"); reading the reports afterwards
//      works with Admin, Sales and Reports, or Finance. Apple's first reports
//      come 1–2 days after the request.
//   3. Finds the "App Downloads Detailed" report (category
//      APP_STORE_COMMERCE): the one with the Campaign column (the Standard
//      report has none). Fields used: Date, App Apple Identifier, Download
//      Type ("First-time download" rows only), Campaign, Counts.
//      https://developer.apple.com/documentation/analytics-reports/app-download
//   4. Reads its DAILY and MONTHLY instances not read before, oldest first
//      (a newer instance replaces an older one's numbers for the same days,
//      as Apple says), each segment's gzipped file from its 5-minute link,
//      adds up first-time downloads per day and campaign, and hands them to
//      asc_store_campaign_downloads, which replaces those days in
//      link_campaign_downloads. Every campaign is kept; only ref-… ones pay.
//
// Apple leaves out rows with fewer than 5 people, and its numbers for a day
// are complete two days later; the counting rule (link_download_counts) uses
// the bigger of the days added up and Apple's month total, month by month.
//
// Deploy:   npx supabase functions deploy asc-campaigns --no-verify-jwt
//           (pg_cron calls it with no app token; it checks the scheduler's
//            secret, the Vault "asc_campaigns_secret", made by migration 242).
//           Run migration 242 first.
// Secrets:  ASC_ISSUER_ID (App Store Connect → Users and Access →
//           Integrations → App Store Connect API: the Issuer ID above the
//           keys), ASC_KEY_ID (the key's Key ID), ASC_PRIVATE_KEY (the whole
//           text of the key's .p8 file). Optional: ASC_APP_ID (6816828306).
//           Without them it logs one line and does nothing.

import { createClient } from 'npm:@supabase/supabase-js@2';

import { ascToken, fileText, readDownloads } from './report.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const env = (k: string) => (Deno.env.get(k) ?? '').trim();

const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = env('ASC_APP_ID') || '6816828306';
/** Apple's name for the report with the Campaign column (the Standard one has none). */
const REPORT_NAME = 'App Downloads Detailed';
const REPORT_CATEGORY = 'APP_STORE_COMMERCE';
/** Days, and whole months (Apple drops fewer small rows from a month's file). */
const GRANULARITIES = ['DAILY', 'MONTHLY'] as const;
/** No new instance is started after this; the run's wall-clock limit is 150 s. */
const BUDGET_MS = 100_000;
/** At most this many instances a run (the first run after a long gap catches up over a few). */
const MAX_INSTANCES = 40;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const say = (line: string) => console.log(`[asc-campaigns] ${line}`);
const warn = (line: string) => console.warn(`[asc-campaigns] ${line}`);

type Item = { id: string; type?: string; attributes?: Record<string, unknown> };
type Answer = { ok: true; data: Item[] } | { ok: false; status: number; why: string };

/** Apple's own words for a refusal (its error titles and details; never the token). */
async function why(res: Response): Promise<string> {
  try {
    const body = await res.json() as { errors?: { title?: string; detail?: string }[] };
    const e = body.errors?.[0];
    return [e?.title, e?.detail].filter(Boolean).join(': ').slice(0, 300) || `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

/** A list from the API, every page (at most 30), following only Apple's own next links. */
async function list(token: string, path: string): Promise<Answer> {
  const data: Item[] = [];
  let next: string | null = `${API}${path}`;
  for (let page = 0; next && page < 30; page += 1) {
    const res = await fetch(next, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return { ok: false, status: res.status, why: await why(res) };
    const body = await res.json() as { data?: Item[]; links?: { next?: string } };
    data.push(...(body.data ?? []));
    const n = body.links?.next;
    next = typeof n === 'string' && n.startsWith(`${API}/`) ? n : null;
  }
  return { ok: true, data };
}

/** What to tell the logs when Apple refuses: in words someone can act on. */
function refusal(step: string, a: { status: number; why: string }): string {
  if (a.status === 401) return `${step}: Apple did not accept the key (${a.why}). Check ASC_ISSUER_ID, ASC_KEY_ID and ASC_PRIVATE_KEY, and that the key is not revoked.`;
  if (a.status === 403) return `${step}: the key is not allowed to do this (${a.why}). Asking for the reports the first time needs a key with the Admin role.`;
  if (a.status === 404) return `${step}: Apple has no such app or report (${a.why}). The app's Apple ID should be ${APP_ID}.`;
  return `${step}: Apple answered ${a.status} (${a.why}).`;
}

/** One report instance: its files read, its days handed to the database. */
async function readInstance(token: string, inst: Item, granularity: string): Promise<{ ok: boolean; rows: number }> {
  const processingDate = String(inst.attributes?.processingDate ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(processingDate)) { warn(`instance ${inst.id} has no processing date; skipped`); return { ok: false, rows: 0 }; }
  // The files' links last 5 minutes: asked for right before reading them.
  const segs = await list(token, `/v1/analyticsReportInstances/${encodeURIComponent(inst.id)}/segments`);
  if (!segs.ok) { warn(refusal(`segments of ${processingDate}`, segs)); return { ok: false, rows: 0 }; }
  const days = new Set<string>();
  const sums = new Map<string, number>();
  for (const seg of segs.data) {
    const url = String(seg.attributes?.url ?? '');
    if (!url.startsWith('https://')) continue;
    // Apple's file link carries its own permission: no token sent with it.
    const res = await fetch(url);
    if (!res.ok) { warn(`a ${granularity} file of ${processingDate} did not download (HTTP ${res.status}); it is tried again next run`); return { ok: false, rows: 0 }; }
    const read = readDownloads(await fileText(new Uint8Array(await res.arrayBuffer())), APP_ID);
    if (read.missing.length) {
      warn(`the ${REPORT_NAME} file of ${processingDate} has no ${read.missing.join(', ')} column; nothing saved from it`);
      return { ok: false, rows: 0 };
    }
    read.days.forEach((d) => days.add(d));
    for (const r of read.rows) {
      const k = `${r.campaign}\u0000${r.day}`;
      sums.set(k, (sums.get(k) ?? 0) + r.firstDownloads);
    }
  }
  const rows = [...sums].map(([k, firstDownloads]) => { const [campaign, day] = k.split('\u0000'); return { campaign, day, firstDownloads }; });
  const { data, error } = await admin.rpc('asc_store_campaign_downloads', {
    p_instance: inst.id, p_granularity: granularity, p_processing_date: processingDate, p_days: [...days].sort(), p_rows: rows,
  });
  if (error) { console.error(`[asc-campaigns] saving ${granularity} ${processingDate}: ${error.message}`); return { ok: false, rows: 0 }; }
  return { ok: true, rows: Number(data) || 0 };
}

async function run(): Promise<Record<string, unknown>> {
  const issuer = env('ASC_ISSUER_ID');
  const keyId = env('ASC_KEY_ID');
  const pem = Deno.env.get('ASC_PRIVATE_KEY') ?? '';
  if (!issuer || !keyId || !pem.trim()) {
    say('No App Store Connect key yet (ASC_ISSUER_ID, ASC_KEY_ID and ASC_PRIVATE_KEY are not all set in the function\'s secrets), so nothing was read. Downloads from links stay at zero until they are.');
    return { skipped: 'no-key' };
  }
  let token: string;
  try {
    token = await ascToken(issuer, keyId, pem);
  } catch {
    warn('ASC_PRIVATE_KEY could not be read as a key: it should be the whole text of the .p8 file, BEGIN and END lines included. Nothing was read.');
    return { skipped: 'bad-key' };
  }

  // 1. Apple producing CourtSide's reports: an ONGOING request, made once.
  const requests = await list(token, `/v1/apps/${APP_ID}/analyticsReportRequests`);
  if (!requests.ok) { warn(refusal('Reading the report requests', requests)); return { failed: 'requests' }; }
  const ongoing = requests.data.find((r) => r.attributes?.accessType === 'ONGOING' && r.attributes?.stoppedDueToInactivity !== true);
  if (!ongoing) {
    const res = await fetch(`${API}/v1/analyticsReportRequests`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: { type: 'analyticsReportRequests', attributes: { accessType: 'ONGOING' }, relationships: { app: { data: { type: 'apps', id: APP_ID } } } } }),
    });
    if (!res.ok) { warn(refusal('Asking Apple for the reports', { status: res.status, why: await why(res) })); return { failed: 'request' }; }
    say('Asked Apple for CourtSide\'s ongoing analytics reports. Apple makes the first ones in a day or two; the next runs read them.');
    return { requested: true };
  }

  // 2. The downloads report with the Campaign column.
  const reports = await list(token, `/v1/analyticsReportRequests/${encodeURIComponent(ongoing.id)}/reports`);
  if (!reports.ok) { warn(refusal('Listing the reports', reports)); return { failed: 'reports' }; }
  const name = (r: Item) => String(r.attributes?.name ?? '');
  const report = reports.data.find((r) => name(r) === REPORT_NAME)
    ?? reports.data.find((r) => r.attributes?.category === REPORT_CATEGORY && /download/i.test(name(r)) && /detailed/i.test(name(r)));
  if (!report) {
    say(`Apple has not made the "${REPORT_NAME}" report yet (it comes a day or two after the request). Nothing to read this time.`);
    return { waiting: 'report' };
  }

  // 3. Its instances not read yet, oldest first.
  const { data: doneRows, error: doneError } = await admin.from('asc_report_instances').select('id').limit(5000);
  if (doneError) { console.error(`[asc-campaigns] reading what was done: ${doneError.message} (has migration 242 run?)`); return { failed: 'database' }; }
  const done = new Set(((doneRows ?? []) as { id: string }[]).map((r) => r.id));
  const started = Date.now();
  let read = 0;
  let saved = 0;
  let left = 0;
  for (const g of GRANULARITIES) {
    const insts = await list(token, `/v1/analyticsReports/${encodeURIComponent(report.id)}/instances?filter%5Bgranularity%5D=${g}`);
    if (!insts.ok) { warn(refusal(`Listing the ${g} instances`, insts)); continue; }
    const todo = insts.data
      .filter((i) => !done.has(i.id))
      .sort((a, b) => String(a.attributes?.processingDate ?? '').localeCompare(String(b.attributes?.processingDate ?? '')));
    for (const inst of todo) {
      if (read >= MAX_INSTANCES || Date.now() - started > BUDGET_MS) { left += 1; continue; }
      read += 1;
      const r = await readInstance(token, inst, g);
      if (r.ok) saved += r.rows;
    }
  }
  say(`Read ${read} new report ${read === 1 ? 'file set' : 'file sets'}: ${saved} campaign-day ${saved === 1 ? 'row' : 'rows'} saved${left ? `, ${left} left for the next run` : ''}.`);
  return { read, saved, left };
}

/**
 * The header pg_cron sends, checked against the Vault secret
 * "asc_campaigns_secret" by asc_sync_ok, which only the server may call.
 * False on any doubt, so nothing but the scheduled job gets in.
 */
async function isScheduler(req: Request): Promise<boolean> {
  const s = req.headers.get('x-courtside-sync') ?? '';
  if (s.length < 32 || s.length > 200) return false;
  const { data, error } = await admin.rpc('asc_sync_ok', { s });
  if (error) console.error('[asc-campaigns] scheduler check', error.message);
  return data === true;
}

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

Deno.serve(async (req) => {
  // The server's own twice-a-day run only: refused, and nothing said why, for anyone else.
  if (req.method !== 'POST' || !(await isScheduler(req))) return json({ error: 'not allowed' }, 403);
  // pg_net waits only seconds: answer at once, and carry on after the answer. Never throws.
  const job = run().catch((e) => { console.error('[asc-campaigns] stopped:', e instanceof Error ? e.message : String(e)); return { failed: 'error' }; });
  if (typeof EdgeRuntime !== 'undefined') { EdgeRuntime.waitUntil(job); return json({ started: true }, 202); }
  return json(await job);
});
