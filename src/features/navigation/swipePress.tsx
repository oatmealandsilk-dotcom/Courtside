import React, { createContext, useCallback, useContext, useEffect, useRef } from 'react';
import { Platform, type GestureResponderEvent } from 'react-native';

import { tapFastOn, usePressV2 } from '@/features/navigation/pressV2';
import { isPageDragging, subscribePageDragging } from '@/features/navigation/swipeLock';
import { tapMark } from '@/features/navigation/tapTiming';

/**
 * A press inside a page that swipes sideways (the tab row, a section pager,
 * a browser's swipe surface) waits a beat before it shows its pressed look,
 * the way iPhone's own scrolling lists do (UIScrollView's delaysContentTouches).
 *
 * Why (Oct 23, owner: "if I'm swiping sideways the box still goes down for
 * animation, this is no good"): a press used to show its look the instant the
 * finger landed, and the sideways swipe only takes the finger 8 to 14 points
 * later. On iPhone the press then kept its look for at least 130 ms more
 * (React Native holds every press look that long, even one the swipe cancels),
 * so the card under the finger visibly shrank while the page slid away.
 *
 * Now, inside a swipeable area:
 *   - the look waits PRESS_LOOK_DELAY. A swipe (or a scroll) takes the finger
 *     well inside that, the press is cancelled before it ever showed, and the
 *     card never moves. A finger already on the move (past MOVE_SLOP) by the
 *     time the wait is up never shows it either, however slowly it drags;
 *   - a quick tap still flashes its look (shown on release, held FLASH_MS)
 *     and fires exactly as before;
 *   - a finger that rests longer and then swipes shows the look, and it is
 *     dropped in the very moment the page swipe starts, not 130 ms later
 *     (with the quicker feel, pressV2, already once the finger has moved
 *     MOVE_SLOP, before the page swipe starts).
 * Everywhere else (pushed pages, sheets, a desktop browser) nothing changes; a
 * sheet opened from a tab says so with <SwipeArea on={false}>, and so does the
 * clip handle (StatsPill), which keeps its own press.
 */
/** The Oct 23 wait: what everyone has, and what an admin's drifting finger still gets (DRIFT_LOOK_DELAY). */
export const PRESS_LOOK_DELAY = 120;
/**
 * The quicker press feel (pressV2: admins first, everyone once PRESS_V2_FOR_EVERYONE is on).
 * 80 ms, down from 120 (Oct 24, owner: "Buttons need to be way more responsive. They are way to
 * delayed when I click them"). A finger resting on a button stays down about 80 to 120 ms, so at
 * 120 ms almost every tap showed nothing until it lifted, and on a tap that opens a page the look
 * then came with the new page. At 80 a normal tap shows its look while the finger is still down.
 * Only for a finger that is resting, though (iPhone's own scrolling lists wait about 150 ms):
 *   - a finger that has moved MOVE_SLOP (8 pt) by then never shows the look;
 *   - a finger that has drifted more than STILL_SLOP but not 8 pt is how a slow swipe or scroll
 *     starts (a finger speeds up from rest, so 80 ms in it has often gone only a few points): it
 *     keeps the Oct 23 wait, DRIFT_LOOK_DELAY, and shows nothing if it passes 8 pt in that time.
 *     Released first, it is a tap and flashes its look as before;
 *   - and any look already on is dropped the moment the finger passes 8 pt (pressMove), before the
 *     tab row (14 pt) or a section row (11 pt) can take the finger and move the page, so a card is
 *     never seen down while the page slides (the Oct 23 rule).
 */
export const PRESS_LOOK_DELAY_V2 = 80;
/** How far a finger may have drifted by PRESS_LOOK_DELAY_V2 and still count as resting on the button. */
const STILL_SLOP = 4;
/** The wait (from touch-down) for a finger that has drifted past STILL_SLOP: the Oct 23 wait. */
const DRIFT_LOOK_DELAY = PRESS_LOOK_DELAY;
/**
 * How far a finger may drift before the press counts as the start of a swipe or a scroll. A thumb
 * tap rolls 4 to 8 points and still gets its look; 8 is still under every sideways swipe's take-over
 * distance (8 to 14 points, gestureClaim) and an iPhone scroll's (about 10).
 */
const MOVE_SLOP = 8;
/** The shortest a quick tap's look is shown for, so it reads as a flash rather than nothing. */
const FLASH_MS = 100;
/** The phone's usual hold for a long press, start to finish, as Pressable had it before any delay. */
const NATIVE_LONG_PRESS = 500;
/** react-native-web: its own long-press wait and the press delay it adds to every touch. */
const WEB_LONG_PRESS = 450;
const WEB_PRESS_DELAY = 50;

const SwipeAreaContext = createContext(false);

