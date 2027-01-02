import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Image, Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';

import { drawBankPhoto, remote, smallBankPath, uploadBankPhoto } from '@/data/remote';
import type { BankPhoto, ID, PhotoFocus } from '@/data/types';
import { isSupabaseConfigured } from '@/lib/supabase';
import { holdQuietUpload } from '@/lib/uploads';
import { useApp } from '@/store/AppContext';

/*
 * Every player's photo bank (Jan 1, 2027, owner: "There should be a way to add photos to your bank, and those could be used
 * for like these big overlays and you can pick them"; of who sees them: "it's everyone on default but they can turn it off
 * very easily"). The photos sit on a private shelf (migration 312): each is shown by
 * a link good for an hour, asked for here. Kept outside React, like chat photos, so any page reads the same bank. All of it
 * is one account's, and is let go the moment another is signed in.
 */

/** A photo ready to draw in a big picture, from the bank or from a post. */
export interface PickedPhoto {
  /** Good for an hour when it is a bank photo's: keep `bankId` to show it later (useBankPhoto), never this. */
  uri: string;
  width: number;
  height: number;
  focus: PhotoFocus;
  /** Its place in your bank; none for a photo straight from a post. */
  bankId?: ID;
}

/** Where the face usually is, until someone slides the photo themselves. */
export const DEFAULT_FOCUS: PhotoFocus = { x: 0.5, y: 0.35 };

type Status = 'loading' | 'ready' | 'failed' | 'off';
interface Bank { status: Status; photos: BankPhoto[]; adding: number; /** Others may see it. */ open: boolean; /** Only mutual friends, until it is turned on again. */ friendsOnly: boolean }

let owner: ID | null = null;
let bank: Bank = { status: 'loading', photos: [], adding: 0, open: false, friendsOnly: false };
const links = new Map<string, { url: string; until: number }>();
/** Photos whose link was asked for and did not come. */
const unopened = new Set<string>();
/** Other players' match photos, as last answered. */
const theirs = new Map<ID, Omit<BankPhoto, 'id' | 'match'> | null>();
/** Other players' banks, as last answered. */
const banks = new Map<ID, BankPhoto[]>();
/** Doubles pairs' photos, as last answered, by pairOf. */
const pairs = new Map<string, PairPhoto | null>();
/** Migration 314 has not run: a pair photo stays on this phone (features/headToHead/photos). */
let pairsOff = !isSupabaseConfigured;
/** Counts each pair photo saved or taken off here, so an older answer never lands over it. */
let pairSaves = 0;
let version = 0;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const emit = () => { version += 1; listeners.forEach((fn) => fn()); };
const set = (next: Partial<Bank>) => { bank = { ...bank, ...next }; emit(); };

/** A link works for an hour; a new one is asked for five minutes before it stops. */
const LINK_MS = 55 * 60_000;
async function sign(paths: string[]) {
  const now = Date.now();
  const want = paths.filter((p) => !p.includes(':') && (links.get(p)?.until ?? 0) <= now);
  if (!want.length) return;
  const whose = owner;
  const got = await remote.signBankPhotos(want).catch(() => null);
  if (owner !== whose) return;
  for (const path of want) if (!got?.[path]) unopened.add(path); else unopened.delete(path);
  if (!got) { emit(); return; }
  for (const [path, url] of Object.entries(got)) links.set(path, { url, until: now + LINK_MS });
  emit();
}
/** What to show for a path now: the picture itself in the demo and straight after adding, else its link once it is in. */
const srcOf = (path: string): string | null => (path.includes(':') ? path : links.get(path)?.url ?? null);

/** Counts what was added, taken out or marked here. */
let changes = 0;
/** And each turn of the switch. */
let flips = 0;
let asking: Promise<void> | null = null;
function load(me: ID): Promise<void> {
  if (asking) return asking;
  const run = (async () => {
    try {
      const asked = changes;
      const flipped = flips;
      const busy = !!saving;
      const photos = await remote.photoBank(me);
      const open = photos ? await remote.myPhotoBankOpen() : null;
      if (owner !== me) return;
      // (Not while the switch is being saved: that answer is the newer one.)
      if (open && !busy && !saving && flips === flipped) { savedOpen = open; set(open); }
      // Changed here while the answer was on its way: this answer is the older one.
      if (changes !== asked && bank.status === 'ready') return;
      if (!photos) { set({ status: 'off', photos: [] }); return; }
      set({ status: 'ready', photos });
      await sign(photos.flatMap((p) => [p.path, smallBankPath(p.path)]));
    } catch {
      if (owner === me && bank.status !== 'ready') set({ status: 'failed' });
    }
  })().finally(() => { if (asking === run) asking = null; });
  asking = run;
  return run;
}

