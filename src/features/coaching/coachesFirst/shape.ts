import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import type { ID } from '@/data/types';

/**
 * Which parts the Coaching tab had the last time it was filled in, kept on this phone per account, so the places it
 * shows while loading (./Places) are the places those parts come to and nothing moves.
 */
export interface Shape {
  /** "Ask your first question" over the box. */
  first: boolean;
  /** A row over the coaches: the studio, the coach inbox, an application on its way. */
  top: boolean;
  /** There are coaches. */
  faces: boolean;
  /** The AI coach is on. */
  ai: boolean;
}
/** Nothing kept yet, a first open: someone who has never asked. */
const NEW: Shape = { first: true, top: false, faces: true, ai: false };

const keyOf = (me: ID | null) => `courtside.coaching-shape.v1.${me ?? 'guest'}`;
const read = (raw: string | null): Shape => { try { return raw ? { ...NEW, ...(JSON.parse(raw) as Partial<Shape>) } : NEW; } catch { return NEW; } };
/** A browser's store answers at once, so a reload starts from the right places; a phone's a moment later. */
const atOnce = (me: ID | null): Shape => { try { return Platform.OS === 'web' ? read(window.localStorage.getItem(keyOf(me))) : NEW; } catch { return NEW; } };

/** The shape kept for this account. `now`: the tab as it is filled in, kept for next time (null while it is not). */
export function useShape(me: ID | null, now: Shape | null): Shape {
  const [kept, setKept] = useState(() => ({ me, shape: atOnce(me) }));
  useEffect(() => {
    let here = true;
    if (Platform.OS === 'web') setKept((was) => (was.me === me ? was : { me, shape: atOnce(me) }));
    else void AsyncStorage.getItem(keyOf(me)).then((raw) => { if (here) setKept({ me, shape: read(raw) }); }, () => undefined);
    return () => { here = false; };
  }, [me]);
  const line = now && JSON.stringify(now);
  useEffect(() => { if (line) void AsyncStorage.setItem(keyOf(me), line).catch(() => undefined); }, [me, line]);
  return kept.me === me ? kept.shape : NEW;
}
