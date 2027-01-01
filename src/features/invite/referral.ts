import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { rememberCampaign } from '@/features/guest/campaignLabel';
import { isMapCourtId } from '@/features/places/courtName';
import { SHARE } from '@/lib/shareLink';

/** A court an invite can carry, so the friend who joins lands on its page. */
export interface InviteCourt { id: string; name: string; lat: number; lng: number }

/**
 * Everyone's invite link: the web app's join page, carrying their handle
 * (through share.courtsidebase.com, which gives a chat app a card with their
 * face on it and sends a person straight on to the page),
 * and a court when one is given ("my court"): whoever joins through it
 * lands on that court's page.
 */
export const inviteLink = (handle: string, court?: InviteCourt | null) => {
  const base = `${SHARE}/join?ref=${encodeURIComponent(handle)}`;
  if (!court || !isMapCourtId(court.id)) return base;
  return `${base}&court=${encodeURIComponent(court.id)}&name=${encodeURIComponent(court.name)}&lat=${court.lat.toFixed(5)}&lng=${court.lng.toFixed(5)}`;
};

/** The same link for paper (a poster's QR code): no preview to draw there, so straight to the page. */
export const printedInviteLink = (handle: string, court?: InviteCourt | null) => inviteLink(handle, court).replace(SHARE, 'https://app.courtsidebase.com');

/**
 * An affiliate's short link (migration 157): the website with their short
 * code on it (courtsidebase.com/?ref=blick). The page hands the code on to
 * the app untouched, and the server credits it exactly as their @handle.
 */
export const shortInviteLink = (code: string) => `https://courtsidebase.com/?ref=${encodeURIComponent(code)}`;

const KEY = 'courtside-ref';
const COURT_KEY = 'courtside-ref-court';

const put = async (key: string, value: string) => {
  if (Platform.OS === 'web') { try { localStorage.setItem(key, value); } catch { /* private mode */ } return; }
  await AsyncStorage.setItem(key, value).catch(() => undefined);
};
const take = async (key: string): Promise<string | null> => {
  if (Platform.OS === 'web') {
    try { const v = localStorage.getItem(key); if (v) localStorage.removeItem(key); return v; } catch { return null; }
  }
  const v = await AsyncStorage.getItem(key).catch(() => null);
  if (v) await AsyncStorage.removeItem(key).catch(() => undefined);
  return v;
};

/**
 * The handle in whatever someone typed or pasted as "who invited me": a
 * plain handle, "@Handle", "mr dinosaur62", their invite link
 * (…/join?ref=handle, courtsidebase.com/?ref=handle) or a profile link.
 * A friend's waitlist link (courtsidebase.com/?r=1a2b3c4d) comes back as
 * "r=1a2b3c4d": not a handle, but the server finds the friend from it.
 * The server reads it the same way (invite_handle_from, migration 116), and
 * turns an affiliate's short code ("blick") into their handle there
 * (migration 157), so a code is passed on as it was typed.
 */
export function handleFromText(text: string): string {
  let t = text.trim().toLowerCase();
  // A group's link: its code says who sent it as well as the group (migration 311).
  const group = /\/g\/.*[?&]gc=([a-hjkmnp-z2-9]{5})(?:[^a-z0-9]|$)/.exec(t);
  if (group) return group[1];
  const ref = /ref=(?:@|%40)*([a-z0-9_]+)/.exec(t);
  const code = /(?:^|[?&])r=([0-9a-f]{8})(?:[^0-9a-f]|$)/.exec(t);
  if (ref) t = ref[1];
  else if (code) return `r=${code[1]}`;
  else if (/^(https?:\/\/|www\.)/.test(t) || /^[a-z0-9-]+(\.[a-z0-9-]+)+\//.test(t)) {
    t = t.replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^.*\//, '');
  }
  return t.replace(/\s/g, '').replace(/^@+/, '');
}

/**
 * Codes for one batch of personal invites (Dec 27, owner: "Just do a generic referral code. One we can track that it's
 * coming from muse"): courtsidebase.com/?ref=muse. Whoever comes with one was invited, and credits the account the code
 * belongs to (affiliate_codes, migration 157); their visit and sign-up are also counted under the code itself in Admin →
 * Links, apart from that account's own invites. A new one goes here and in affiliate_codes, never in CAMPAIGNS.
 * robertzchen: the owner's username, and before that the label on the owner's Instagram link, so it stays counted too.
 */