/** Whose bank this is now. Another account, or none: all of it goes. */
function belongsTo(me: ID | null) {
  if (me === owner) return;
  owner = me;
  asking = null;
  links.clear();
  unopened.clear();
  theirs.clear();
  banks.clear();
  pairs.clear();
  // (The demo's account is a grown-up's, so its switch starts on.)
  bank = { status: isSupabaseConfigured ? 'loading' : 'ready', photos: [], adding: 0, open: !isSupabaseConfigured, friendsOnly: false };
  savedOpen = { open: false, friendsOnly: false };
  saving = null;
}

/** A photo from a post is on the web: brought onto the phone first, as only a file there can be drawn afresh. */
async function onThisPhone(uri: string): Promise<string> {
  if (Platform.OS === 'web' || !/^https?:/.test(uri)) return uri;
  const target = new File(Paths.cache, `bank-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.jpg`);
  return (await File.downloadFileAsync(uri, target)).uri;
}

/** Adds photos, one after another, the newest first in the bank. Says how many went in, and why the last that didn't, didn't. */
export async function addToBank(uris: string[]): Promise<{ added: BankPhoto[]; problem?: string }> {
  const me = owner;
  if (!me) return { added: [], problem: 'Sign in first.' };
  const added: BankPhoto[] = [];
  let problem: string | undefined;
  const release = holdQuietUpload();
  set({ adding: bank.adding + uris.length });
  try {
    for (const uri of uris) {
      try {
        const drawn = await drawBankPhoto(await onThisPhone(uri));
        const photo: BankPhoto = isSupabaseConfigured ? await uploadBankPhoto(me, drawn)
          : { id: `bank-${Date.now()}-${added.length}`, path: drawn.uri, width: drawn.width, height: drawn.height, focus: DEFAULT_FOCUS, match: false };
        if (owner !== me) return { added };
        // Shown from here at once; its link takes over on the next visit.
        for (const p of [photo.path, smallBankPath(photo.path)]) if (!p.includes(':')) links.set(p, { url: drawn.uri, until: Date.now() + LINK_MS });
        added.push(photo);
        changes += 1;
        set({ photos: [photo, ...bank.photos], adding: bank.adding - 1 });
      } catch (e) {
        problem = e instanceof Error ? e.message : 'Couldn’t add that photo.';
        if (owner === me) set({ adding: Math.max(0, bank.adding - 1) });
      }
    }
  } finally { release(); }
  return { added, problem };
}

/** The switch as the server last said it was, and the save under way. */
let savedOpen = { open: false, friendsOnly: false };
let saving: Promise<void> | null = null;
/**
 * Turns your bank on or off for others: shown at once. Saved one at a time, always the latest tap, so quick taps can't
 * land out of order. Not saved: it shows what the server has, never a guess, and this throws.
 */
export function setBankOpen(open: boolean): Promise<void> {
  const me = owner;
  flips += 1;
  set({ open, friendsOnly: false });
  if (!isSupabaseConfigured) return Promise.resolve();
  if (saving) return saving;
  const run = (async () => {
    try {
      for (let asked = -1; asked !== flips && owner === me;) {
        asked = flips;
        const want = bank.open;
        await remote.setPhotoBankOpen(want);
        if (owner === me) savedOpen = { open: want, friendsOnly: false };
      }
    } catch (e) {
      // The answer may be all that was lost: asked what it is now.
      const now = await remote.myPhotoBankOpen().catch(() => null);
      if (owner === me) { savedOpen = now ?? savedOpen; flips += 1; set(savedOpen); }
      throw e;
    }
  })().finally(() => { if (saving === run) saving = null; });
  saving = run;
  return run;
}

export async function removeFromBank(photo: BankPhoto): Promise<void> {
  if (isSupabaseConfigured) await remote.removeBankPhoto(photo);
  changes += 1;
  set({ photos: bank.photos.filter((p) => p.id !== photo.id) });
}

/**
 * Saves a photo as your match photo: your half of every head to head, seen by people you have a confirmed match with even
 * when your bank is off. One
 * from a post goes into your bank on the way. Null: none any more. Throws with plain words if it could not be saved.
 */
