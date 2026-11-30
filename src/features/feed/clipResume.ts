/**
 * The feed's rule for coming back to a clip, the way Instagram's Reels do it:
 * swipe away and straight back (about a second) and it carries on where it
 * was; come back any later and it starts over from the part its author kept.
 * It was 5 seconds; the owner wanted Instagram's feel, where only an instant
 * change of mind resumes (Oct 1).
 *
 * The spot is kept here, by clip, rather than inside one player. The feed
 * keeps only the page behind built, and a re-deal rebuilds every page, so the
 * clip you come straight back to can have a brand-new player: it still knows
 * where you were.
 *
 * A page pushed over the feed, another tab, or the app going to the
 * background is not a swipe. The players hold their own place for those and
 * carry on from it however long it took (see ClipVideo and ClipPlayback.web).
 */
export const RESUME_WINDOW_MS = 1000;

const spots = new Map<string, { time: number; at: number; within: number }>();

/**
 * The clip was swiped away `time` seconds in. `within`: how long the spot holds (RESUME_WINDOW_MS, the swipe rule);
 * a clip card playing in a feed, tapped, keeps its moment a little longer for the reel it opens (CARRY_MS), which may
 * take a moment to build.
 */
export function noteLeft(uri: string, time: number, within = RESUME_WINDOW_MS) {
  spots.set(uri, { time, at: Date.now(), within });
}

/** How long a clip card's moment waits for the reel it was tapped into (ActivitiesList, a card playing by itself). */
export const CARRY_MS = 5000;

/**
 * Where to pick the clip up if it was swiped away recently enough, or null to
 * start it over. The spot is used up either way. `cameBack` is when the clip
 * came back on screen: a player that had to load first still counts from
 * then, not from the moment it was ready.
 */
export function takeLeft(uri: string, cameBack = Date.now()): number | null {
  const now = Date.now();
  const spot = spots.get(uri);
  spots.delete(uri);
  // Spots too old to matter are dropped as we go, so this never grows with the feed.
  for (const [key, old] of spots) if (now - old.at > old.within) spots.delete(key);
  return spot && cameBack - spot.at <= spot.within ? spot.time : null;
}

/**
 * The spot `takeLeft` would give back for a clip that came on screen at
 * `cameBack`, without using it up: a player built while its clip is already
 * on screen loads from there rather than from the start, so there is no
 * second wait when it jumps.
 */
export function peekLeft(uri: string, cameBack = Date.now()): number | null {
  const spot = spots.get(uri);
  return spot && cameBack - spot.at <= spot.within ? spot.time : null;
}

/** The clip carried on from where it stood (it had been paused or covered): an older spot no longer applies. */
export function forgetLeft(uri: string) {
  spots.delete(uri);
}
