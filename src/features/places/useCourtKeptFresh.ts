import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useNavigation } from 'expo-router/build/react-navigation/core/useNavigation';

import { useActions } from '@/store/AppContext';

/** As often as a map left open asks (lightUp's REFRESH_MS). */
const EVERY_MS = 3 * 60_000;
/** Back in the app sooner than this after the last ask: nothing is asked. */
const SOON_MS = 30_000;

/**
 * Who is playing at a court and how it is right now, asked again while its page, or its card on the map, stays open: every
 * few minutes and on coming back to the app, as the map asks for its lit courts. They asked once, as they opened, and went
 * on saying "Ben on court now" long after Ben had left (sweep Dec 29). Only while that page is the one in front; the first
 * ask is its own (loadCourtInfo). An answer that says the same draws nothing again (loadCourtsNow).
 */
export function useCourtKeptFresh(courtId: string | undefined): void {
  const navigation = useNavigation();
  const { loadCourtsNow } = useActions();
  useEffect(() => {
    if (!courtId) return undefined;
    let asked = Date.now();
    const ask = (after: number) => {
      if (Date.now() - asked < after || AppState.currentState !== 'active' || !navigation.isFocused()) return;
      asked = Date.now();
      void loadCourtsNow([courtId]).catch(() => undefined);
    };
    const timer = setInterval(() => ask(0), EVERY_MS);
    const heard = AppState.addEventListener('change', (state) => { if (state === 'active') ask(SOON_MS); });
    // Back on this page from one opened over it: at once when its turn passed meanwhile.
    const uncovered = navigation.addListener('focus', () => ask(EVERY_MS));
    return () => { clearInterval(timer); heard.remove(); uncovered(); };
  }, [courtId, loadCourtsNow, navigation]);
}