export async function setMatchPhoto(photo: PickedPhoto | null): Promise<void> {
  let id = photo?.bankId ?? null;
  if (photo && !id) {
    const { added, problem } = await addToBank([photo.uri]);
    if (!added.length) throw new Error(problem ?? 'Couldn’t save that. Try again.');
    id = added[0].id;
  }
  if (isSupabaseConfigured) await remote.setMatchPhoto(id, photo?.focus);
  changes += 1;
  set({ photos: bank.photos.map((p) => (p.id === id ? { ...p, match: true, focus: photo?.focus ?? p.focus } : p.match ? { ...p, match: false } : p)) });
}

const toPicked = (p: Omit<BankPhoto, 'id' | 'match'>, id?: ID): PickedPhoto | null => {
  const uri = srcOf(p.path);
  return uri ? { uri, width: p.width, height: p.height, focus: p.focus, ...(id ? { bankId: id } : {}) } : null;
};

/** Your bank. `off`: this database has no banks yet, so only the photos in your posts can be used. */
export function usePhotoBank() {
  const { currentUserId } = useApp();
  belongsTo(currentUserId);
  useSyncExternalStore(subscribe, () => version, () => version);
  // Asked as a page that shows it opens, and its links renewed if they have run out since.
  useEffect(() => {
    if (!currentUserId || !isSupabaseConfigured) return;
    // Every time: a photo may have been added or taken out on another device since. What is here stays up meanwhile.
    void load(currentUserId);
  }, [currentUserId]);
  return {
    ...bank,
    /** The picture for the grid: its small copy, else the photo itself. */
    tileOf: (p: BankPhoto) => (p.path.includes(':') ? p.path : srcOf(smallBankPath(p.path)) ?? srcOf(p.path)),
    /** Its link didn't come: it can't be shown just now. */
    failed: (p: BankPhoto) => !srcOf(p.path) && unopened.has(p.path),
    fullOf: (p: BankPhoto) => toPicked(p, p.id),
    retry: () => { if (currentUserId) { set({ status: 'loading' }); void load(currentUserId); } },
  };
}

/** One photo of your own bank by its id, with a link that works now. Null while it comes, or once it has been deleted. */
export function useBankPhoto(id: ID | null | undefined): PickedPhoto | null {
  const { photos, fullOf } = usePhotoBank();
  const photo = id ? photos.find((p) => p.id === id) : undefined;
  return photo ? fullOf(photo) : null;
}

/**
 * The photo for a player's half of a head to head. Your own: the one you marked, else the newest in your bank. Theirs: only
 * the one they marked themselves, and only when the database lets you see it. Null: show their face or their initials.
 */
export function useMatchPhoto(userId: ID): PickedPhoto | null {
  const { currentUserId } = useApp();
  const { photos, fullOf } = usePhotoBank();
  const mine = userId === currentUserId;
  useEffect(() => {
    if (mine || !currentUserId || !isSupabaseConfigured) return;
    const whose = owner;
    void remote.matchPhotoOf(userId).then(async (photo) => {
      if (owner !== whose) return;
      theirs.set(userId, photo);
      emit();
      if (photo) await sign([photo.path]);
    }).catch(() => undefined);
  }, [mine, userId, currentUserId]);
  if (mine) { const photo = photos.find((p) => p.match) ?? photos[0]; return photo ? fullOf(photo) : null; }
  const photo = theirs.get(userId);
  return photo ? toPicked(photo) : null;
}

/**
 * Another player's photos, newest first: none when their bank isn't yours to see. `most`: how many pictures to fetch for now
 * (a row of them on their profile; the page asks for all).
 */
