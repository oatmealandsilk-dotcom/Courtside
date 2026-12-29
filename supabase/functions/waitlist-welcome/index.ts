// CourtSide — the waitlist welcome email, sent the moment someone joins.
//
// The waitlist page calls this right after a successful join with just the
// email address. The function only ever writes to someone who joined the list
// in the last few minutes and has not been welcomed yet, so nobody is sent
// the same note twice. Joining needs no proof that the address is yours, so
// on its own that would let a script put strangers' addresses on the list and
// have CourtSide email them; two server-side limits keep that small (security
// review, Oct 5): a few welcomes an hour from one internet address, and a
// ceiling on welcomes a day for everyone together (WAITLIST_DAILY_CAP).
// Someone held back by the daily ceiling stays on the list unwelcomed, so the
// catch-up below can welcome them later.
//
// Deploy:   supabase functions deploy waitlist-welcome --no-verify-jwt
// Secrets:  RESEND_API_KEY            (required — nothing sends without it)
//           WAITLIST_FROM             (optional, default "Robert at CourtSide <robert@courtsidebase.com>";
//                                      must be on a domain verified in Resend)
//           WAITLIST_REPLY_TO         (optional — the inbox replies should reach)
//           WAITLIST_BACKFILL_TOKEN   (optional — set only while catching up on people
//                                      who joined before the email existed; unset it after)
//           BETA_LIVE                 ("on" the day Apple approves the beta: new sign-ups
//                                      get the beta email instead of the welcome, and an
//                                      admin can send it to everyone already waiting)
//           BETA_LINK                 (optional, default CourtSide's App Store page; was TestFlight until Dec 16)
//           WAITLIST_DAILY_CAP        (optional, default 150: welcomes a day, everyone together;
//                                      Resend's free plan sends 100 a day in all)
//
// Beta invites: an admin's app POSTs {"invite": true, "dry": true} for the
// counts, or {"invite": true} to send the beta email to everyone who has not
// had it, in the list's own order (most friends brought, then earliest).
//
// Catch-up: POST {"backfill": true, "token": "<WAITLIST_BACKFILL_TOKEN>", "dry": true}
// counts who is still waiting for a welcome; without "dry" it welcomes up to
// "limit" of them (oldest first, at most 80 a call to stay inside the daily
// sending allowance) and says how many are left.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { callerKey, takeRate } from '../_shared/rateLimit.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const RESEND = Deno.env.get('RESEND_API_KEY') ?? '';
const FROM = Deno.env.get('WAITLIST_FROM') ?? 'Robert at CourtSide <robert@courtsidebase.com>';
const REPLY_TO = Deno.env.get('WAITLIST_REPLY_TO') ?? '';
const HERO = 'https://app.courtsidebase.com/waitlist/email-hero.png';
const HEADER = 'https://app.courtsidebase.com/email/header.png';
/** The same header, see-through, for the beta email's wash. */
const HEADER_CLEAR = 'https://app.courtsidebase.com/email/header-clear.png';
/** The site's wash behind the beta email (Oct 4, owner): green top left, peach top right, fading to cream. */
const WASH = 'https://app.courtsidebase.com/email/wash.jpg';
const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const SHARE_BASE = 'https://courtsidebase.com/';
const BETA_LINK = Deno.env.get('BETA_LINK') ?? 'https://apps.apple.com/us/app/courtside-tennis-community/id6816828306';
const BETA_LIVE = Deno.env.get('BETA_LIVE') === 'on';
/** The last line of every letter: how to get off the list (the privacy page says the same). */
const LEAVE = "Don't want these? Reply with unsubscribe, or write to support@courtsidebase.com, and we'll take you off the list.";
/** Welcome emails a day, everyone together. */
const DAILY_CAP = Math.max(1, Number(Deno.env.get('WAITLIST_DAILY_CAP')) || 150);
/** Welcome emails an hour asked for from one internet address. */
const PER_ADDRESS_HOURLY = 5;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function letter(first: string | null, place: number, link: string) {
  const hey = first ? `Hey ${first}` : 'Hey';
  const text = `${hey},

You're #${place} on the list. Since you joined, I'll just assume you're interested haha.

Beta testing is well on its way and will launch very soon. You'll get the link based on your spot on the waitlist.

Day 1 vs. today: ${HERO}

If you want in sooner, share your link. Everyone who joins with it pushes you up the list:
${link}

Also, who's your GOAT? Reply and tell me, I'm curious.

Robert

${LEAVE}`;
  // A personal note in the app's own look: the cream page, the warm glow and
  // the name across the top, the words straight on the page, one picture, one link.
  const p = (inner: string) => `<p style="margin:0 0 18px;font-size:16px;line-height:1.6;color:#3A3A33">${inner}</p>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background:#F8F7F2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F8F7F2"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td><img src="${HEADER}" width="560" alt="CourtSide" style="display:block;width:100%;max-width:560px;height:auto;border:0"></td></tr>
<tr><td style="padding:8px 28px 8px;font-family:${FONT}">
${p(`${esc(hey)},`)}
${p(`You&rsquo;re <b style="color:#24251F">#${place}</b> on the list. Since you joined, I&rsquo;ll just assume you&rsquo;re interested haha.`)}
${p('Beta testing is well on its way and will launch very soon. You&rsquo;ll get the link based on your spot on the waitlist.')}
<p style="margin:4px 0 22px"><img src="${HERO}" width="504" alt="CourtSide on day 1 and today" style="display:block;width:100%;max-width:504px;height:auto;border:0"></p>
${p('If you want in sooner, share your link. Everyone who joins with it pushes you up the list:')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:2px 0 10px"><tr><td style="border-radius:999px;background:#3F7049">
<a href="${link}" style="display:inline-block;padding:14px 26px;font-family:${FONT};font-size:15px;font-weight:600;color:#FAF8F0;text-decoration:none;border-radius:999px">Share your link</a>
</td></tr></table>
<p style="margin:0 0 26px;font-size:13px;color:#6C665A"><a href="${link}" style="color:#3F7049">${link.replace('https://', '')}</a></p>
${p('Also, who&rsquo;s your GOAT? Reply and tell me, I&rsquo;m curious.')}
<p style="margin:26px 0 0;font-size:16px;line-height:1.5;color:#24251F">Robert</p>
</td></tr>
<tr><td style="padding:36px 28px 40px;font-family:${FONT};font-size:12px;line-height:1.6;color:#8A8577">You&rsquo;re getting this because you joined the CourtSide waitlist at courtsidebase.com. ${LEAVE}</td></tr>
</table></td></tr></table>
</body></html>`;
  return { text, html };
}

/**
 * CourtSide is on the App Store: where to get it, in Robert's words (owner, Dec 17, approving this text: "Switch enail";
 * it was the TestFlight beta letter until the App Store release on Dec 16).
 */
function betaLetter(first: string | null) {
  const hey = first ? `Hey ${first}` : 'Hey';
  const text = `${hey},

CourtSide is out on the App Store!

Get it on your iPhone: ${BETA_LINK}
Not on iPhone? Use it in your browser at app.courtsidebase.com.

It's brand new, so if something looks off, reply with a screenshot and I'll fix it.

Also, share it with anyone you play with. It's way more fun when your friends are on it.

Robert

${LEAVE}`;
  const p = (inner: string) => `<p style="margin:0 0 18px;font-size:16px;line-height:1.6;color:#3A3A33">${inner}</p>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background:#F8F7F2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" background="${WASH}" style="background-color:#F8F7F2;background-image:url('${WASH}');background-repeat:no-repeat;background-position:top center;background-size:100% auto"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td><img src="${HEADER_CLEAR}" width="560" alt="CourtSide" style="display:block;width:100%;max-width:560px;height:auto;border:0"></td></tr>
<tr><td style="padding:8px 28px 8px;font-family:${FONT}">
${p(`${esc(hey)},`)}
${p('CourtSide is out on the App Store!')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:2px 0 10px"><tr><td style="border-radius:999px;background:#3F7049">
<a href="${BETA_LINK}" style="display:inline-block;padding:14px 26px;font-family:${FONT};font-size:15px;font-weight:600;color:#FAF8F0;text-decoration:none;border-radius:999px">Get it on your iPhone</a>
</td></tr></table>
<p style="margin:0 0 26px;font-size:13px;color:#6C665A"><a href="${BETA_LINK}" style="color:#3F7049">${BETA_LINK.replace('https://', '')}</a></p>
${p('Not on iPhone? Use it in your browser at <a href="https://app.courtsidebase.com" style="color:#3F7049">app.courtsidebase.com</a>.')}
${p('It&rsquo;s brand new, so if something looks off, reply with a screenshot and I&rsquo;ll fix it.')}
${p('Also, share it with anyone you play with. It&rsquo;s way more fun when your friends are on it.')}
<p style="margin:26px 0 0;font-size:16px;line-height:1.5;color:#24251F">Robert</p>
</td></tr>
<tr><td style="padding:36px 28px 40px;font-family:${FONT};font-size:12px;line-height:1.6;color:#8A8577">You&rsquo;re getting this because you joined the CourtSide waitlist at courtsidebase.com. ${LEAVE}</td></tr>
</table></td></tr></table>
</body></html>`;
  return { text, html };
}

/**
 * One email through Resend; whether it went, and the answer's status. A call that breaks off is a failure like any
 * other (599), so the claim is given back. `key` is this person and this letter: tried again within a day, Resend never
 * sends a second copy, and its 409 means the first one went.
 */
async function send(key: string, to: string, subject: string, text: string, html: string): Promise<{ ok: boolean; status: number }> {
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${RESEND}`, 'content-type': 'application/json', 'idempotency-key': key },
      body: JSON.stringify({ from: FROM, to: [to], subject, text, html, ...(REPLY_TO ? { reply_to: REPLY_TO } : {}) }),
    });
    await res.body?.cancel();
    return { ok: res.ok || res.status === 409, status: res.status };
  } catch (e) {
    console.error('[waitlist-welcome] send', String(e));
    return { ok: false, status: 599 };
  }
}

