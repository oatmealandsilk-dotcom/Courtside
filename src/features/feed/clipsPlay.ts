import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { useFeedAutoplay } from '@/features/motion/moveIn';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { POST_VIDEOS_ON } from './postVideos';

/*
 * Whether clips in a list of posts play by themselves for this person, on this phone (postVideos). The iPhone: yes,
 * unless Reduce Motion is on in the phone's settings (or the app's own motion is ever toned down again:
 * lib/useReducedMotion); then each shows its first frame with the play mark and a tap plays it full screen. Android: no,
 * as before. The browser's answer is clipsPlay.web.ts.
 */
let still = false;
const listeners = new Set<() => void>();
const setStill = (on: boolean) => { if (still === on) return; still = on; listeners.forEach((fn) => fn()); };
if (POST_VIDEOS_ON && Platform.OS === 'ios') {
  // Asked as the app starts, before any list is drawn, and heard as it changes.
  AccessibilityInfo.isReduceMotionEnabled().then(setStill, () => undefined);
  AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
}
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const read = () => still;

export function useClipsPlay(): boolean {
  const phoneStill = useSyncExternalStore(subscribe, read, read);
  const appStill = useReducedMotion();
  const on = useFeedAutoplay();
  return on && !phoneStill && !appStill;
}

/** A browser that will not start a silent clip by itself (clipsPlay.web.ts); never on a phone. */
export function notePlayRefused() {}
