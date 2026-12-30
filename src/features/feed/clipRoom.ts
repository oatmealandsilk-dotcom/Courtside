import { Platform } from 'react-native';

import { primeClip, type PrimeLimits } from './clipPrimer';

/**
 * Who has the connection, in a browser: the clip that plays first; the one waiting its turn, and the one left behind, second.
 *
 * A browser asked to fetch a clip ahead fetches the whole of it, just as fast as the one playing, and once it has begun it
 * cannot be told to stop: paused, or back at preload "none", the download runs on underneath. On a weak signal the clip
 * being watched stood still every few seconds for one that may never be reached, and the one just reached for the one just
 * left. Only a player emptied of its address lets go of the connection. So:
 *
 * - A clip waiting its turn fetches its opening alone (OPENING), once the one playing has a little to spare, through a
 *   player of its own that is emptied the moment it is in (clipPrimer). The browser keeps it, and the clip starts from it
 *   at once when it is reached. All of it is fetched only once the one playing is in, or far enough ahead of itself.
 * - When the one playing is running dry, the others still downloading are emptied, one left behind first. What it had is
 *   kept by the browser too: gone back to, it stands on its cover until it goes on.
 *
 * Measured in Chrome at 4 Mbps, five clips of the full-screen feed one after another: they stood still 7 times, 8 seconds
 * in all, before; once, a third of a second, after. At 12 Mbps nothing changes. Other browsers fetch in their own ways
 * (Safari takes little ahead) and were not measured: there, a clip waiting is fetched as it always was.
 */
export const CLIPS_TAKE_TURNS = Platform.OS === 'web' && typeof window !== 'undefined' && 'chrome' in window;

/** What a waiting clip takes ahead: enough to start at once, and to last until its own download is running. */
const OPENING: PrimeLimits = { seconds: 0.6, minSeconds: 0.6, bytes: 1_000_000, giveUpMs: 8000, stallMs: 1000 };
/** Seconds the clip playing has in hand before the next one's opening is fetched... */
const SPARE_S = 0.8;
/** ...before the next is fetched whole: the connection is clearly quicker than the clip... */
const PLENTY_S = 3;
/** ...and when it is running dry: one left behind lets go first, the next one only when nothing else will do. */
const LEFT_S = 0.6;
const LOW_S = 0.35;
/** How often that is looked at, and how long one just reached has before it counts as running dry. */
const LOOK_MS = 200;
const SETTLE_MS = 300;
/** Nothing playing for this long (never the moment between two clips), and the ones waiting have the connection. */
const IDLE_MS = 1000;

type Room = 'none' | 'opening' | 'all';
type Waiter = { look: () => void; giveWay?: (seconds: number) => void };
let playing: HTMLVideoElement | null = null;
let since = 0;
let room: Room = 'all';
let looking: ReturnType<typeof setInterval> | null = null;
let idle: ReturnType<typeof setTimeout> | null = null;
const waiters = new Set<Waiter>();
/** Whose opening is on its way: one at a time, the clip that was lined up first. */
let opening: { of: Waiter; stop: () => void } | null = null;
const tell = () => waiters.forEach((w) => w.look());

/** How many seconds past where it stands a clip has in hand, and whether that is all there is of it. */
function inHand(el: HTMLVideoElement): { seconds: number; whole: boolean } {
  const at = el.currentTime;
  let end = at;
  for (let i = 0; i < el.buffered.length; i += 1) if (el.buffered.start(i) <= at + 0.1 && el.buffered.end(i) > end) end = el.buffered.end(i);
  return { seconds: end - at, whole: Number.isFinite(el.duration) && el.duration > 0 && end >= el.duration - 0.1 };
}

function weigh() {
  let next: Room = 'all';
  if (playing && !playing.error) {
    const { seconds, whole } = inHand(playing);
    if (!whole) {
      next = seconds >= (room === 'all' ? SPARE_S : PLENTY_S) ? 'all' : seconds >= SPARE_S ? 'opening' : 'none';
      if (Date.now() - since >= SETTLE_MS) waiters.forEach((w) => w.giveWay?.(seconds));
    }
  }
  if (next === room) return;
  room = next;
  tell();
}

/** This clip is the one playing on screen: it goes first until the returned call. */
export function goesFirst(el: HTMLVideoElement): () => void {
  playing = el;
  since = Date.now();
  if (idle) { clearTimeout(idle); idle = null; }
  if (!looking) looking = setInterval(weigh, LOOK_MS);
  weigh();
  return () => {
    if (playing !== el) return;
    playing = null;
    if (looking) { clearInterval(looking); looking = null; }
    idle = setTimeout(() => { idle = null; weigh(); }, IDLE_MS);
  };
}

/**
 * This clip is not the one playing. Its turn is to come (`next`: it plays from `from` seconds in, and takes what there is
 * room for), or has been (it asks for nothing more). Until the returned call. `emptied`: its player had to be let go of,
 * and shows nothing for now.
 */
export function takesWhatIsLeft(el: HTMLVideoElement, uri: string, from: number, next: boolean, emptied?: () => void): () => void {
  if (!CLIPS_TAKE_TURNS) return () => undefined;
  let opened = false;
  const drop = () => { if (opening?.of === waiter) { opening.stop(); opening = null; setTimeout(tell, 0); } };
  const waiter: Waiter = {
    look: () => {
      if (!next) return;
      if (room === 'all') { drop(); comesBack(el, uri); el.preload = 'auto'; return; }
      if (room !== 'opening' || opening || opened || el.readyState > 0) return;
      const mine = { of: waiter, stop: () => undefined as void };
      opening = mine;
      mine.stop = primeClip(uri, from, OPENING, () => {
        opened = true;
        if (opening !== mine) return;
        opening = null;
        tell();
      });
    },
    giveWay: (seconds) => {
      if (seconds >= (next ? LOW_S : LEFT_S)) return;
      drop();
      // (All of it in, or never begun: nothing to let go of.)
      if (el.readyState === 0 ? el.networkState !== el.NETWORK_LOADING : inHand(el).whole) return;
      el.preload = 'none';
      el.removeAttribute('src');
      try { el.load(); } catch { /* nothing to stop */ }
      opened = true;
      emptied?.();
    },
  };
  waiters.add(waiter);
  waiter.look();
  return () => { drop(); waiters.delete(waiter); };
}

/**
 * How many pictures for later (covers ahead) may be fetched at once, beside the clip playing: none while it has nothing to
 * spare, one at a time while it has a little, a few otherwise. Ten at once took ten shares of the line to its one.
 */
export function picturesAtOnce(): number {
  return room === 'none' || opening ? 0 : room === 'opening' ? 1 : 3;
}

/** Tells `fn` each time there may be more room, or less, until the returned call. */
export function whenRoomChanges(fn: () => void): () => void {
  const waiter: Waiter = { look: fn };
  waiters.add(waiter);
  return () => { waiters.delete(waiter); };
}

/** Its turn, or room for it again: a player that was let go of has its clip back. */
export function comesBack(el: HTMLVideoElement, uri: string) {
  if (!el.getAttribute('src')) el.src = uri;
}