const TRACKED_CODES: readonly string[] = ['muse', 'robertzchen'];
export const isTrackedCode = (code: string) => TRACKED_CODES.includes(code);
/** A tracked code that is only a code: robertzchen is a person's username as well. */
export const isBatchCode = (code: string) => isTrackedCode(code) && code !== 'robertzchen';

const TRACKED_KEY = 'courtside-ref-tracked';
/** A tracked code's link was opened here: invited, whatever became of the credit. */
export async function cameByTrackedCode(): Promise<boolean> {
  if (Platform.OS === 'web') { try { return !!localStorage.getItem(TRACKED_KEY); } catch { return false; } }
  return !!(await AsyncStorage.getItem(TRACKED_KEY).catch(() => null));
}

/** Whether handleFromText read a friend's waitlist link (r=<code>) rather than a handle. */
export const isWaitlistCode = (read: string) => /^r=[0-9a-f]{8}$/.test(read);

/*
 * The handle an invite link carried (and its court, if any), kept until the
 * person has an account to claim it with — the join page runs before
 * sign-up, the claim after.
 */
export async function rememberReferrer(handle: string, court?: InviteCourt | null) {
  // "?ref=@Om" typed by hand used to be dropped without a word. A friend's
  // waitlist code (?ref=r=1a2b3c4d, carried over by the website) is kept as
  // it is: the claim reads it the way "Invited by?" does.
  const clean = handleFromText(handle);
  if (!/^[a-z0-9_]{2,24}$/.test(clean) && !isWaitlistCode(clean)) return;
  // Someone else's invite with no court: the last one's court goes with it, or the new player lands on the wrong page.
  if (!court && (await peekReferrer()) !== clean) await take(COURT_KEY);
  await put(KEY, clean);
  if (isTrackedCode(clean)) { rememberCampaign(clean); await put(TRACKED_KEY, clean); }
  if (court && isMapCourtId(court.id) && Number.isFinite(court.lat) && Number.isFinite(court.lng)) {
    await put(COURT_KEY, JSON.stringify({ id: court.id, name: court.name.slice(0, 120), lat: court.lat, lng: court.lng }));
  }
}

/**
 * The invite link's handle, without using it up: it stays until the claim
 * has really been answered (forgetReferrer), so a dropped connection is
 * tried again next time instead of losing the credit.
 */
export async function peekReferrer(): Promise<string | null> {
  if (Platform.OS === 'web') { try { return localStorage.getItem(KEY); } catch { return null; } }
  return AsyncStorage.getItem(KEY).catch(() => null);
}

/**
 * The handle an invite link left in this browser, read at once and never used up (web only): a player's or an
 * affiliate's handle, never a friend's waitlist code. For the App Store link's campaign (appStoreUrl, campaign.ts).
 */
export function referrerHandleOnWeb(): string | null {
  if (Platform.OS !== 'web') return null;
  try {
    const v = localStorage.getItem(KEY);
    return v && /^[a-z0-9_]{2,24}$/.test(v) ? v : null;
  } catch { return null; }
}

/** The account whose link the server has answered about, on this phone or browser. */
const USED_KEY = 'courtside-ref-used';

/** The server has answered (someone was credited, or nobody could be): the link is used up, and `me` came here by one (cameByLink). */
export async function forgetReferrer(me: string): Promise<void> {
  await put(USED_KEY, me);
  await take(KEY);
}

/** `me` logged in here from someone's link, whatever became of the credit. */
export async function cameByLink(me: string): Promise<boolean> {
  if (Platform.OS === 'web') { try { return localStorage.getItem(USED_KEY) === me; } catch { return false; } }
  return (await AsyncStorage.getItem(USED_KEY).catch(() => null)) === me;
}

/*
 * A friend's name typed in setup ("Invited by someone?"), kept until the server has answered about it. It is the answer of
 * the account that typed it, not of whoever joins here next, as a link's is: kept apart from that, with whose it is.
 */
const TYPED_KEY = 'courtside-ref-typed';

