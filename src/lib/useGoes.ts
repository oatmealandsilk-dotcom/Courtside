import { startTransition, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useNavigation } from 'expo-router';

/**
 * On a phone, how long after the slide has begun the second go is built: the slide plays on by itself by then, so
 * building behind it does not hold it, and it is there well before the page lands.
 */
const SLIDING_MS = 60;
/** In case the slide never says it has begun (opened without one, or the event lost): built anyway. */
const FALLBACK_MS = 300;

/** Runs `fn` once what has just been drawn is on screen. Returns what calls it off. */
function afterPaint(fn: () => void): () => void {
  let beat: ReturnType<typeof setTimeout> | undefined;
  let done = false;
  const run = () => { if (done) return; done = true; clearTimeout(late); fn(); };
  const frame = requestAnimationFrame(() => { beat = setTimeout(run, 0); });
  // A browser tab out of sight draws no frames.
  const late = setTimeout(run, FALLBACK_MS);
  return () => { done = true; cancelAnimationFrame(frame); clearTimeout(late); if (beat) clearTimeout(beat); };
}

/**
 * A page opens in goes (Dec 30, owner: "Imagine your making it as smooth as instagrams"). Nothing can show until all of
 * the first go is built, so that one carries only the page's top: the header, the first rows, the message box. The rest
 * comes just after it is on screen, one go at a time. Built in one go, a chat or Notifications held the tap that opened
 * it for half a second on a mid-range phone, with nothing moving.
 *
 * Returns how many of the later goes are built: 0 with the page, then 1, 2 … `goes`. The next one fills the first screen,
 * so it comes at once: keep it small. The ones after it are out of sight, so they are background work: whatever is tapped
 * or typed goes first, and so does all else the app is redrawing. `below`: even the next one is out of sight.
 * (In sight, it must not be background work: React draws all of that together, and a chat's messages waited for the
 * whole app to take in that the chat had been read.)
 *
 * `lean` false: all of them with the page (one that opens at something further down, say). Leaving before they are
 * built, they never are. What waits must leave nothing to jump: only things below what is there, or that take no room.
 */
export function useGoes(goes = 1, lean = true, below = false): number {
  const navigation = useNavigation();
  const [built, setBuilt] = useState(lean ? 0 : goes);
  const all = built >= goes;
  useEffect(() => {
    if (all) return undefined;
    const next = () => setBuilt((n) => n + 1);
    const build = below || built > 0 ? () => startTransition(next) : next;
    if (Platform.OS === 'web' || built > 0) return afterPaint(build);
    let done = false;
    let beat: ReturnType<typeof setTimeout> | undefined;
    const once = () => { if (done) return; done = true; build(); };
    const fallback = setTimeout(once, FALLBACK_MS);
    const events = navigation as unknown as { addListener?: (name: string, fn: (e?: { data?: { closing?: boolean } }) => void) => () => void };
    const stop = events.addListener?.('transitionStart', (e) => {
      if (e?.data?.closing) { done = true; clearTimeout(fallback); if (beat) clearTimeout(beat); return; }
      if (!beat) beat = setTimeout(once, SLIDING_MS);
    });
    return () => { done = true; clearTimeout(fallback); if (beat) clearTimeout(beat); stop?.(); };
  }, [navigation, built, all, below]);
  return all ? goes : built;
}
