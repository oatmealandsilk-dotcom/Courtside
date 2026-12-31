import { Platform } from 'react-native';

import type { Backhand, FoundVia, Handedness, ID, PlayStyle, SurfacePreference } from '@/data/types';

/**
 * How far setup's questions have got, and the answers so far, kept for this browser tab. A phone drops a tab left in the
 * background, and the code we email sends people out to their mail app: the tab came back as a reload, which started
 * again at "Who invited you?" with every answer gone (sweep Dec 29).
 *
 * One account's at a time, under its id: never given to another, and gone once setup is finished, the account logs out or
 * another one logs in here. The website only (the apps stay where they are in the background). Where nothing can be
 * kept (some private windows), setup starts over as it did.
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

/** Whose they are, and them; null with none, or something that isn't what this keeps. */
function read(): { me: ID; kept: SetupKept } | null {
  try {
    const { me, kept } = JSON.parse(tab()?.getItem(KEY) ?? 'null') as { me: ID; kept: SetupKept };
    const words = [me, kept.page, kept.inviteCode, kept.name, kept.location, kept.ratingText, kept.yearsText];
    return words.every((w) => typeof w === 'string') && Number.isFinite(kept.rating) ? { me, kept } : null;
  } catch {
    return null;
  }
}

/** This account's answers so far, kept over a reload. */
export function keepSetup(me: ID, kept: SetupKept): void {
  try { tab()?.setItem(KEY, JSON.stringify({ me, kept })); } catch { /* A private window: a reload starts setup over. */ }
}

/** What this tab kept for this account; null with nothing, or another account's, which goes. */
export function readSetupKept(me: ID): SetupKept | null {
  forgetSetupKept(me);
  return read()?.kept ?? null;
}

/** Nothing is kept any more. `but`: unless it is this account's (it has just logged in, or its page was reloaded). */
export function forgetSetupKept(but?: ID): void {
  if (but && read()?.me === but) return;
  try { tab()?.removeItem(KEY); } catch { /* nothing kept */ }
}
