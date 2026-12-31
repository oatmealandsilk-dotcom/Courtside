/**
 * share.courtsidebase.com: link previews for CourtSide.
 *
 * When a CourtSide link is pasted into iMessage, WhatsApp, Instagram DMs,
 * Slack or X, those apps fetch the link to draw a preview. The app itself is
 * one static page for every address, so on its own every preview is the same
 * generic card. This small program runs on Cloudflare in front of the share
 * links: for a preview-fetching robot it answers with that post's picture,
 * caption and author, that player's card, or an invite with the face of whoever sent it; for a person it goes straight on to the post in the app.
 *
 * It asks the same question the app's own shared-link page asks
 * (share_preview, migration 68), with the publishable key below (public by
 * design; it is inside the web app too). So only a public adult's things get
 * a card; private accounts, teens and removed posts get the generic one.
 * (Since migration 109 nothing about people can be read signed out except
 * through share_preview.)
 *
 * Free on Cloudflare's free plan (100,000 requests a day).
 * Setup: cloudflare/README.md.
 */
const APP = 'https://app.courtsidebase.com';
const SUPABASE = 'https://auth.courtsidebase.com';
const KEY = 'sb_publishable_8PesptF4vNXClY9w2cit-A_LiSY4Zjj';
const FALLBACK = {
  title: 'CourtSide',
  description: 'The social app for tennis: post your clips, ask the community, find people to hit with, and get coaching.',
  image: `${APP}/waitlist/og.png`,
  large: true,
};
// An invite from someone who can't be shown (a teen, a private account): the welcome's handshake photo, with a few words.
const INVITE = { description: 'Find people to hit with, share your clips and keep your group playing.', image: `${APP}/waitlist/invite.jpg`, large: false, size: [1000, 1000] };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The robots that draw link previews. A person is sent straight to the app.
const ROBOT = /bot\b|bot\/|crawler|spider|facebookexternalhit|facebot|twitterbot|slackbot|discordbot|whatsapp|telegram|linkedin|embedly|pinterest|skypeuripreview|redditbot|applebot|snapchat|vkshare|iframely|mastodon|bluesky|preview|metainspector|google-inspectiontool/i;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    // The sharer's handle rides along, so whoever joins through the link is counted as theirs.
    // Any capitals, spaces or a leading @ are let go ("?ref=@Blick" is blick), as the app reads it.
    const given = (url.searchParams.get('ref') || '').trim().toLowerCase().replace(/^@+/, '');
    const ref = /^[a-z0-9_]{2,24}$/.test(given) ? given : '';
    const agent = request.headers.get('user-agent') || '';
    const person = agent && !ROBOT.test(agent);
    // An invite: to a group (/g/<id>) or to CourtSide (/join). The address goes on exactly as it came, with whatever else it carries (a court).
    const invited = url.pathname.match(/^\/(?:g\/([^/]+)|join)\/?$/);
    if (invited && !person) {
      const group = !!invited[1];
      let card = null;
      try { if (!group || UUID.test(invited[1])) card = await inviteCard(ref, group); } catch { /* the general invite */ }
      return answer(card || { ...INVITE, title: group ? 'You’re invited to a tennis group' : 'You’re invited to CourtSide' }, `${APP}${url.pathname}${url.search}`, url.href);
    }
    const match = url.pathname.match(/^\/(post|user|question)\/([^/]+)\/?$/);
    if (!match) return Response.redirect(`${APP}${url.pathname}${url.search}`, 302);
    const [, kind, id] = match;
    const path = `/${kind}/${encodeURIComponent(id)}${ref ? `?ref=${ref}` : ''}`;
    const target = `${APP}${path}`;
    if (person) return Response.redirect(target, 302);
    let card = FALLBACK;
    try { card = (await describe(kind, id)) || FALLBACK; } catch { /* the generic card */ }
    return answer(card, target, `${url.origin}${path}`);
  },
};

const answer = (card, target, self) => new Response(page(card, target, self), {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});

/**
 * An invite link's card: the face and name of whoever is inviting, when a stranger may see them (share_preview's
 * "referrer"). Null for anyone else (a teen, a private account), who gets the general invite. The group itself is never named.
 */
async function inviteCard(ref, group) {
  const got = ref ? await preview('referrer', ref) : null;
  const who = got && got.author;
  if (!who) return null;
  const name = clip(who.name, 60) || `@${who.handle}`;
  return {
    title: group ? `Join a tennis group with ${name}` : `Hit with ${name}`,
    description: INVITE.description,
    image: `${SUPABASE}/functions/v1/profile-card?ref=${ref}&for=${group ? 'group' : 'app'}&v=${mark([who.name, who.handle, who.avatarUrl])}`,
    large: false,
    size: [900, 900],
  };
}

