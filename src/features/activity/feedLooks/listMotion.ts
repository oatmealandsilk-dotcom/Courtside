import type { PaneMotion } from '@/components/ui/PaneScroller';

/** How often a moving list says how it moves, the fling line and the turn: PaneScroller's own MOTION_* numbers. */
const EVERY_MS = 90;
const FAST = 900;
const SLOW = 700;
const TURN = 12;

/**
 * How a list moves (PaneScroller's PaneMotion), measured from its plain scroll events, for a list PaneScroller does not
 * draw: the iPhone's Posts page (posts/PostsList) and every list in a browser (cardWatch.web). The same measure as
 * PaneScroller's, which takes it on the phone's own thread.
 */
export function createListMotion() {
  let y = 0;
  let at = 0;
  let speed = 0;
  let down = true;
  let far = 0;
  let fast = false;
  let told = 0;
  const say = (finger: boolean): PaneMotion => ({ speed, down, finger, fast });
  return {
    /** A finger (or the browser's first scroll) takes the list at `from`. */
    start(from: number, finger: boolean): PaneMotion {
      y = from;
      far = from;
      at = Date.now();
      told = at;
      speed = 0;
      fast = false;
      return say(finger);
    },
    /** The finger lifts into a coast that will come to rest at `to`, `v` points a second. */
    lift(from: number, to: number, v: number): PaneMotion {
      if (v > 0) speed = v;
      fast = speed > FAST;
      down = to > from;
      far = from;
      told = Date.now();
      return say(false);
    },
    /** The list is at `now`: how it moves when it is time to say so, else null. */
    move(now: number, finger: boolean): PaneMotion | null {
      const t = Date.now();
      const dt = t - at;
      if (dt > 0) speed = speed * 0.5 + (Math.abs(now - y) * 1000 / Math.max(dt, 4)) * 0.5;
      if (down) { if (now > far) far = now; else if (far - now > TURN) { down = false; far = now; } }
      else if (now < far) far = now;
      else if (now - far > TURN) { down = true; far = now; }
      y = now;
      at = t;
      const flying = speed > (fast ? SLOW : FAST);
      if (flying === fast && t - told < EVERY_MS) return null;
      fast = flying;
      told = t;
      return say(finger);
    },
  };
}
