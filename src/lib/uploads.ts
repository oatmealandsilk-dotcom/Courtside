import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { File } from 'expo-file-system';

/**
 * What is on its way up right now, for the strip across the top of the
 * screen: one row per post being uploaded, with how far along it is. Kept
 * outside React so the store can report progress from anywhere.
 *
 * Nothing here is saved on the phone. An upload that was under way when the
 * app closed is simply gone, so nothing can ever be sent a second time when
 * the app opens again.
 */
export interface UploadJob {
  id: string;
  label: string;
  /** A small picture of what is going up, if there is one. */
  thumb?: string;
  /** 0–1 */
  fraction: number;
  state: 'uploading' | 'done' | 'failed';
  /** Why it failed, in plain words. */
  reason?: string;
  /**
   * Failed, and kept on this phone as it was shared (its photos, words, tags and session): the strip waits on Feed and
   * your profile (UploadBar) with "Try again" (the store's retryPost sends the same post, under the same id) until that is
   * tapped or it is closed.
   */
  retry?: boolean;
  /** The post's hashtags, so the weekly challenge can say "your entry is posting" before it lands. */
  tags?: string[];
  /**
   * Kept off the strip while a page that says how this post is going is up
   * (the Share session screen, straight after posting: Oct 15), since the
   * strip would sit over that page's title and Done. A failure always shows.
   */
  aside?: boolean;
  /** What is going up, when it is not a post: an Instant, a clip for a question to the coaches, or photos (or a clip) added to a post already up. A tap on "Posted" opens it. */
  what?: 'instant' | 'coach-question' | 'photos' | 'thread';
}

/** The words every "too big to send" reason carries, so the strip knows to offer the trim. */
const TOO_BIG = 'too big to send';

/**
 * Why a file was refused for its size, in plain words. On an iPhone a video
 * says no more: the strip offers "Trim to under a minute" under it (Apple's
 * trimmer cuts the file). Elsewhere it says what to do.
 */
export function tooBigReason(kind: 'photo' | 'video' | 'audio', limitMb: number, mb?: number): string {
  const offered = kind === 'video' && Platform.OS === 'ios';
  return `This ${kind} is ${mb ? `${mb} MB, ` : ''}${TOO_BIG} (the limit is ${limitMb} MB).${offered ? '' : kind === 'photo' ? ' Pick a smaller one.' : ' Pick a shorter one — about a minute or less.'}`;
}

/** True for a video refused for its size on an iPhone, which the strip offers to trim. */
export const offersTrim = (reason?: string) => Platform.OS === 'ios' && !!reason && reason.startsWith('This video') && reason.includes(TOO_BIG);

let jobs: UploadJob[] = [];
/** When a post from this phone last started or finished going up this session (0 = never). */
let lastStartedAt = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const stopTimer = (id: string) => {
  const old = timers.get(id);
  if (old) clearTimeout(old);
  timers.delete(id);
};

/**
 * Posts with nothing to upload (words only, a session with no photo): on no strip, but their save is still a trip to the
 * server, so "Posted" waits for it too (whenLanded, useUploadState). 'failed' stays, so a page open on it can say so.
 */
const saves = new Map<string, 'saving' | 'saved' | 'failed'>();
export function startSaving(id: string) {
  saves.set(id, 'saving');
  emit();
}
/** Call it once, whichever way the save ended. */
export function endSaving(id: string, ok: boolean) {
  if (saves.get(id) !== 'saving') return;
  saves.set(id, ok ? 'saved' : 'failed');
  emit();
}

export function startUpload(id: string, label: string, thumb?: string, tags?: string[], what?: UploadJob['what']) {
  stopTimer(id);
  saves.delete(id);
  jobs = [...jobs.filter((j) => j.id !== id), { id, label, thumb, fraction: 0, state: 'uploading', tags, what }];
  lastStartedAt = Date.now();
  emit();
}

/**
 * Progress comes in very fast while a video shrinks (the phone's own code
 * reports many times a second). Each report used to redraw the strip at
 * once, and a 28 MB clip sent enough of them in a row to crash the app
 * ("Maximum update depth", Oct 3). Now a report only counts when it moves
 * the bar by at least half a percent, and the strip hears about it at most
 * once a frame.
 */
