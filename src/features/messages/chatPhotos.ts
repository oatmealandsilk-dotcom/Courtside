import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { isLocalMedia, remote } from '@/data/remote';
import type { ChatPhoto } from '@/data/types';
import { isSupabaseConfigured } from '@/lib/supabase';

/*
 * Photos in chats, between the store and the bubbles. Chat photos sit on a
 * private shelf (migration 61): a message only knows where each one is kept,
 * and showing one takes a link the server hands out to people in that chat,
 * good for an hour. This keeps those links, asks for them in one go for all
 * the photos on screen, and keeps the sender's own copy of each photo so
 * their bubble never waits on a download. Kept outside React, like the toast
 * bus, so the store and any bubble can reach it.
 *
 * In a browser the links are kept for their hour from one visit to the next
 * (chatPhotoLinksOf): a new link is a new address, so without them every
 * photo of a chat was downloaded again on each visit, though the browser had
 * it already. Only ever for the account they were given to: signing out,
 * switching accounts, or opening the site signed out throws them away.
 */

/** The most photos one message carries (the database says the same). */
export const MAX_CHAT_PHOTOS = 10;

/** A picture the demo draws itself (src/features/messages/DemoPhoto.tsx): there are no uploads in the demo. */
export const isDemoPhoto = (path: string) => path.startsWith('demo:');

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/* ------------------------------------------------------- the sender's copy */

/** Shelf address → the same photo still on this phone, for photos sent from here this session. */
const localCopy = new Map<string, string>();
/** After a photo has gone up, its bubble keeps showing the file on this phone: no wait, no download. */
export function keepLocalCopy(path: string, uri: string) { localCopy.set(path, uri); emit(); }

/* ------------------------------------------------------------------ links */

/** Links work for an hour; one is renewed five minutes before it would stop. */
const LINK_MS = 55 * 60_000;
/** A photo the server would not open (gone, or no longer yours to see) is asked about again after this long. */
const RETRY_MS = 30_000;
type Link = { url: string; until: number };
const links = new Map<string, Link>();
const refused = new Map<string, number>();
/** Photos whose last ask got no answer at all (no signal): left a few seconds before asking again. */
const noAnswer = new Map<string, number>();
const NO_ANSWER_MS = 5_000;
/** Photos waiting to be asked about, and photos being asked about right now. */
const queued = new Set<string>();
const inFlight = new Set<string>();
let asking: ReturnType<typeof setTimeout> | null = null;

/** Whose links these are. */
let owner: string | null = null;
/** Where a browser keeps them, with whose they are, and how many at most (the newest). */
const KEPT_KEY = 'courtside-chat-photo-links';
const MOST_KEPT = 200;
type Kept = { who: string; links: Record<string, Link> };
const readKept = (): Kept | null => {
  try { return JSON.parse(window.localStorage.getItem(KEPT_KEY) ?? 'null') as Kept | null; } catch { return null; }
};
/** What this browser kept for `owner` and is still good, put with what is known now (another tab may have added some). */
function keepLinks() {
  if (Platform.OS !== 'web' || !owner) return;
  const kept = readKept();
  const now = Date.now();
  const all = [...Object.entries(kept?.who === owner ? kept.links : {}), ...links].filter(([, link]) => link.until > now);
  const newest = [...new Map(all)].sort((a, b) => b[1].until - a[1].until).slice(0, MOST_KEPT);
  try { window.localStorage.setItem(KEPT_KEY, JSON.stringify({ who: owner, links: Object.fromEntries(newest) } satisfies Kept)); } catch { /* storage off or full: asked for again next visit */ }
}
/**
 * Whose chats these are now (null: nobody is signed in). Another account, or none: every link goes, the kept ones too.
 * The same one, coming back: those still good are there from the first draw, and the browser shows its own copies.
 */
export function chatPhotoLinksOf(who: string | null) {
  // (Nobody known yet, as the app opens straight on a chat: what is queued was asked for by the page this account is on.)
  if (who !== owner) { links.clear(); refused.clear(); noAnswer.clear(); if (owner) queued.clear(); }
  owner = who;
  if (Platform.OS !== 'web') return;
  const kept = readKept();
  if (!kept) return;
  if (!who || kept.who !== who) { try { window.localStorage.removeItem(KEPT_KEY); } catch { /* storage off */ } return; }
  const now = Date.now();
  let found = false;
  for (const [path, link] of Object.entries(kept.links ?? {})) if (link?.until > now && link.until <= now + LINK_MS && typeof link.url === 'string' && !links.has(path)) { links.set(path, link); found = true; }
  if (found) emit();
}
/** A photo whose link did not open it: let go of, and asked for afresh, once a photo a visit. */
const failedOnce = new Set<string>();
export function chatPhotoFailed(path: string) {
  if (failedOnce.has(path) || !links.delete(path)) return;
  failedOnce.add(path);
  ask(path);
}

/** Every photo that wants a link this moment goes in one request, not one each. */
function ask(path: string) {
  if (queued.has(path) || inFlight.has(path)) return;
  queued.add(path);
  if (!asking) asking = setTimeout(() => { void flush(); }, 0);
}
async function flush() {
  asking = null;
  const paths = [...queued];
  queued.clear();
  if (!paths.length) return;
  paths.forEach((path) => inFlight.add(path));
  const askedFor = owner;
  const got = await remote.signChatPhotos(paths).catch(() => null);
  // Signed out, or another account, while they were on their way: they are not this one's.
  if (owner !== askedFor) { paths.forEach((path) => inFlight.delete(path)); return; }
  const now = Date.now();
  for (const path of paths) {
    inFlight.delete(path);
    if (!got) noAnswer.set(path, now);
    else if (got[path]) { links.set(path, { url: got[path], until: now + LINK_MS }); refused.delete(path); noAnswer.delete(path); }
    else refused.set(path, now);
  }
  keepLinks();
  emit();
}

