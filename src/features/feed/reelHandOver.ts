import type { VideoPlayer } from 'expo-video';

import type { MediaCrop } from '@/data/types';

/**
 * The clips a reel opened from a card shows (that clip first, then the feed's clips below it), handed over in memory
 * at the tap rather than in the reel's address: the card's link stays the same object for its whole life (only the
 * clip it starts on is in it), so a like or a page arriving never draws the feed's cards again (features/motion/moveIn,
 * a clip card's Link). Taken once by the reel (app/reel.tsx); one left untaken a while is dropped.
 */
const HOLD_MS = 10_000;

/**
 * What the card showed at the tap, for the reel moving in out of it (app/reel.tsx's bridge): the card's own player, held
 * on the very frame it was showing (a card playing by itself), else its cover, framed as the reel frames the clip (its
 * shape, the author's crop). Over the reel from its first frame until the reel's own player has that moment on screen,
 * so what grows out of the card is the card's picture, never a blank page (simulator proof, Nov 30: a white page grew).
 */
export interface ReelBridge {
  uri: string;
  player: VideoPlayer | null;
  cover: string | null;
  landscape: boolean;
  /** Shown in the wide box, filling it, rather than whole (lib/crop inWideBox). */
  boxed?: boolean;
  crop?: MediaCrop;
}

let handed: { start: string; ids: string[]; bridge: ReelBridge | null; at: number } | null = null;

/** At the tap: the reel about to open on `start` shows `ids`, moving in out of `bridge`. */
export function handReelIds(start: string, ids: string[], bridge: ReelBridge | null = null) {
  handed = { start, ids, bridge, at: Date.now() };
}

/** The reel opening on `start`: the clips handed for it and the card's picture, once (null: none, or too old). */
export function takeReelIds(start: string | undefined): { ids: string[]; bridge: ReelBridge | null } | null {
  const h = handed;
  handed = null;
  if (!h || !start || h.start !== start || Date.now() - h.at > HOLD_MS) return null;
  return { ids: h.ids, bridge: h.bridge };
}

/** The clips each open reel holds, by its page's key, so a menu over it can tell when none of them is left (app/post-menu). */
const lists = new Map<string, string[]>();
export function keepReelIds(page: string, ids: string[]): () => void { lists.set(page, ids); return () => { lists.delete(page); }; }
export const reelIdsOf = (page: string | undefined): string[] | undefined => (page ? lists.get(page) : undefined);

/*
 * While a moved-in reel is up, the card it grew out of keeps its player, held on its frame (never let go after the
 * list's rest), and starts again only once the reel has shrunk back into it: Back lands on a card showing the very frame
 * the reel stopped on (noteClipCovered), not its cover and then a jump, and that card plays on from there once landed.
 * The reel's own page leaves the moment Back is pressed (the stack keeps its picture for the shrink), so "up" lasts
 * LAND_MS longer than the page, and its players are let go only after RELEASE_LATER_MS (their last frame stays on
 * the picture that shrinks, never a blank page).
 */
const LAND_MS = 550;
export const RELEASE_LATER_MS = 900;
const open = new Map<string, number>();
const closedAt = new Map<string, number>();
let lastClosed = 0;
const openListeners = new Set<() => void>();
const tellOpen = () => openListeners.forEach((fn) => fn());
/** The reel moved in out of post `id`'s card is up (app/reel.tsx, while mounted). */
export function markReelOpen(id: string) { open.set(id, (open.get(id) ?? 0) + 1); closedAt.delete(id); tellOpen(); }
export function markReelClosed(id: string) {
  const n = (open.get(id) ?? 0) - 1;
  if (n > 0) open.set(id, n); else open.delete(id);
  lastClosed = Date.now();
  closedAt.set(id, lastClosed);
  tellOpen();
  setTimeout(tellOpen, LAND_MS + 20);
}
/** Whether a moved-in reel out of post `id`'s card is up now (or still shrinking back into it). */
export const reelCovers = (id: string | null | undefined): boolean => !!id && (open.has(id) || Date.now() - (closedAt.get(id) ?? 0) < LAND_MS);
/** Whether any moved-in reel is up now (its page still there). */
export const reelOpenNow = (): boolean => open.size > 0;
/** Whether a player let go now should wait (a moved-in reel is up, or its page has only just left). */
export const reelHoldsPlayers = (): boolean => open.size > 0 || Date.now() - lastClosed < 100;
export function onReelOpenChange(fn: () => void): () => void { openListeners.add(fn); return () => { openListeners.delete(fn); }; }

/*
 * Two moments of a clip's player, for the bridge and the card (iPhone; nobody listens elsewhere):
 *  - covered: a playing clip stopped (a page opened over it, swiped away, or its page gone: ClipVideo), at `time` seconds;
 *  - ready: the reel's player can show its clip (ClipPlayback: its cover going).
 */
type Covered = (uri: string, time: number, from: VideoPlayer | null) => void;
const coveredListeners = new Set<Covered>();
export function noteClipCovered(uri: string, time: number, from: VideoPlayer | null = null) { coveredListeners.forEach((fn) => fn(uri, time, from)); }
export function onClipCovered(fn: Covered): () => void { coveredListeners.add(fn); return () => { coveredListeners.delete(fn); }; }

const readyListeners = new Set<(uri: string) => void>();
export function noteReelClipReady(uri: string) { readyListeners.forEach((fn) => fn(uri)); }
export function onReelClipReady(fn: (uri: string) => void): () => void { readyListeners.add(fn); return () => { readyListeners.delete(fn); }; }

/** A clip player started playing (ClipVideo): the card under a reel moved in out of it shows that player (its back view). */
const playingListeners = new Set<(uri: string, from: VideoPlayer) => void>();
export function noteClipPlaying(uri: string, from: VideoPlayer) { playingListeners.forEach((fn) => fn(uri, from)); }
export function onClipPlaying(fn: (uri: string, from: VideoPlayer) => void): () => void { playingListeners.add(fn); return () => { playingListeners.delete(fn); }; }

/** A clip player's picture has its first frame on screen (ClipVideo): with `ready`, the reel's own picture is really there. */
const frameListeners = new Set<(uri: string) => void>();
export function noteClipFirstFrame(uri: string) { frameListeners.forEach((fn) => fn(uri)); }
export function onClipFirstFrame(fn: (uri: string) => void): () => void { frameListeners.add(fn); return () => { frameListeners.delete(fn); }; }