/** Typed by `me`. One at a time: with nothing that could be a name in it, none is kept. */
export async function rememberTyped(me: string, typed: string): Promise<void> {
  const clean = handleFromText(typed);
  if (/^[a-z0-9_]{2,24}$/.test(clean) || isWaitlistCode(clean)) await put(TYPED_KEY, JSON.stringify({ me, handle: clean }));
  else await take(TYPED_KEY);
}

/** The name `me` typed that is still to be answered; null with none, or with another account's. */
export async function peekTyped(me: string): Promise<string | null> {
  try {
    const raw = Platform.OS === 'web' ? localStorage.getItem(TYPED_KEY) : await AsyncStorage.getItem(TYPED_KEY);
    const kept = JSON.parse(raw ?? 'null') as { me: string; handle: string } | null;
    return kept?.me === me && typeof kept.handle === 'string' ? kept.handle : null;
  } catch { return null; }
}

/** Answered: `me`'s is done with. With nobody named (a log out), whatever is kept goes. */
export async function forgetTyped(me?: string): Promise<void> {
  if (!me || (await peekTyped(me))) await take(TYPED_KEY);
}

/** The court an invite carried, once, for the first page after joining. */
export async function takeInviteCourt(): Promise<InviteCourt | null> {
  const raw = await take(COURT_KEY);
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as InviteCourt;
    return isMapCourtId(c.id) && typeof c.name === 'string' && Number.isFinite(c.lat) && Number.isFinite(c.lng) ? c : null;
  } catch { return null; }
}

/*
 * The shared thing someone opened before they had an account: the page it
 * lives on, and for an open hit whether they already tapped "I'm in". Kept
 * through sign-up and the setup questions, then the app opens on it (and
 * joins the hit) the first time it reaches its start page (see AppShell).
 * Kept a week at most: a link opened long ago does not hijack a later visit.
 */
export interface ShareTarget {
  href: string;
  joinHit?: string;
  /**
   * What sign-up says it is for, from the peek (Oct 17): "Make a free
   * account to join Sam's hit at 6pm". Words only, shown on the sign-up form.
   */
  label?: string;
  /** The host's first name, for the landing's words when the join can't go through. */
  host?: string;
  /** A link opened while already logged in, kept past a page that had to be answered first (AppShell): opened again, never joined by itself. */
  opened?: boolean;
  at: number;
  /**
   * Read off a page's address (readShareTargetFromAddress), not tapped in this browser. Anyone can make such an
   * address, so its join is only for the account the "I'm in" was tapped for: one made after `at` (useShareLanding).
   */
  fromAddress?: boolean;
}

const TARGET_KEY = 'courtside-share-target';
const WEEK = 7 * 86_400_000;
/** How far ahead of this device's clock a time may be (another phone's clock running fast); beyond it, it is made up. */
export const CLOCK_SKEW = 5 * 60_000;
let pendingTarget: ShareTarget | null | undefined;

const fresh = (raw: string | null): ShareTarget | null => {
  if (!raw) return null;
  try {
    const t = JSON.parse(raw) as ShareTarget;
    // Only a page inside the app, never somewhere else.
    if (typeof t.href !== 'string' || !/^\/[a-z]/.test(t.href) || t.href.startsWith('//')) return null;
    // Over a week old, or later than now (a made-up time would otherwise never go stale).
    if (typeof t.at !== 'number' || Date.now() - t.at > WEEK || t.at - Date.now() > CLOCK_SKEW) return null;
    return {
      href: t.href, joinHit: typeof t.joinHit === 'string' ? t.joinHit : undefined,
      label: typeof t.label === 'string' ? t.label.slice(0, 120) : undefined,
      host: typeof t.host === 'string' ? t.host.slice(0, 30) : undefined,
      opened: t.opened === true ? true : undefined,
      at: t.at,
      fromAddress: t.fromAddress === true ? true : undefined,
    };
  } catch { return null; }
};

// The phone's storage only answers later, so it is read once as the app starts.
if (Platform.OS !== 'web') {
  AsyncStorage.getItem(TARGET_KEY).then((raw) => { if (pendingTarget === undefined) pendingTarget = fresh(raw); }).catch(() => { pendingTarget = null; });
}

export async function rememberShareTarget(href: string, joinHit?: string, words?: { label?: string; host?: string; opened?: boolean }) {
  const target: ShareTarget = { href, joinHit, label: words?.label, host: words?.host, opened: words?.opened, at: Date.now() };
  pendingTarget = target;
  await put(TARGET_KEY, JSON.stringify(target));
}

