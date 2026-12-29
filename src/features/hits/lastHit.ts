import AsyncStorage from '@react-native-async-storage/async-storage';

import type { HitRequest, ID } from '@/data/types';
import { MAX_SPOTS } from '@/features/hits/audience';

/*
 * The hit you scheduled last on this phone (Dec 17, "Schedule a hit" look 1, "Ready to go"): where, at what time of day,
 * what game and how many players. The sheet opens already filled in from it, so the quickest post is two taps (Schedule
 * a hit, then Schedule). Kept on the phone only, per account; nothing about it goes to the server.
 */

export interface LastHit {
  place: HitRequest['place'];
  /** Minutes after midnight it started (18 * 60 for 6pm). */
  minutes: number;
  format: HitRequest['format'];
  spots: number;
}

const key = (userId: ID) => `courtside-last-hit-${userId}`;
/** Read once per account and kept: undefined while not read yet, null when there is none. */
const kept = new Map<ID, LastHit | null>();
const asking = new Map<ID, Promise<LastHit | null>>();

const FORMATS = new Set(['singles', 'doubles', 'hit']);

function asLastHit(raw: unknown): LastHit | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Partial<LastHit>;
  const place = v.place as HitRequest['place'] | undefined;
  if (!place || typeof place !== 'object' || typeof place.name !== 'string' || !place.name.trim()) return null;
  if (typeof v.minutes !== 'number' || !Number.isFinite(v.minutes) || v.minutes < 0 || v.minutes >= 24 * 60) return null;
  if (typeof v.format !== 'string' || !FORMATS.has(v.format)) return null;
  const spots = typeof v.spots === 'number' && v.spots >= 1 && v.spots <= MAX_SPOTS ? Math.round(v.spots) : 1;
  return { place, minutes: Math.round(v.minutes), format: v.format, spots };
}

/** What is kept for this account, if it has been read already (undefined: not yet). */
export function lastHitNow(userId: ID | null | undefined): LastHit | null | undefined {
  return userId ? kept.get(userId) : null;
}

/** Reads what is kept for this account (once; later asks get the same answer). */
export function loadLastHit(userId: ID): Promise<LastHit | null> {
  if (kept.has(userId)) return Promise.resolve(kept.get(userId) ?? null);
  const going = asking.get(userId);
  if (going) return going;
  const read = AsyncStorage.getItem(key(userId))
    .then((text) => { let out: LastHit | null = null; try { out = text ? asLastHit(JSON.parse(text)) : null; } catch { out = null; } return out; })
    .catch(() => null)
    .then((out) => { kept.set(userId, out); asking.delete(userId); return out; });
  asking.set(userId, read);
  return read;
}

/** Keeps the hit just scheduled as this account's last. */
export function saveLastHit(userId: ID, hit: LastHit): void {
  const clean = asLastHit(hit);
  if (!clean) return;
  kept.set(userId, clean);
  void AsyncStorage.setItem(key(userId), JSON.stringify(clean)).catch(() => undefined);
}
