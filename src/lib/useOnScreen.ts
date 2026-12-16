import { useEffect, useState, type RefObject } from 'react';
import { Dimensions, type View } from 'react-native';

/** Room kept clear at the top (the header) and the bottom (the tab bar): a thing under either is not in view yet. */
const TOP = 100;
const BOTTOM = 90;

/**
 * Whether a thing has come into view on a scrolling page: its place on
 * screen is asked a few times a second while `active`, and once its foot is
 * clear of the header and the tab bar it counts as seen, for good, and the
 * asking stops. For a tip that belongs to something far down a page, so it
 * waits for that thing to be seen instead of showing (and using up the
 * visit's one tip) while it is still off screen. `room`: what the thing
 * grows by once seen (a tip in the page's flow, over it): it counts only once
 * that much more is clear above the tab bar too, so what the tip points at is
 * never pushed under the bar.
 */
export function useOnScreen(ref: RefObject<View | null>, active: boolean, room = 0): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!active || seen) return undefined;
    let on = true;
    const check = () => {
      const node = ref.current;
      if (!node || typeof node.measureInWindow !== 'function') return;
      node.measureInWindow((x, y, w, h) => {
        if (!on || !h) return;
        const foot = y + h;
        const win = Dimensions.get('window');
        // Across as well as down: a thing on a section off to the side (one a swipe away) is not in view.
        if (x < -1 || x + w > win.width + 1) return;
        if (foot > TOP && foot + room < win.height - BOTTOM) setSeen(true);
      });
    };
    check();
    const timer = setInterval(check, 400);
    return () => { on = false; clearInterval(timer); };
  }, [active, seen, ref, room]);
  return seen;
}