/**
 * Drops the waiting shared thing, unused. The peek calls it when the visitor
 * says "Not now" to joining a hit, or signs up some other way (the sticky bar,
 * "Sign in", "Post the first hit"): only an "I'm in" that leads straight to
 * sign-up carries a join, so a hit they called off is never joined for them
 * later (review, Oct 17).
 */
export async function forgetShareTarget(): Promise<void> {
  pendingTarget = null;
  await take(TARGET_KEY);
}

/** Whether a shared thing is waiting, without using it up. */
export function peekShareTarget(): ShareTarget | null {
  if (pendingTarget === undefined && Platform.OS === 'web') {
    try { pendingTarget = fresh(localStorage.getItem(TARGET_KEY)); } catch { pendingTarget = null; }
  }
  return pendingTarget ?? null;
}

/**
 * Whether a kept link that joins something is waiting: the hit an "I'm in" was tapped on, or this very page kept on the way to
 * signing up ("Take my spot" on a group's link puts them in it once they are in). It is kept for every tab of a browser, so
 * it is read from there: this tab may have looked before another one kept it.
 */
export function joiningLinkWaits(pathname: string): boolean {
  let kept: ShareTarget | null = null;
  if (Platform.OS === 'web') { try { kept = fresh(localStorage.getItem(TARGET_KEY)); } catch { /* Nothing kept there: what this tab knows. */ } }
  const target = kept ?? peekShareTarget();
  const page = (href: string) => href.split(/[?#]/)[0].replace(/\/+$/, '');
  return !!target && (!!target.joinHit || (!target.opened && page(target.href) === page(pathname)));
}

/** The shared thing to open now, once. */
export async function takeShareTarget(): Promise<ShareTarget | null> {
  const had = peekShareTarget();
  pendingTarget = null;
  const stored = fresh(await take(TARGET_KEY));
  return stored ?? had;
}

/*
 * The waiting shared thing, carried in the address as well (sweep Dec 15, round 2). It is kept in this browser's own
 * storage, but on an iPhone the sign-up email's link opens in Safari or Mail, not in the Instagram or Facebook browser
 * where "I'm in" was tapped, and "open this page in Safari" (to use Google) moves to another browser too: neither had
 * any note of the hit, so it was never opened or joined. The confirmation link and the sign-in page's own address carry
 * it (its page, the hit to join, and when it was tapped), and the website reads it back as it loads (AppShell), with
 * the same checks as the storage: a page inside the app only, under a week old. Nothing about the person.
 */
const OPEN_PARAM = 'open';
const JOIN_PARAM = 'join';
const AT_PARAM = 'since';
const HIT_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The waiting shared thing as address parameters, or none. */
export function shareTargetParams(): [string, string][] {
  const t = peekShareTarget();
  if (!t) return [];
  return [[OPEN_PARAM, t.href], ...(t.joinHit && HIT_ID.test(t.joinHit) ? [[JOIN_PARAM, t.joinHit] as [string, string]] : []), [AT_PARAM, String(t.at)]];
}

/**
 * Website: the address the page loaded on, read once (AppShell): a shared thing it carries is remembered here, as if it
 * had been tapped in this browser, and the three parameters come off the address. Anything that fails the checks is
 * only taken off.
 */
export function readShareTargetFromAddress(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  const href = url.searchParams.get(OPEN_PARAM);
  if (href === null) return;
  const joinHit = url.searchParams.get(JOIN_PARAM) ?? undefined;
  const at = Number(url.searchParams.get(AT_PARAM));
  const target = fresh(JSON.stringify({ href, joinHit: joinHit && HIT_ID.test(joinHit) ? joinHit : undefined, at, fromAddress: true }));
  if (target) {
    pendingTarget = target;
    try { localStorage.setItem(TARGET_KEY, JSON.stringify(target)); } catch { /* private mode: kept for this visit */ }
  }
  url.searchParams.delete(OPEN_PARAM);
  url.searchParams.delete(JOIN_PARAM);
  url.searchParams.delete(AT_PARAM);
  try { window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`); } catch { /* the address keeps them; harmless */ }
}

