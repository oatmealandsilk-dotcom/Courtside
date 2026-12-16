import { useFeedAutoplay } from '@/features/motion/moveIn';
import { useReducedMotion } from '@/lib/useReducedMotion';

/*
 * Whether clips in a list of posts play by themselves for this person, on this phone (postVideos). The iPhone: yes,
 * unless the app's own motion is ever toned down again (lib/useReducedMotion, its one switch, which since Oct 5 says no
 * everywhere: the phone's Reduce Motion setting no longer stops them, as in a browser); then each shows its first frame
 * with the play mark and a tap plays it full screen. Android: no, as before. The browser's answer is clipsPlay.web.ts.
 */
export function useClipsPlay(): boolean {
  const appStill = useReducedMotion();
  const on = useFeedAutoplay();
  return on && !appStill;
}

/** A browser that will not start a silent clip by itself (clipsPlay.web.ts); never on a phone. */
export function notePlayRefused() {}