/** Whether a photo is shown from this phone (or drawn by the demo), with no link needed. */
const isHere = (path: string) => isLocalMedia(path) || isDemoPhoto(path) || /^https?:/.test(path) || !isSupabaseConfigured || localCopy.has(path);

/**
 * What to show for a photo right now: the file itself when it is on this
 * phone (or drawn by the demo), else its link. A link past its hour is still
 * handed out while a fresh one is asked for: the picture is kept on the
 * phone under its shelf address, so it keeps showing rather than blinking.
 * Null while the first link is being asked for; 'unavailable' when the
 * server would not give one.
 */
function sourceNow(path: string): string | null {
  if (!path) return 'unavailable';
  if (isHere(path)) return localCopy.get(path) ?? path;
  const link = links.get(path);
  if (link) return link.url;
  const no = refused.get(path);
  if (no && Date.now() - no < RETRY_MS) return 'unavailable';
  return null;
}

/** Whether a photo needs a (new) link asked for. */
function wantsLink(path: string): boolean {
  if (!path || isHere(path)) return false;
  const no = refused.get(path);
  if (no && Date.now() - no < RETRY_MS) return false;
  const silent = noAnswer.get(path);
  if (silent && Date.now() - silent < NO_ANSWER_MS) return false;
  const link = links.get(path);
  return !link || link.until <= Date.now();
}

/**
 * The address to show a chat photo from, asked for when needed. Null while
 * it comes; 'unavailable' when the photo cannot be opened (it was unsent, or
 * you are no longer in that chat).
 */
export function useChatPhotoSource(path: string): string | null {
  const source = useSyncExternalStore(subscribe, () => sourceNow(path), () => sourceNow(path));
  // Checked on every draw (it is only a look-up): a link that ran out is renewed the next time the photo is drawn.
  useEffect(() => { if (wantsLink(path)) ask(path); });
  return source;
}

/** The cache key a photo is kept under on this phone: its shelf address, which never changes, rather than the hour-long link, which does. */
export const photoCacheKey = (photo: ChatPhoto) => (isLocalMedia(photo.path) ? undefined : photo.path);

/* ------------------------------------------------------- sending progress */

/** Message id → how much of its photos has gone up (0 to 1), while it goes. */
const progress = new Map<string, number>();
export function setSendProgress(messageId: string, fraction: number) {
  progress.set(messageId, Math.max(0, Math.min(1, fraction)));
  emit();
}
export function clearSendProgress(messageId: string) {
  if (progress.delete(messageId)) emit();
}
/** How far a photo message from this phone has got (0 to 1), or null when nothing is going up. */
export function useSendProgress(messageId: string): number | null {
  return useSyncExternalStore(subscribe, () => progress.get(messageId) ?? null, () => progress.get(messageId) ?? null);
}

/* ------------------------------------------------------------ server ready */

/*
 * Whether this database takes photos in chats yet (migration 61). The demo
 * always does. Asked once when a chat opens, and again at most every ten
 * minutes while the answer is no, so photos switch on soon after the update
 * runs, without a new release.
 *
 * The last answer is kept on the phone, so from the next start the photo
 * button is in its place from the very first frame: a button that popped in
 * a moment after the chat opened pushed the court button and the message
 * box aside, the same jolt the court button used to give.
 */
const READY_KEY = 'courtside-chat-photos-ready';
let ready: boolean | null = isSupabaseConfigured ? null : true;
/** Whether the server itself has said yes since this start (a kept yes is checked once more). */
let confirmed = !isSupabaseConfigured;
let lastAsked = 0;
let pending: Promise<void> | null = null;
// Its own listeners: the many progress ticks above never redraw the whole chat.
const readyListeners = new Set<() => void>();
const readyChanged = () => readyListeners.forEach((fn) => fn());
if (isSupabaseConfigured) {
  // Read at start, long before a chat opens; the server's own answer, when it comes, wins.
  AsyncStorage.getItem(READY_KEY)
    .then((kept) => { if (ready === null && (kept === 'yes' || kept === 'no')) { ready = kept === 'yes'; readyChanged(); } })
    .catch(() => {});
}
function askReady() {
  if (confirmed || pending || Date.now() - lastAsked < 10 * 60_000) return;
  lastAsked = Date.now();
  pending = remote.chatPhotosReady()
    .then((answer) => {
      if (answer === null) { lastAsked = 0; return; }
      ready = answer;
      confirmed = answer;
      AsyncStorage.setItem(READY_KEY, answer ? 'yes' : 'no').catch(() => {});
    })
    .catch(() => { lastAsked = 0; })
    .finally(() => { pending = null; readyChanged(); });
}
const subscribeReady = (fn: () => void) => { readyListeners.add(fn); return () => { readyListeners.delete(fn); }; };

/**
 * Whether the photo button should show: 'on' once the server can keep chat
 * photos, 'off' while it cannot, and 'unknown' only before this phone has
 * ever heard (the chat keeps the button's room empty then, so nothing moves
 * if the answer is yes).
 */
export function useChatPhotosReady(): 'on' | 'off' | 'unknown' {
  useEffect(() => { askReady(); }, []);
  const now = () => (ready === null ? 'unknown' : ready ? 'on' : 'off');
  return useSyncExternalStore(subscribeReady, now, now);
}