// What a stranger may see of one post, profile or question: null when locked.
async function preview(kind, id) {
  const response = await fetch(`${SUPABASE}/rest/v1/rpc/share_preview`, {
    method: 'POST',
    headers: { apikey: KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ p_kind: kind, p_id: id }),
  });
  if (!response.ok) return null;
  const data = await response.json();
  return data && typeof data === 'object' && data.open === true ? data : null;
}

// Whole characters only, as src/lib/cutWords.ts has it: a cut inside an emoji showed "�" on the card (sweep Dec 29).
const WHOLE = new Intl.Segmenter('en', { granularity: 'grapheme' });
const clip = (text, n) => {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (s.length <= n) return s;
  let end = 0;
  for (const { index, segment } of WHOLE.segment(s.slice(0, n + 64))) {
    if (index + segment.length > n - 1) break;
    end = index + segment.length;
  }
  return `${s.slice(0, end).replace(/[\s\u200b-\u200d\u2060]+$/, '')}…`;
};

// "NTRP 4.0", or nothing: a rating still waiting for its check comes under another name (migration 250) and is left out.
function level(profile) {
  const { skillSystem: system, rating } = profile || {};
  if (!system || typeof rating !== 'number') return '';
  return `${system} ${system === 'ITF' ? Math.round(rating) : rating.toFixed(1)}`;
}

/** A short mark for some values: the same values, the same mark. */
function mark(values) {
  let hash = 5381;
  for (const c of JSON.stringify(values)) hash = (hash * 33 + c.codePointAt(0)) >>> 0;
  return hash.toString(36);
}

async function describe(kind, id) {
  if (!UUID.test(id)) return null;
  if (kind === 'post') {
    const got = await preview('post', id);
    const post = got && got.post;
    if (!post) return null;
    const author = got.author || {};
    const who = author.name || (author.handle ? `@${author.handle}` : 'A player');
    const what = post.kind === 'clip' ? 'a clip' : post.imageUrl ? 'a photo' : 'a post';
    return {
      title: `${who} on CourtSide`,
      description: clip(post.body, 200) || `See ${what} from ${who} on CourtSide.`,
      image: post.thumbnailUrl || post.imageUrl || FALLBACK.image,
      large: true,
    };
  }
  if (kind === 'user') {
    const got = await preview('profile', id);
    const person = got && got.author;
    if (!person) return null;
    // Our own account shows no level (src/features/players/official.ts).
    const rating = id.toLowerCase() === '44ea8c4f-3b74-459b-994e-ff3d28598324' ? '' : level(got.profile);
    return {
      // No "on CourtSide" here: Apple asks for the site's name to stay out of a title (og:site_name carries it).
      title: `${person.name || 'A player'} (@${person.handle})`,
      // "NTRP 4.0 · Austin, TX · Looking for morning hits": the same things the player's card in a chat shows.
      description: clip([rating, person.location, got.profile && got.profile.bio].filter(Boolean).join(' · '), 200) || 'Tennis on CourtSide',
      // Their card, drawn for them (supabase/functions/profile-card): photo, name, level and town. What is on it is
      // in the address as a short mark, so a new photo or level is a new address and no app shows an old card.
      image: `${SUPABASE}/functions/v1/profile-card?id=${id.toLowerCase()}&v=${mark([person.name, person.handle, person.avatarUrl, person.location, person.isCoach, rating])}`,
      // Square, so X's wide kind of card would cut the words off.
      large: false,
      size: [900, 900],
    };
  }
  const got = await preview('question', id);
  const thread = got && got.question;
  if (!thread) return null;
  return {
    title: clip(thread.title, 110) || 'A question on CourtSide',
    description: clip(thread.body, 200) || 'Answers from the CourtSide community.',
    image: FALLBACK.image,
    large: true,
  };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// `target` is the page in the app; `self` is this address. A robot is told `self` (og:url, canonical): the app's own
// address answers a robot "not found" (it is one static page), so one that followed it would lose the card.
function page(card, target, self) {
  const t = esc(card.title);
  const d = esc(card.description);
  const u = esc(target);
  const s = esc(self);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${t}</title>
<meta name="description" content="${d}">
<meta property="og:site_name" content="CourtSide">
<meta property="og:type" content="website">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:image" content="${esc(card.image)}">
${card.size ? `<meta property="og:image:width" content="${card.size[0]}">
<meta property="og:image:height" content="${card.size[1]}">
` : ''}<meta property="og:url" content="${s}">
<meta name="twitter:card" content="${card.large ? 'summary_large_image' : 'summary'}">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
<meta name="twitter:image" content="${esc(card.image)}">
<link rel="canonical" href="${s}">
<link rel="apple-touch-icon" href="${APP}/apple-touch-icon.png">
<meta http-equiv="refresh" content="0;url=${u}">
</head><body><p><a href="${u}">Open on CourtSide</a></p><script>location.replace(${JSON.stringify(target)})</script></body></html>`;
}