let progressFrame: ReturnType<typeof setTimeout> | null = null;
export function setUploadProgress(id: string, fraction: number) {
  const clamped = Math.max(0, Math.min(1, fraction));
  let moved = false;
  const next = jobs.map((j) => {
    if (j.id !== id || j.state !== 'uploading' || clamped < j.fraction + 0.005) return j;
    moved = true;
    return { ...j, fraction: clamped };
  });
  if (!moved) return;
  jobs = next;
  if (progressFrame) return;
  progressFrame = setTimeout(() => { progressFrame = null; emit(); }, 16);
}

/**
 * While a page with its own button at the top is in front, the strip keeps a "Posted" that comes in meanwhile back
 * (UploadBar): its few seconds start once that page has gone, so it is still told.
 */
const DONE_MS = 4500;
let heldBack = false;
const takeOff = (id: string, ms: number) => { timers.set(id, setTimeout(() => { jobs = jobs.filter((j) => j.id !== id); timers.delete(id); emit(); }, ms)); };
export function holdPosted(on: boolean) {
  heldBack = on;
  if (!on) jobs.filter((j) => j.state === 'done' && !timers.has(j.id)).forEach((j) => takeOff(j.id, DONE_MS));
}

/** Marks the job finished; it leaves the strip on its own a moment later. One that can be tried again (`retry`) stays until it is, or is closed. */
export function finishUpload(id: string, ok = true, reason?: string, retry = false) {
  const waits = !ok && retry;
  jobs = jobs.map((j) => (j.id === id ? { ...j, fraction: ok ? 1 : j.fraction, state: ok ? 'done' : 'failed', reason, retry: waits || undefined } : j));
  // The quiet after a post (no tour, no update restart) counts from when it lands too, not only from Share.
  lastStartedAt = Date.now();
  emit();
  stopTimer(id);
  if (waits || (ok && heldBack)) return;
  // One offering the trim stays long enough to read it and tap.
  takeOff(id, ok ? DONE_MS : offersTrim(reason) ? 12000 : 6000);
}

/** A post with nothing to upload that did not save, kept to try again: on the strip like any other that failed. */
export function showFailed(id: string, label: string, reason: string, tags?: string[]) {
  stopTimer(id);
  jobs = [...jobs.filter((j) => j.id !== id), { id, label, fraction: 0, state: 'failed', reason, retry: true, tags }];
  emit();
}

/** A failed post is waiting on the strip to be tried again. It lives only in this run of the app, so no update restarts it meanwhile. */
export function waitingToRetry(id?: string): boolean {
  return jobs.some((j) => j.state === 'failed' && !!j.retry && (!id || j.id === id));
}

/**
 * Whether these files from this phone can still be read: one the phone has cleared away cannot be sent again. Anything
 * that cannot be told counts as there (the send itself then says).
 */
export async function filesStillHere(uris: (string | undefined)[]): Promise<boolean> {
  for (const uri of uris) {
    if (!uri) continue;
    if (Platform.OS === 'web') {
      if (uri.startsWith('blob:') && !(await fetch(uri).then((r) => r.ok, () => false))) return false;
    } else if (uri.startsWith('file:')) {
      try { if (!new File(uri).exists) return false; } catch { /* cannot be told */ }
    }
  }
  return true;
}

/**
 * Takes a job off the strip straight away, with no "Posted" or "Could not
 * post": for something deleted while it was still going up, so the strip
 * never points at a thing that no longer exists.
 */
export function cancelUpload(id: string) {
  stopTimer(id);
  jobs = jobs.filter((j) => j.id !== id);
  emit();
}

/**
 * Keeps a post's upload off the strip while its own page says how it is
 * going, or puts it back on (see UploadJob.aside). Back on before it has
 * gone, it shows where it has got to: "Posting… 40%", or "Posted".
 */
