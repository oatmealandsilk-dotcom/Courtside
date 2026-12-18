import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import type { FoundPlace } from '@/features/places/geocode';
import type { Court } from '@/features/players/courts';

/**
 * The courts and places last picked from the full map's search (Dec 17), kept
 * on this device for each account separately, newest first, so tapping into
 * the empty box offers them at once, the way a phone's own maps app does.
 * Each keeps what the map needs to go there again.
 */
export type MapRecent =
  | { kind: 'court'; key: string; court: Court; at: number }
  | { kind: 'place'; key: string; place: FoundPlace; at: number };

const KEY = 'courtside-map-recents';
const KEEP = 8;
const keyFor = (accountId: string) => `${KEY}:${accountId}`;

const isAt = (x: { lat?: unknown; lng?: unknown } | null | undefined) => !!x && typeof x.lat === 'number' && typeof x.lng === 'number';
const valid = (r: unknown): r is MapRecent => {
  const x = r as MapRecent;
  if (!x || typeof x !== 'object' || typeof x.key !== 'string') return false;
  if (x.kind === 'court') return isAt(x.court) && typeof x.court.id === 'string' && typeof x.court.name === 'string';
  if (x.kind === 'place') return isAt(x.place) && typeof x.place.id === 'string' && typeof x.place.title === 'string';
  return false;
};

/** Each account's list as last read or changed this visit, so the box's first frame already has it. */
const kept = new Map<string, MapRecent[]>();

async function read(accountId: string): Promise<MapRecent[]> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(accountId));
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(valid).slice(0, KEEP) : [];
  } catch {
    return [];
  }
}

function save(accountId: string, list: MapRecent[]) {
  kept.set(accountId, list);
  AsyncStorage.setItem(keyFor(accountId), JSON.stringify(list)).catch(() => undefined);
}

/** This account's recent picks, and how to add one (it goes on top, an older copy of it gone) or take one away. */
export function useMapRecents(accountId: string | null | undefined) {
  const id = accountId ?? '';
  const [list, setList] = useState<MapRecent[]>(() => kept.get(id) ?? []);
  useEffect(() => {
    if (!id) { setList([]); return undefined; }
    let live = true;
    const have = kept.get(id);
    if (have) setList(have);
    // (A pick made before the device answered keeps the list it started.)
    else void read(id).then((got) => { if (!live || kept.has(id)) return; kept.set(id, got); setList(got); });
    return () => { live = false; };
  }, [id]);
  const add = useCallback((entry: { kind: 'court'; court: Court } | { kind: 'place'; place: FoundPlace }) => {
    if (!id) return;
    const key = entry.kind === 'court' ? `court:${entry.court.id}` : `place:${entry.place.id}`;
    const next: MapRecent = entry.kind === 'court' ? { kind: 'court', key, court: entry.court, at: Date.now() } : { kind: 'place', key, place: entry.place, at: Date.now() };
    const list2 = [next, ...(kept.get(id) ?? []).filter((r) => r.key !== key)].slice(0, KEEP);
    save(id, list2);
    setList(list2);
  }, [id]);
  const remove = useCallback((key: string) => {
    if (!id) return;
    const list2 = (kept.get(id) ?? []).filter((r) => r.key !== key);
    save(id, list2);
    setList(list2);
  }, [id]);
  return { list, add, remove };
}
