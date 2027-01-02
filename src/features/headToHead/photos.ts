import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ID } from '@/data/types';
import { setPairPhoto, useBankPhoto, useMatchPhoto, usePairPhoto, usePhotoBank, type PickedPhoto } from '@/features/photoBank';
import { useApp } from '@/store/AppContext';

/*
 * The photo on each half of the head to head. Your half is your match photo, the same one the other player may see; with
 * none marked, the newest in your bank, which only you see: nothing here marks a photo but picking one, which says who sees
 * it. Theirs
 * is the one they marked themselves, unless you put one of your own photos there (one you took of them, say): that is
 * yours alone, kept on this phone for this account and never sent anywhere.
 */
type Kept = Pick<PickedPhoto, 'focus' | 'width' | 'height' | 'bankId'> & { /** Only for a photo from a post, whose address lasts. */ uri?: string };

const kept = new Map<string, Kept | null>();
let version = 0;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const emit = () => { version += 1; listeners.forEach((fn) => fn()); };
const keyOf = (me: ID, them: string) => `courtside-h2h-photo:${me}:${them}`;

/** Puts one of your photos on a half, on this phone only; null takes it off again. */
export function setHalfHere(me: ID, them: string, photo: PickedPhoto | null) {
  const key = keyOf(me, them);
  const next: Kept | null = photo ? { focus: photo.focus, width: photo.width, height: photo.height, ...(photo.bankId ? { bankId: photo.bankId } : { uri: photo.uri }) } : null;
  kept.set(key, next);
  emit();
  void (next ? AsyncStorage.setItem(key, JSON.stringify(next)) : AsyncStorage.removeItem(key)).catch(() => undefined);
}

function read(text: string | null): Kept | null {
  try {
    const k = text ? JSON.parse(text) as Kept : null;
    return k && (k.bankId || k.uri) && typeof k.focus?.x === 'number' && typeof k.focus?.y === 'number' ? k : null;
  } catch { return null; }
}

/** One half's photo: `waiting` while it is not known yet, `mine` when it is one you put there yourself. `person` is a player's id, or a typed name's key. */
export function useHalfPhoto(person: string | undefined, userId: ID | undefined): { photo: PickedPhoto | null; mine: boolean; waiting: boolean; shared: boolean } {
  const { currentUserId } = useApp();
  const me = currentUserId ?? '';
  const own = !!userId && userId === me;
  const key = person ? keyOf(me, person) : null;
  useSyncExternalStore(subscribe, () => version, () => version);
  useEffect(() => {
    if (!key || kept.has(key)) return;
    void AsyncStorage.getItem(key).catch(() => null).then((text) => { if (!kept.has(key)) { kept.set(key, read(text)); emit(); } });
  }, [key]);
  const pick = key ? kept.get(key) : null;
  const banked = useBankPhoto(pick?.bankId);
  // A half with nobody on CourtSide in it asks for your own, which is here already, and shows none.
  const marked = useMatchPhoto(userId ?? me);
  const { status, photos } = usePhotoBank();
  // Your own half, marked: it goes over anything kept on this phone, as it is what they see.
  const shared = own && photos.some((p) => p.match);
  const put = pick ? (pick.bankId ? banked && { ...banked, focus: pick.focus } : pick.uri ? { ...pick, uri: pick.uri } : null) : null;
  return { photo: shared ? marked : put ?? (userId ? marked : null), mine: !own && !!put, shared, waiting: status === 'loading' && (own || !!pick?.bankId) };
}

/** The one photo of you and a doubles partner: the same for both of you (migration 314), or kept on this phone before that step has run. */
export function usePairOfMine(partner: ID | undefined) {
  const { currentUserId } = useApp();
  const me = currentUserId ?? undefined;
  const key = me && partner ? `pair:${[me, partner].sort().join('+')}` : undefined;
  const server = usePairPhoto(me, partner);
  const here = useHalfPhoto(key, undefined);
  const off = server.status === 'off';
  return {
    key,
    photo: off ? here.photo : server.photo,
    by: off ? me : server.by,
    /** Not known yet whether there is one, or where a pick would be kept. */
    loading: server.status === 'loading',
    /** A pick is for both of you, and who you played. */
    shared: !off,
    /** Null: back to two photos. Throws with plain words if it could not be saved. */
    keep: async (photo: PickedPhoto | null) => {
      if (!me || !partner || !key) return;
      if (off) setHalfHere(me, key, photo); else await setPairPhoto(partner, photo);
    },
  };
}
