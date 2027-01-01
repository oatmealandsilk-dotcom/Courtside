import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Backhand, FoundVia, Handedness, ID, PlayStyle, SurfacePreference } from '@/data/types';

/**
 * How far setup's questions have got, and the answers so far, kept for this browser tab. A phone drops a tab left in the
 * background, and the code we email sends people out to their mail app: the tab came back as a reload, which started
 * again at "Who invited you?" with every answer gone (sweep Dec 29).
 *
 * One account's at a time, under its id: never given to another, and gone once setup is finished, the account logs out or
 * another one logs in here. Where nothing can be kept (some private windows), setup starts over as it did.
 *
 * The phone apps keep the same on the phone itself (Dec 31): someone who left part way, or whose app was closed, comes back
 * to the question they were on. There it is read from the phone once, then held in memory.
 */
const KEY = 'courtside-setup-answers-v1';

export interface SetupKept {
  /** "Who invited you?" has been answered: a name given, or nobody. */
  who: boolean;
  /** The question on show, by its name. */
  page: string;
  inviteCode: string;
  name: string;
  location: string;
  cityAt: { lat: number; lng: number } | null;
  system: 'NTRP' | 'UTR';
  rating: number;
  ratingText: string;
  yearsText: string;
  yearsRange?: number;
  playStyle?: PlayStyle;
  handedness?: Handedness;
  backhand?: Backhand;
  surface?: SurfacePreference;
  foundVia: FoundVia | null;
  /** They picked it (or cleared it) themselves, rather than it being guessed from how they came. */
  foundTouched: boolean;
  /** What was typed at "Which friend?" (none kept by a page from before Dec 30). */
  friendText?: string;
}

const tab = (): Storage | null => {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try { return window.sessionStorage; } catch { return null; }
};

type Mine = { me: ID; kept: SetupKept };

/** What was kept, or null when it isn't what this keeps. */
function parse(raw: string | null | undefined): Mine | null {
  try {
    const { me, kept } = JSON.parse(raw ?? 'null') as Mine;
    const words = [me, kept.page, kept.inviteCode, kept.name, kept.location, kept.ratingText, kept.yearsText];
    return words.every((w) => typeof w === 'string') && Number.isFinite(kept.rating) ? { me, kept } : null;
  } catch {
    return null;
  }
}
const read = (): Mine | null => { try { return parse(tab()?.getItem(KEY)); } catch { return null; } };

const PHONE = Platform.OS !== 'web';
/** The phone's copy: undefined until it has been read (or written) since the app opened. */
let held: Mine | null | undefined;
// One at a time, and always what is held by then: typing never piles up, and an old write never lands after a "forget".
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T,>(work: () => Promise<T>): Promise<T> => {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
};
let writing = false;
const write = () => {
  if (writing) return;
  writing = true;
  void inTurn(async () => {
    writing = false;
    try { if (held) await AsyncStorage.setItem(KEY, JSON.stringify(held)); else await AsyncStorage.removeItem(KEY); } catch { /* Refused: setup starts over. */ }
  });
};
const fromPhone = (): Promise<Mine | null> => inTurn(async () => {
  if (held !== undefined) return held;
  const raw = await AsyncStorage.getItem(KEY).catch(() => null);
  // Something may have been kept, or forgotten, while it was read: that is the newer.
  if (held === undefined) held = parse(raw);
  return held;
});

/** This account's answers so far, kept over a reload (and, on a phone, over the app closing). */
export function keepSetup(me: ID, kept: SetupKept): void {
  if (PHONE) { held = { me, kept }; write(); return; }
  try { tab()?.setItem(KEY, JSON.stringify({ me, kept })); } catch { /* A private window: a reload starts setup over. */ }
}

/** What was kept for this account; null with nothing, or another account's, which goes. A phone's first read takes a moment. */
export function readSetupKept(me: ID): SetupKept | null | Promise<SetupKept | null> {
  if (PHONE) {
    const mine = (one: Mine | null) => { if (one && one.me !== me) { forgetSetupKept(); return null; } return one?.kept ?? null; };
    return held !== undefined ? mine(held) : fromPhone().then(mine);
  }
  forgetSetupKept(me);
  return read()?.kept ?? null;
}

/** Nothing is kept any more. `but`: unless it is this account's (it has just logged in, or its page was reloaded). */
export function forgetSetupKept(but?: ID): void {
  if (PHONE) {
    if (!but) { held = null; write(); return; }
    void fromPhone().then((one) => { if (one && one.me !== but && held === one) { held = null; write(); } });
    return;
  }
  if (but && read()?.me === but) return;
  try { tab()?.removeItem(KEY); } catch { /* nothing kept */ }
}
