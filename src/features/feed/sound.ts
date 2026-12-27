import { useCallback, useSyncExternalStore } from 'react';

/**
 * Sound on or off, for every clip at once, the way TikTok and Reels do it:
 * mute one clip at the club and the next one stays quiet too, until you
 * turn the sound back on. It lasts for the session, not forever.
 */
let muted = false;
/**
 * Whether the person has used the switch yet (a speaker button, a volume button). Until then a video playing by itself in
 * a list of posts is silent, as Instagram's are (owner, Dec 26: "Videos should auto play with volume feature like
 * instagram"); a clip opened full screen has its sound from the start, as before.
 */
let chosen = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const read = () => muted;
const readCard = () => muted || !chosen;

export function setSoundMuted(next: boolean | ((current: boolean) => boolean)) {
  const value = typeof next === 'function' ? next(muted) : next;
  if (value === muted && chosen) return;
  muted = value;
  chosen = true;
  listeners.forEach((listener) => listener());
}

/** [muted, setMuted], shared by every video player in the app. */
export function useSoundMuted(): [boolean, (next: boolean | ((current: boolean) => boolean)) => void] {
  const value = useSyncExternalStore(subscribe, read, read);
  const set = useCallback((next: boolean | ((current: boolean) => boolean)) => setSoundMuted(next), []);
  return [value, set];
}

/** The same switch as a video playing by itself in a list of posts has it: off until it has been used once. */
export function useCardSoundMuted(): [boolean, (next: boolean | ((current: boolean) => boolean)) => void] {
  const value = useSyncExternalStore(subscribe, readCard, readCard);
  // (What a card shows is what a tap on it turns round: still silent by default, it goes on.)
  const set = useCallback((next: boolean | ((current: boolean) => boolean)) => setSoundMuted(typeof next === 'function' ? next(readCard()) : next), []);
  return [value, set];
}
