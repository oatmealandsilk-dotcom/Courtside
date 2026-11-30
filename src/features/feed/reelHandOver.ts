/**
 * The clips a reel opened from a card shows (that clip first, then the feed's clips below it), handed over in memory
 * at the tap rather than in the reel's address: the card's link stays the same object for its whole life (only the
 * clip it starts on is in it), so a like or a page arriving never draws the feed's cards again (features/motion/moveIn,
 * a clip card's Link). Taken once by the reel (app/reel.tsx); one left untaken a while is dropped.
 */
const HOLD_MS = 10_000;
let handed: { start: string; ids: string[]; at: number } | null = null;

/** At the tap: the reel about to open on `start` shows `ids`. */
export function handReelIds(start: string, ids: string[]) {
  handed = { start, ids, at: Date.now() };
}

/** The reel opening on `start`: the clips handed for it, once (null: none, or too old). */
export function takeReelIds(start: string | undefined): string[] | null {
  const h = handed;
  handed = null;
  if (!h || !start || h.start !== start || Date.now() - h.at > HOLD_MS) return null;
  return h.ids;
}
