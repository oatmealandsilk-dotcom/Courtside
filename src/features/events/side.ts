import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import type { ID } from '@/data/types';

export type Side = 'join' | 'run';
const keyOf = (me: ID | null) => `courtside.events-side.v1.${me ?? 'guest'}`;
const atOnce = (me: ID | null): Side => { try { return Platform.OS === 'web' && window.localStorage.getItem(keyOf(me)) === 'run' ? 'run' : 'join'; } catch { return 'join'; } };

/** Join or Run: the one you were on last, kept on this phone, so someone who runs things opens on them. */
export function useSide(me: ID | null): [Side, (to: Side) => void] {
  const [kept, setKept] = useState(() => ({ me, side: atOnce(me) }));
  useEffect(() => {
    let here = true;
    if (Platform.OS === 'web') setKept((was) => (was.me === me ? was : { me, side: atOnce(me) }));
    // (A tap made before the phone's store answered wins.)
    else void AsyncStorage.getItem(keyOf(me)).then((raw) => { if (here) setKept((was) => (was.me === me && was.side === 'run' ? was : { me, side: raw === 'run' ? 'run' : 'join' })); }, () => undefined);
    return () => { here = false; };
  }, [me]);
  return [kept.me === me ? kept.side : 'join', (side) => { setKept({ me, side }); void AsyncStorage.setItem(keyOf(me), side).catch(() => undefined); }];
}