export function usePlayerPhotos(userId: ID | null, most = 300) {
  const { currentUserId, posts } = useApp();
  belongsTo(currentUserId);
  useSyncExternalStore(subscribe, () => version, () => version);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!userId || !currentUserId || userId === currentUserId || !isSupabaseConfigured) return undefined;
    const whose = owner;
    let on = true;
    setFailed(false);
    void (async () => {
      const list = await remote.photoBankOf(userId);
      if (owner !== whose) return;
      banks.set(userId, list);
      emit();
      const first = list.slice(0, most);
      await sign(first.map((p) => smallBankPath(p.path)));
      // No small copy (it is made on the way in, and may have failed): the photo itself.
      if (owner === whose) await sign(first.filter((p) => !srcOf(smallBankPath(p.path))).map((p) => p.path));
    })().catch(() => { if (on) setFailed(true); });
    return () => { on = false; };
  }, [userId, currentUserId, most, tries]);
  // The demo's made-up players have no banks: the photos in their posts stand in.
  const demo = useMemo(() => (isSupabaseConfigured || !userId ? [] : posts.filter((p) => p.authorId === userId && !p.groupId && !p.videoUrl && p.kind !== 'clip' && p.imageUrl)
    .map((p): BankPhoto => ({ id: p.id, path: p.imageUrl!, width: 0, height: 0, focus: DEFAULT_FOCUS, match: false }))), [posts, userId]);
  const photos = isSupabaseConfigured ? (userId ? banks.get(userId) : undefined) : demo;
  return {
    status: (photos ? 'ready' : failed ? 'failed' : 'loading') as Status,
    photos: photos ?? [],
    tileOf: (p: BankPhoto) => (p.path.includes(':') ? p.path : srcOf(smallBankPath(p.path)) ?? srcOf(p.path)),
    fullOf: (p: BankPhoto) => toPicked(p),
    /** Fetches the photo itself, for showing it whole. */
    openFull: (p: BankPhoto) => { void sign([p.path]); },
    failed: (p: BankPhoto) => !srcOf(p.path) && unopened.has(p.path),
    retry: () => setTries((n) => n + 1),
  };
}

/** Admins: takes one of a player's photos out of everyone else's sight, or puts it back. */
export async function hidePlayerPhoto(userId: ID, photo: BankPhoto, hide: boolean): Promise<void> {
  if (isSupabaseConfigured) await remote.hideBankPhoto(photo.id, hide);
  banks.set(userId, (banks.get(userId) ?? []).map((p) => (p.id === photo.id ? { ...p, hidden: hide } : p)));
  emit();
}

/** A picture's own size, for one that came from a post. */
export const sizeOfPicture = (uri: string) => new Promise<{ width: number; height: number }>((done) => {
  Image.getSize(uri, (width, height) => done({ width, height }), () => done({ width: 0, height: 0 }));
});

/** One photo of two doubles partners (migration 314; Jan 1, 2027, Robert: "upload a group photo instead of a single one"). */
type PairPhoto = Omit<BankPhoto, 'match'> & { by: ID };
const pairOf = (one: ID, two: ID) => [one, two].sort().join('+');

/** Two partners' photo together, the newest either of them picked, when the database lets you see it. `off`: kept on this phone only. */
export function usePairPhoto(one: ID | undefined, two: ID | undefined): { status: 'loading' | 'ready' | 'off'; photo: PickedPhoto | null; by?: ID } {
  const { currentUserId } = useApp();
  belongsTo(currentUserId);
  useSyncExternalStore(subscribe, () => version, () => version);
  const key = one && two ? pairOf(one, two) : null;
  useEffect(() => {
    if (!key || !one || !two || !currentUserId || pairsOff) return;
    const whose = owner;
    const saves = pairSaves;
    void remote.pairPhoto(one, two).then(async (got) => {
      if (owner !== whose || saves !== pairSaves) return;
      if (got === 'off') pairsOff = true; else pairs.set(key, got);
      emit();
      if (got && got !== 'off') await sign([got.path]);
    }).catch(() => { if (owner === whose && !pairs.has(key)) { pairs.set(key, null); emit(); } });
  }, [key, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (pairsOff) return { status: 'off', photo: null };
  const got = key ? pairs.get(key) : null;
  return { status: got === undefined ? 'loading' : 'ready', photo: got ? toPicked(got, got.id) : null, by: got?.by };
}

/** Saves one of your photos as yours and a partner's, in place of the last; null takes it off. One from a post goes into your bank on the way. Throws with plain words. */
export async function setPairPhoto(partner: ID, photo: PickedPhoto | null): Promise<void> {
  const me = owner;
  if (!me) throw new Error('Sign in first.');
  let id = photo?.bankId ?? null;
  let path = id ? bank.photos.find((p) => p.id === id)?.path ?? [pairs.get(pairOf(me, partner))].find((p) => p?.id === id)?.path : undefined;
  if (photo && !id) {
    const { added, problem } = await addToBank([photo.uri]);
    if (!added.length) throw new Error(problem ?? 'Couldn’t save that. Try again.');
    ({ id, path } = added[0]!);
  }
  await remote.setPairPhoto(partner, id, photo?.focus);
  if (owner !== me) return;
  pairSaves += 1;
  pairs.set(pairOf(me, partner), photo && id && path ? { id, path, width: photo.width, height: photo.height, focus: photo.focus, by: me } : null);
  emit();
}
