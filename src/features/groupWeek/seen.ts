import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ID } from '@/data/types';

/* Whether you have opened a week of your group's: the Feed's card is for one you haven't. Kept on this phone or browser. */
const key = (me: ID) => `courtside-group-week-${me}`;
let seen: string | null = null;
const listeners = new Set<() => void>();

export function groupWeekSeen(me: ID, week: string) {
  seen = `${me}:${week}`;
  listeners.forEach((l) => l());
  void AsyncStorage.setItem(key(me), week).catch(() => undefined);
}

export const seenHere = (me: ID, week: string) => seen === `${me}:${week}`;
export const onSeen = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** (Storage that can't be read says yes: a card that never goes away is worse than one missed.) */
export const readSeen = (me: ID, week: string) => AsyncStorage.getItem(key(me)).then((v) => v === week, () => true);
