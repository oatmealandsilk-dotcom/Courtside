import { useSyncExternalStore } from 'react';

import type { User } from '@/data/types';
import { noHomeLine } from '@/features/players/positions';
import { lookingForYou, onLooking } from '@/lib/geo';
import { useApp } from '@/store/AppContext';

/**
 * What a page that offers courts says while where you are isn't known (`unknown`: positions homeIsStandIn), else null.
 * To someone with Location on it never says to turn it on: that the phone is finding them, and once it has stopped
 * looking, that it couldn't (sweep Dec 30: "Turn on Location" stood there for as long as they waited).
 */
export function useNoHomeLine(me: Pick<User, 'location'> | null | undefined, unknown: boolean): string | null {
  const { locationEnabled } = useApp();
  const looking = useSyncExternalStore(onLooking, lookingForYou, () => false);
  return me && unknown ? noHomeLine(me, !locationEnabled ? 'off' : looking ? 'looking' : 'lost') : null;
}
