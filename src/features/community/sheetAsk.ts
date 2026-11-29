import type { SheetRests } from './tallMap';

/*
 * Community as one page (communityMapLook's DISCOVER): another page asks Community's sheet to a rest before going there
 * ("Posted — tap to see it" on a session without a photo: the activity, the sheet full). Kept until Community takes it,
 * since it may be asked before Community has its rests.
 */
type Rest = keyof SheetRests;
let asked: Rest | null = null;
const listeners = new Set<(rest: Rest) => void>();

export function askSheet(rest: Rest) {
  asked = rest;
  listeners.forEach((fn) => fn(rest));
}

/** Community listens while its sheet is up; an ask made before is heard at once. Taken: it never comes back. */
export function subscribeSheetAsk(fn: (rest: Rest) => void): () => void {
  listeners.add(fn);
  if (asked) fn(asked);
  return () => { listeners.delete(fn); };
}

export function takeSheetAsk() { asked = null; }
