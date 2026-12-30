import type { PlayerProfile } from '@/data/types';

/**
 * What goes back on your page when a change to your Tennis profile did not save (store/AppContext, savePlayerProfile): a
 * goal the server never had stood on the Goals page as if it had saved, and went without a word at the next full load
 * (sweep Dec 29).
 */
type Parts = Partial<PlayerProfile>;
type Part = keyof PlayerProfile;
/** The number, its scale and what stands on its check only make sense together. */
const RATING: Part[] = ['rating', 'skillSystem', 'ratingClaim', 'ratingCheck', 'ratingUnverified', 'ratingVerified', 'ratingApproved'];
const partsOf = (patch: Parts) => Object.keys(patch) as Part[];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What the server was last known to have of each part in a change (`patch`): what the page said before it (`before`). Where
 * that was itself a change not saved yet (`was`), what the server had before that one, so several that fail in a row all
 * end at what the server has.
 */
export function serverHad(patch: Parts, before: Parts, was?: { patch: Parts; had: Parts } | null): Parts {
  const mine = partsOf(patch).filter((k) => !(was && k in was.patch && same(before[k], was.patch[k])));
  return { ...was?.had, ...Object.fromEntries(mine.map((k) => [k, before[k]])) };
}

/** The parts to put back, as the server has them (`had`): only where the page still says what was sent. Anything else there is newer, and stays. */
export function partsToPutBack(now: Parts, patch: Parts, had: Parts): Parts {
  const newer = (k: Part) => !same(now[k], patch[k]);
  const newerRating = partsOf(patch).some((k) => RATING.includes(k) && newer(k));
  return Object.fromEntries(partsOf(patch).filter((k) => !(RATING.includes(k) ? newerRating : newer(k))).map((k) => [k, had[k]]));
}