export function setUploadAside(id: string, aside: boolean) {
  if (!jobs.some((j) => j.id === id && !!j.aside !== aside)) return;
  jobs = jobs.map((j) => (j.id === id ? { ...j, aside } : j));
  emit();
}

/** The demo build has nowhere to upload to: walk the bar up so the moment still reads. */
export function simulateUpload(id: string, label: string, thumb?: string, tags?: string[]) {
  startUpload(id, label, thumb, tags);
  let f = 0;
  const step = () => {
    f = Math.min(1, f + 0.12 + Math.random() * 0.12);
    setUploadProgress(id, f);
    if (f < 1) setTimeout(step, 90);
    else finishUpload(id);
  };
  setTimeout(step, 120);
}

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export function useUploads(): UploadJob[] {
  return useSyncExternalStore(subscribe, () => jobs, () => jobs);
}

/** For code that is not drawing (the crash notes): told whenever an upload starts, moves or ends. */
export function subscribeUploads(fn: () => void): () => void {
  return subscribe(fn);
}

/**
 * Uploads that never show on the strip, such as a new profile photo, still
 * count: the app must not restart itself for an update halfway through one
 * (that is how a friend's new photo once never saved). Returns the release.
 */
let quiet = 0;
export function holdQuietUpload(): () => void {
  quiet++;
  let released = false;
  return () => { if (!released) { released = true; quiet = Math.max(0, quiet - 1); } };
}
/** True while a quiet upload (see holdQuietUpload) is on its way up. */
export function quietUploading(): boolean {
  return quiet > 0;
}

/** True while anything is still on its way up. The app never restarts itself for an update then. */
export function anyUploading(): boolean {
  return jobs.some((j) => j.state === 'uploading') || [...saves.values()].includes('saving');
}
/** The same, for something drawn: it redraws only when the answer changes, not on every percent. */
export function useAnyUploading(): boolean {
  return useSyncExternalStore(subscribe, anyUploading, anyUploading);
}

/**
 * Whether a post with this hashtag is still on its way up from this phone —
 * a weekly challenge entry, say. Until it lands it is in nobody's list, so
 * the challenge says "Your entry is posting…" rather than looking as if
 * nothing happened (which is how one entry became two). Redraws only when
 * the answer changes.
 */
export function useTagPosting(tag: string): boolean {
  const get = () => jobs.some((j) => j.state === 'uploading' && !!j.tags?.includes(tag));
  return useSyncExternalStore(subscribe, get, get);
}

/** Where a post is at: its save, for one with nothing to upload, else its place on the strip. */
function standing(id: string | undefined): UploadJob['state'] | undefined {
  if (!id) return undefined;
  const save = saves.get(id);
  if (save === 'saving') return 'uploading';
  return jobs.find((j) => j.id === id)?.state ?? (save === 'failed' ? 'failed' : undefined);
}

/**
 * How one post's upload stands: going up, landed or failed, or undefined
 * when nothing of it is on the list (never was, or gone from it since).
 * Redraws only when that changes, never on every percent.
 */
export function useUploadState(id: string | undefined): UploadJob['state'] | undefined {
  const get = () => standing(id);
  return useSyncExternalStore(subscribe, get, get);
}

/**
 * Runs `fn` once the post with this id has landed: straight away if nothing
 * of it is going up (it has landed already), else when its upload, or its
 * save, is done. A failed or cancelled upload never calls it, so nothing says
 * "Posted" about a post that did not go up; one kept to try again does, once
 * that lands.
 */
export function whenLanded(id: string | undefined, fn: () => void): void {
  const saved = () => !!id && saves.get(id) === 'saved';
  const now = standing(id);
  if (!now || now === 'done') { fn(); return; }
  if (now === 'failed' && !waitingToRetry(id)) return;
  const off = subscribe(() => {
    const at = standing(id);
    if (at === 'uploading' || (at === 'failed' && waitingToRetry(id))) return;
    off();
    if (at === 'done' || (!at && saved())) fn();
  });
}

/** Milliseconds since a post from this phone last started or finished going up this session (Infinity if never). */
export function sinceLastPost(): number {
  return lastStartedAt ? Date.now() - lastStartedAt : Infinity;
}
