import { Platform } from 'react-native';

import { readSnapshot, snapshotFailedBefore } from '@/data/snapshot';
import { listSavedAccounts } from '@/features/accounts/savedAccounts';
import { storedLoginId } from '@/lib/supabase';

/*
 * What the phone app reads from the phone before it can open on last time's copy: whose login is kept, the saved
 * accounts, and that account's copy. Asked for here, all together, as the app's code starts loading (app/_layout.tsx
 * brings this file in second, before the rest), so the phone fetches them while the code still loads (Dec 30). They used
 * to be asked for one after another, and only once the letters were in, then the theme, then the app's state was drawn:
 * four waits in a row, with the loading screen up for each.
 *
 * Only reads, and only for the first time the app's state starts (`takeOpeningReads`): started again later (Try again on
 * a page that broke), it reads afresh, so an answer from the opening is never taken for the present. The website reads
 * its own storage at once and has no use for this.
 */
type Copy = { id: string; failed: boolean; copy: Awaited<ReturnType<typeof readSnapshot>> };
export interface OpeningReads {
  /** The account whose login this phone keeps (storedLoginId). */
  login: Promise<string | null>;
  accounts: ReturnType<typeof listSavedAccounts>;
  /** That account's saved copy, and whether the last open on it got through. */
  copy: Promise<Copy | null>;
}

/** An account's saved copy, and whether the last open on it got through: read together. */
export const readCopyOf = (id: string): Promise<Copy> =>
  Promise.all([snapshotFailedBefore(id), readSnapshot(id)]).then(([failed, copy]) => ({ id, failed, copy }));

function begin(): OpeningReads {
  const login = storedLoginId();
  return { login, accounts: listSavedAccounts(), copy: login.then((id) => (id ? readCopyOf(id) : null)).catch(() => null) };
}

/** Older than this they are no opening's any more (an app started out of sight, say, and only looked at later). */
const FRESH_MS = 10_000;
const begunAt = Date.now();
let opening: OpeningReads | null = Platform.OS === 'web' ? null : begin();

/** Whose login is kept, as this open began (null: asked too late, or on the website). For the theme, read before the app's state starts. */
export const openingLogin = (): Promise<string | null> | null => opening?.login ?? null;

/** The reads above, once. Null after that, when they are old, and on the website. */
export function takeOpeningReads(): OpeningReads | null {
  const was = Date.now() - begunAt < FRESH_MS ? opening : null;
  opening = null;
  return was;
}