/** The beta email to one claimed row; gives the claim back if the send fails. */
async function invite(row: { id: string; email: string; name: string | null }) {
  const first = row.name ? (String(row.name).trim().split(/\s+/)[0].replace(/[^\p{L}'-]/gu, '').slice(0, 30) || null) : null;
  const { text, html } = betaLetter(first);
  const res = await send(`waitlist-app-${row.id}`, row.email, "CourtSide is on the App Store 🎾", text, html);
  if (!res.ok) {
    await admin.from('waitlist').update({ beta_invited_at: null }).eq('id', row.id);
    return `resend ${res.status}`;
  }
  return null;
}

/** Welcomes one claimed row; gives the claim back if the send fails. */
async function welcome(row: { id: string; email: string; name: string | null }) {
  // After launch a new sign-up gets the beta straight away, marked so it is never sent twice.
  if (BETA_LIVE) {
    const { data: claimed } = await admin.from('waitlist').update({ beta_invited_at: new Date().toISOString() })
      .eq('id', row.id).is('beta_invited_at', null).select('id').maybeSingle();
    if (!claimed) return null;
    const problem = await invite(row);
    if (problem) await admin.from('waitlist').update({ welcomed_at: null }).eq('id', row.id);
    return problem;
  }
  // Their place and code, the same way the page shows them.
  const { data: spot } = await admin.rpc('join_waitlist', { p_email: row.email });
  const s = Array.isArray(spot) ? spot[0] : spot;
  const place = Number(s?.place ?? 0) || 1;
  const link = `${SHARE_BASE}?r=${s?.code ?? String(row.id).replace(/-/g, '').slice(0, 8)}`;
  // A first name is letters only: nobody can put a link or markup into the greeting.
  const first = row.name ? (String(row.name).trim().split(/\s+/)[0].replace(/[^\p{L}'-]/gu, '').slice(0, 30) || null) : null;
  const { text, html } = letter(first, place, link);

  const res = await send(`waitlist-welcome-${row.id}`, row.email, `you're #${place} on CourtSide`, text, html);
  if (!res.ok) {
    // Give the send back, so a fixed key or domain can try again for this person.
    await admin.from('waitlist').update({ welcomed_at: null }).eq('id', row.id);
    return `resend ${res.status}`;
  }
  return null;
}

/** Everyone who joined before the email existed, a batch at a time. */
async function backfill(body: { token?: string; dry?: boolean; limit?: number }) {
  const token = Deno.env.get('WAITLIST_BACKFILL_TOKEN') ?? '';
  if (!token || body.token !== token) return json({ error: 'not allowed' }, 403);
  const waiting = async () => (await admin.from('waitlist').select('id', { count: 'exact', head: true }).is('welcomed_at', null)).count ?? 0;
  if (body.dry) return json({ waiting: await waiting() });

  const limit = Math.max(1, Math.min(80, Number(body.limit) || 20));
  const { data: rows } = await admin.from('waitlist').select('id').is('welcomed_at', null).order('created_at').limit(limit);
  let sent = 0;
  const failed: string[] = [];
  for (const { id } of rows ?? []) {
    // The same claim as a live sign-up, so nobody is ever sent two.
    const { data: row } = await admin.from('waitlist').update({ welcomed_at: new Date().toISOString() })
      .eq('id', id).is('welcomed_at', null).select('id, email, name').maybeSingle();
    if (!row) continue;
    const problem = await welcome(row);
    if (problem) { failed.push(problem); if (problem === 'resend 429') break; } else sent++;
    await new Promise((r) => setTimeout(r, 600)); // Resend takes two a second
  }
  return json({ sent, failed, waiting: await waiting() });
}

/** Rows read at a time. */
const PAGE = 1000;

/** Whether the request comes from someone signed in as a CourtSide admin. */
async function callerIsAdmin(req: Request) {
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!bearer) return false;
  const { data } = await admin.auth.getUser(bearer);
  if (!data.user) return false;
  const { data: profile } = await admin.from('profiles').select('is_admin').eq('id', data.user.id).maybeSingle();
  return !!profile?.is_admin;
}

/** The beta email to everyone on the list who has not had it, top of the list first. */
async function betaInvites(req: Request, body: { dry?: boolean; limit?: number }) {
  if (!(await callerIsAdmin(req))) return json({ error: 'not allowed' }, 403);
  // A page at a time: one read stops at 1,000 rows.
  const rows: { id: string; email: string; name: string | null; referred_by: string | null; created_at: string; beta_invited_at: string | null }[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin.from('waitlist').select('id, email, name, referred_by, created_at, beta_invited_at').order('id').range(from, from + PAGE - 1);
    if (error) return json({ error: 'run migration 50 (beta invites) first' }, 500);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) break;
  }
  // The list's own order: most friends brought first, then earliest to join (see join_waitlist).
  const code = (id: string) => id.replace(/-/g, '').slice(0, 8);
  const brought = new Map<string, number>();
  for (const r of rows) if (r.referred_by) brought.set(r.referred_by, (brought.get(r.referred_by) ?? 0) + 1);
  const ordered = [...rows].sort((a, b) => ((brought.get(code(b.id)) ?? 0) - (brought.get(code(a.id)) ?? 0)) || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  const waiting = ordered.filter((r) => !r.beta_invited_at);
  let sent = 0;
  const failed: string[] = [];
  const counts = () => ({ live: BETA_LIVE, total: rows.length, invited: rows.length - waiting.length + sent, waiting: waiting.length - sent, sent, failed });
  if (body.dry || !BETA_LIVE) return json(counts());

  const limit = Math.max(1, Math.min(80, Number(body.limit) || 80));
  for (const { id } of waiting.slice(0, limit)) {
    // Claim first, so two taps at once can never send anyone two.
    const { data: row } = await admin.from('waitlist').update({ beta_invited_at: new Date().toISOString() })
      .eq('id', id).is('beta_invited_at', null).select('id, email, name').maybeSingle();
    if (!row) continue;
    const problem = await invite(row);
    if (problem) { failed.push(problem); if (problem === 'resend 429') break; } else sent++;
    await new Promise((r) => setTimeout(r, 600)); // Resend takes two a second
  }
  return json(counts());
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'post only' }, 405);
  const body = await req.json().catch(() => ({})) as { email?: string; backfill?: boolean; invite?: boolean; token?: string; dry?: boolean; limit?: number };
  if (!RESEND) return json({ sent: false, reason: 'not set up' });
  if (body.backfill) return backfill(body);
  if (body.invite) return betaInvites(req, body);
  const email = String(body.email ?? '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) return json({ sent: false });

  // A few an hour from one internet address: a person joining sends one.
  if (!(await takeRate(admin, 'welcome-ip', await callerKey(req), PER_ADDRESS_HOURLY, 3600))) return json({ sent: false });
  // And a ceiling for the day. Whoever is held back here stays unwelcomed,
  // for the catch-up to welcome later.
  const day = new Date(Date.now() - 86_400_000).toISOString();
  const { count: today } = await admin.from('waitlist').select('id', { count: 'exact', head: true }).gt('welcomed_at', day);
  if ((today ?? 0) >= DAILY_CAP) return json({ sent: false, reason: 'later' });

  // Claim the send first, so two calls in the same second cannot both send.
  // Only someone who joined in the last few minutes is welcomed: this is
  // the page's own follow-up to a sign-up, never a way to mail an old or
  // made-up row on demand.
  const recent = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: row } = await admin.from('waitlist').update({ welcomed_at: new Date().toISOString() })
    .eq('email', email).is('welcomed_at', null).gt('created_at', recent).select('id, email, name').maybeSingle();
  if (!row) return json({ sent: false });

  const problem = await welcome(row);
  return problem ? json({ sent: false, reason: problem }, 502) : json({ sent: true });
});
