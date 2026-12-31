/**
 * share.courtsidebase.com answers a link-preview robot (iMessage, WhatsApp,
 * Instagram DMs…) with the post's picture and caption, the player's face
 * and name, or an invite with the face of whoever sent it, and sends a
 * person on to the app (cloudflare/share-worker.js, running since Dec 25). Turned off, those links point at the app directly:
 * either way the link opens the same page.
 */
const PREVIEWS_LIVE = true;
const APP = 'https://app.courtsidebase.com';
export const SHARE = 'https://share.courtsidebase.com';
/** What the share program draws a preview for; any other link goes straight to the app. */
const PREVIEWED = new Set(['post', 'profile', 'question', 'group']);

/** The handle on a link, when there is one to carry (see rememberReferrer). */
const withRef = (url: string, ref?: string | null) => {
  const clean = ref?.trim().toLowerCase();
  if (!clean || !/^[a-z0-9_]{2,24}$/.test(clean)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}ref=${clean}`;
};

/**
 * The link to share outside the app for a post, a profile, a Community
 * thread, a "Looking for a hit" or a group's invite (/g/<id>). It opens for anyone: signed in, the page
 * itself; with no account, a public look at it and a way in (see
 * SharedPage), which lands them back on it once they have joined. `ref` is
 * the sharer's handle: whoever joins through the link is counted as theirs. `code`: a group's short code (migration 311),
 * for its page to show someone who gets the iPhone app: the App Store tells the app nothing about the link.
 */
export function shareLink(kind: 'post' | 'profile' | 'question' | 'hit-request' | 'group', id: string, ref?: string | null, code?: string | null): string {
  const url = withRef(`${PREVIEWS_LIVE && PREVIEWED.has(kind) ? SHARE : APP}/${kind === 'profile' ? 'user' : kind === 'group' ? 'g' : kind}/${encodeURIComponent(id)}`, ref);
  return kind === 'group' && code ? `${url}${url.includes('?') ? '&' : '?'}code=${encodeURIComponent(code)}` : url;
}

/** A group's code as its link carries it, or null for anything that isn't one. */
export const groupCodeIn = (code: unknown): string | null => {
  const c = typeof code === 'string' ? code.trim().toLowerCase() : '';
  return /^[a-hjkmnp-z2-9]{5}$/.test(c) ? c : null;
};

/**
 * A court, shared outside the app: its page when the map knows it (anyone can
 * open it, signed in or not), else a map link anyone can open.
 */
export function courtLink(place: { id?: string; name: string; lat: number; lng: number }, ref?: string | null): string {
  if (!place.id || !/^(node|way|relation)\d{1,15}$/.test(place.id)) return placeLink(place);
  const q = `name=${encodeURIComponent(place.name)}&lat=${place.lat.toFixed(5)}&lng=${place.lng.toFixed(5)}`;
  return withRef(`https://app.courtsidebase.com/court/${place.id}?${q}`, ref);
}

/** A court as a map link anyone can open, in or out of the app. */
export function placeLink(place: { lat: number; lng: number }): string {
  return `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`;
}