/** Where a touch is on the page: a phone's touch event and react-native-web's alike. */
type Point = { pageX?: number; pageY?: number };
const pointOf = (e: GestureResponderEvent): { x: number; y: number } | null => {
  const n = e.nativeEvent as unknown as Point & { touches?: ArrayLike<Point>; changedTouches?: ArrayLike<Point> };
  const t = n.touches?.[0] ?? n.changedTouches?.[0] ?? n;
  return typeof t.pageX === 'number' && typeof t.pageY === 'number' ? { x: t.pageX, y: t.pageY } : null;
};

/** Marks everything inside as being on a page that swipes sideways (while `on`). */
export function SwipeArea({ on = true, children }: { on?: boolean; children: React.ReactNode }) {
  return <SwipeAreaContext.Provider value={on}>{children}</SwipeAreaContext.Provider>;
}

export const useInSwipeArea = () => useContext(SwipeAreaContext);

/**
 * A browser's swipe surface has no page-dragging flag of its own (it ends the
 * press through react-native-web's responder system): it calls this the
 * moment it takes the finger, so a look already showing goes with it.
 */
const dropListeners = new Set<() => void>();
export const dropPressLooks = () => { dropListeners.forEach((fn) => fn()); };

/**
 * The Pressable props that hold a press back by PRESS_LOOK_DELAY (PRESS_LOOK_DELAY_V2 with `quick`), with the
 * long-press wait shortened by the same amount so a hold still takes as long
 * as it did. React Native calls the delay `unstable_pressDelay`,
 * react-native-web calls it `delayPressIn`.
 */
export function pressDelayProps(delayLongPress: number | undefined, quick = false): { delayLongPress?: number } {
  const wait = quick ? PRESS_LOOK_DELAY_V2 : PRESS_LOOK_DELAY;
  if (Platform.OS === 'web') {
    const total = (delayLongPress ?? WEB_LONG_PRESS) + WEB_PRESS_DELAY;
    return { delayPressIn: wait, delayLongPress: Math.max(10, total - wait) } as { delayLongPress?: number };
  }
  // Left unset, React Native already takes the delay off its own 500 ms default.
  return { unstable_pressDelay: wait, delayLongPress: delayLongPress === undefined ? undefined : Math.max(10, delayLongPress - wait) } as { delayLongPress?: number };
}

/**
 * Drives a press look (`look(true)` to show it, `look(false)` to let it go)
 * for a press that may sit inside a swipeable area. Wire `pressIn` / `pressOut`
 * to the Pressable's onPressIn / onPressOut, `touchStart` / `pressMove` to its
 * onTouchStart / onPressMove, and spread `delay` onto it.
 * Outside a swipeable area (or with `enabled` false) the look follows the
 * finger exactly as a plain Pressable's does, and `delay` is undefined.
 */
