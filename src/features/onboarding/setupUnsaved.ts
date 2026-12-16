import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ID, PlayerProfile } from '@/data/types';

/**
 * Setup's answers that the server has not taken yet, kept on this device for the account until it has (sweep Dec 15).
 * Only the save that sets an account up (it carries `onboardedAt`): if it failed and its "Couldn't save your profile"
 * note was put away, it was let go, and the next open found the server saying "not set up" and ran setup again. Now
 * the answers stay here: laid over the server's "not set up" as the account loads, so setup is not asked again, and
 * sent again, quietly, as the app opens and each time it comes back to the front, until the server has them (store/
 * AppContext). Any other change to the profile is let go as before. Nothing of it stays once the account leaves the
 * device (logging out, deleted), as the saved copy of the app does not (snapshot).
 */
const key = (me: ID) => `courtside-setup-unsaved-v1:${me}`;

// One after another, so a "forget" for a save that landed quickly never runs before the "keep" that went ahead of it.
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T,>(work: () => Promise<T>): Promise<T> => {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
};

/** Keeps setup's answers for this account until the server has them. */
export function keepSetupUnsaved(me: ID, patch: Partial<PlayerProfile>): Promise<void> {
  if (!patch.onboardedAt) return Promise.resolve();
  return inTurn(async () => {
    try { await AsyncStorage.setItem(key(me), JSON.stringify(patch)); } catch { /* A device that refuses storage keeps today's way. */ }
  });
}

/** Setup's answers this device is still holding for the account, or null. */
export function readSetupUnsaved(me: ID): Promise<Partial<PlayerProfile> | null> {
  return inTurn(async () => {
    try {
      const raw = await AsyncStorage.getItem(key(me));
      const patch = raw ? (JSON.parse(raw) as Partial<PlayerProfile> | null) : null;
      return patch && typeof patch === 'object' && typeof patch.onboardedAt === 'string' ? patch : null;
    } catch {
      return null;
    }
  });
}

/** The server has them (or the account has left this device): nothing is held any more. */
export function forgetSetupUnsaved(me: ID): Promise<void> {
  return inTurn(async () => {
    try { await AsyncStorage.removeItem(key(me)); } catch { /* best effort */ }
  });
}
