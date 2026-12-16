import { useSyncExternalStore } from 'react';

import { useReducedMotion } from '@/lib/useReducedMotion';
import { POST_VIDEOS_ON } from './postVideos';

/*
 * Whether clips in a list of posts play by themselves in this browser (postVideos; the phone's answer is clipsPlay.ts).
 * Yes, for guests too, unless:
 *  - the app's own motion is toned down (lib/useReducedMotion, its one switch, which since Oct 5 says no everywhere:
 *    a computer's or phone's Reduce Motion setting no longer stops them);
 *  - the browser has been asked to save data;
 *  - it will not start even a silent clip by itself (an iPhone in Low Power Mode, a browser set to block autoplay):
 *    known only by trying (notePlayRefused). Tried once more after the next tap anywhere (some browsers only wait for
 *    one), and again when the page comes back to the front (Low Power Mode may be off by then).
 * Then each clip shows its first frame with the play mark, and a tap plays it full screen.
 */
type Link = { saveData?: boolean; addEventListener?: (type: 'change', fn: () => void) => void };
const link = typeof navigator !== 'undefined' ? (navigator as Navigator & { connection?: Link }).connection : undefined;

let refused = false;
/** A tap has already given it its second try. */
let triedAgain = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((fn) => fn());
link?.addEventListener?.('change', tell);

const allow = () => { if (!refused) return; refused = false; tell(); };
const onTap = () => { document.removeEventListener('click', onTap, true); triedAgain = true; allow(); };
const onBack = () => { if (document.hidden) return; triedAgain = false; allow(); };

/** The browser would not start a silent clip by itself. */
export function notePlayRefused() {
  if (refused) return;
  refused = true;
  if (!triedAgain) document.addEventListener('click', onTap, true);
  document.addEventListener('visibilitychange', onBack);
  tell();
}

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const read = () => POST_VIDEOS_ON && !refused && !link?.saveData;
const never = () => false;

export function useClipsPlay(): boolean {
  const on = useSyncExternalStore(subscribe, read, never);
  const appStill = useReducedMotion();
  return on && !appStill;
}