export function useSwipePressLook(look: (on: boolean) => void, { enabled = true, delayLongPress }: { enabled?: boolean; delayLongPress?: number } = {}) {
  const inSwipe = useContext(SwipeAreaContext) && enabled;
  // The quicker feel (pressV2): the 80 ms look for a resting finger, the drifting finger's wait and
  // the drop at MOVE_SLOP. Off, every press here behaves exactly as it did before Oct 24.
  const quick = usePressV2();
  const lookRef = useRef(look);
  lookRef.current = look;
  // When the look went on (0 while it is off), and a quick tap's pending hide.
  const shownAt = useRef(0);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Where and when this finger came down, the furthest it has drifted since, and whether it has
  // moved off like a swipe or a scroll.
  const start = useRef<{ x: number; y: number } | null>(null);
  const downAt = useRef(0);
  const drift = useRef(0);
  const moved = useRef(false);
  // A drifting finger's look, waiting for DRIFT_LOOK_DELAY.
  const later = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearHide = () => { if (hide.current) { clearTimeout(hide.current); hide.current = null; } };
  const clearLater = () => { if (later.current) { clearTimeout(later.current); later.current = null; } };
  const drop = useCallback(() => {
    clearHide();
    clearLater();
    if (!shownAt.current) return;
    shownAt.current = 0;
    lookRef.current(false);
  }, []);
  useEffect(() => {
    if (!inSwipe) return;
    dropListeners.add(drop);
    const unsubscribe = subscribePageDragging(() => { if (isPageDragging()) drop(); });
    return () => { dropListeners.delete(drop); unsubscribe(); };
  }, [inSwipe, drop]);
  useEffect(() => () => { clearHide(); clearLater(); }, []);
  // Leaving a swipeable area mid-press (a phone turned, a browser resized, a swipe surface switched
  // off) takes any look on show with it, so it can never come back stuck on.
  useEffect(() => { if (!inSwipe) drop(); }, [inSwipe, drop]);

  const touchStart = (e: GestureResponderEvent) => {
    if (!inSwipe) return;
    start.current = pointOf(e);
    downAt.current = Date.now();
    drift.current = 0;
    moved.current = false;
    clearLater();
  };
  const pressMove = (e: GestureResponderEvent) => {
    if (!inSwipe || moved.current || !start.current) return;
    const at = pointOf(e);
    if (!at) return;
    const far = Math.hypot(at.x - start.current.x, at.y - start.current.y);
    if (far > drift.current) drift.current = far;
    if (far <= MOVE_SLOP) return;
    moved.current = true;
    if (!quick) return;
    // A look already on goes now: the finger is swiping or scrolling, and this is before any page
    // or list can take it, so the card is back up before anything moves (it used to stay down
    // until React Native let the press go, up to 130 ms into a scroll).
    drop();
  };
  const show = () => {
    clearLater();
    // The page is already sliding under this finger, or the finger is on its way: no look at all.
    if (isPageDragging() || moved.current) return;
    clearHide();
    shownAt.current = Date.now();
    // The simulator's tap timing (tapTiming): when the look was asked for. Nothing outside the proof build.
    tapMark('look');
    lookRef.current(true);
  };
  const pressIn = () => {
    if (!inSwipe) { tapMark('look'); lookRef.current(true); return; }
    if (isPageDragging() || moved.current) return;
    // Drifting, not resting: it may be a slow swipe or scroll starting, so it waits the Oct 23 wait.
    const left = DRIFT_LOOK_DELAY - (Date.now() - downAt.current);
    if (quick && drift.current > STILL_SLOP && downAt.current && left > 0) {
      clearLater();
      later.current = setTimeout(show, left);
      return;
    }
    show();
  };
  const pressOut = () => {
    if (!inSwipe) { lookRef.current(false); return; }
    // Let go while a drifting finger's look was still waiting: a tap after all, so it flashes now.
    if (later.current) show();
    if (!shownAt.current) return;
    // A quick tap's look went on in this same moment: hold it for a flash.
    const left = FLASH_MS - (Date.now() - shownAt.current);
    clearHide();
    if (left > 0) hide.current = setTimeout(() => { hide.current = null; drop(); }, left);
    else drop();
  };
  /**
   * Taps answering sooner (pressV2's TAP_FAST: admins first), the phone only: wraps the button's own action so a quick
   * tap's look is on screen before what the tap opens is built (Nov 4, owner: "EVERY FUCKING THING TAKES WAY TOO LONG TO
   * RESPOND"). React Native runs a quick tap's press-in and its action in one go as the finger lifts, and the phone puts
   * the app's changes on screen only once that go is over: a card's look (a React redraw, SwipePressable's `pressed`) then
   * came in the same frame as the new page, 0.1 to 0.45 s after the lift. Now:
   *   - a drifting finger's look still waiting (DRIFT_LOOK_DELAY) is shown at the lift, not 130 ms later with pressOut;
   *   - with `waitForLook`, a look asked for in this same lift is put on screen first and the action runs a frame later
   *     (the page then starts building a few ms later, and the look is not held up by it).
   * Outside a swipeable area, off, or in a browser: the action itself, exactly as before.
   */
  const wrapPress = <A extends unknown[]>(fn: ((...args: A) => void) | null | undefined, waitForLook = false): ((...args: A) => void) | undefined => {
    if (!fn) return undefined;
    if (!inSwipe || Platform.OS === 'web') return fn;
    return (...args: A) => {
      if (!tapFastOn()) { fn(...args); return; }
      if (later.current) show();
      if (waitForLook && shownAt.current && Date.now() - shownAt.current < LOOK_FIRST_MS) {
        setTimeout(() => { afterLook = true; try { fn(...args); } finally { afterLook = false; } }, 0);
        return;
      }
      fn(...args);
    };
  };
  return { inSwipe, touchStart, pressMove, pressIn, pressOut, wrapPress, delay: inSwipe ? pressDelayProps(delayLongPress, quick) : AT_ONCE ? atOnce(delayLongPress) : undefined };
}
/**
 * Anywhere else in a browser: the look on the touch itself, as on a phone. react-native-web waits 50 ms before a finger
 * counts as pressing, which on a quick tap was most of the time the button had to answer in. A hold still takes as long as it did.
 */
const AT_ONCE = Platform.OS === 'web';
const atOnce = (delayLongPress: number | undefined) => ({ delayPressIn: 0, delayLongPress: (delayLongPress ?? WEB_LONG_PRESS) + WEB_PRESS_DELAY }) as { delayLongPress?: number };
/** A look asked for this recently (ms) is taken as asked for in the same lift as the action (wrapPress). */
const LOOK_FIRST_MS = 34;
let afterLook = false;
/**
 * True while an action wrapPress held back for its look runs: the look is already on screen, so an action that would
 * hold itself back for the same reason (a Discussion card, QuestionCard) need not wait a second time.
 */
export const pressWaitedForLook = () => afterLook;
