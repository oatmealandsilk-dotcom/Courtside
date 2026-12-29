import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View, type AccessibilityActionEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing, cancelAnimation, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { tick } from '@/lib/haptics';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, pageIsDark, radius, spacing, typography, withAlpha } from '@/theme';

import { COAST, give, onDrum, planRoll, rollAt, rowUnder, ungive } from './wheelRoll';

/**
 * A birthday picked on a wheel, like the phone's own date picker (Oct 17,
 * owner: "Make the UI of the what's your birthday ... a lot better"). Three
 * columns, month, day and year, each one dragged or flicked and settling on
 * a row in the band across the middle, with a click per row on a phone.
 * Built here rather than taken from a package: the app updates over the air,
 * so it cannot add the phone's own picker. Each column is a slider to
 * VoiceOver (swipe up or down to change it); on the website a mouse wheel,
 * a drag, a click on a row and the arrow keys all move it.
 *
 * It is a drum, like Apple's (Dec 29): the rows turn away and close up towards the top and bottom,
 * and the band is a window onto it, so a figure is grey outside, large and dark inside, and changes
 * exactly at the band's edge as it rolls through. How it coasts and stops is in wheelRoll.ts.
 *
 * Nothing is picked until the person picks it (Oct 17 review: a wheel that
 * opened on a date 20 years ago, ready after one flick, was a grown-up's
 * birthday filled in for them). An untouched column opens with its numbers
 * apart and its name, "Month", "Day" or "Year", in green in the band between
 * them. The first move closes the numbers up and the name is gone for good,
 * so it never sits in the middle of the numbers as if it were one of them.
 * Continue waits for all three.
 *
 * The years run oldest to newest, like the months and days (Dec 28, owner:
 * "19s on top 20s on bottom"), and open between 1999 and 2000. The months
 * and days go round: December sits above January, the 31st above the 1st.
 * The same wheel on a phone and the website, where a year typed on the
 * keyboard ("1995") jumps there.
 */

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const daysIn = (month: number, year: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/** Month 0–11, day 1–31, full year; null until that column has been picked. */
export type WheelDate = { month: number | null; day: number | null; year: number | null };

export const EMPTY_WHEEL: WheelDate = { month: null, day: null, year: null };

/** The year column opens with this year just below the band, and the one before just above. */
const START_YEAR = 2000;

/** Row `v` of a column of `count` rows; in a column that goes round every whole number is a row. */
function wrap(v: number, count: number, loop: boolean): number {
  'worklet';
  return loop ? ((v % count) + count) % count : v;
}

/** The row nearest row `from` that shows item `i`: the short way round a column that goes round. */
function nearestRow(from: number, i: number, count: number, loop: boolean): number {
  'worklet';
  if (!loop) return Math.max(0, Math.min(count - 1, i));
  let d = wrap(i - from, count, true);
  if (d > count / 2) d -= count;
  return from + d;
}

export function DateWheel({ value, onChange, rowHeight = 40, label = 'Birthday', plain = false }: {
  value: WheelDate;
  onChange: (next: WheelDate) => void;
  rowHeight?: number;
  label?: string;
  /**
   * On the page like the iPhone's own picker (the sign-up redraw, ONBOARDING_V2): no card round
   * it, a neutral grey band, lighter figures, and rows that fade out by themselves.
   */
  plain?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  // The narrowest phones: "November" was cut to "Novem…" in the card's month column at full size, "September" on the page's.
  const slim = useWindowDimensions().width < 350;
  const thisYear = new Date().getFullYear();
  // Oldest first, so the years count up going down, the way the months and days do.
  const years = useMemo(() => {
    const oldest = Math.max(1900, thisYear - 100);
    return Array.from({ length: thisYear - oldest + 1 }, (_, i) => String(oldest + i));
  }, [thisYear]);
  const yearIndex = value.year === null ? -1 : years.indexOf(String(value.year));
  // On the website: a year typed in full jumps there.
  const typedYear = useCallback((typed: string) => (typed.length === 4 && years.includes(typed) ? years.indexOf(typed) : null), [years]);
  // No month yet: 31 days. No year yet: a leap year, so 29 February can be picked first.
  const dayCount = value.month === null ? 31 : daysIn(value.month, value.year ?? 2000);
  const days = useMemo(() => Array.from({ length: dayCount }, (_, i) => String(i + 1)), [dayCount]);
  // A month or year with fewer days pulls the day back in (31 March → February: the 28th or 29th).
  useEffect(() => { if (value.day !== null && value.day > dayCount) onChange({ ...value, day: dayCount }); }, [dayCount, value, onChange]);

  // From the latest date, not the one last drawn: two columns let go of together both count.
  const latest = useRef(value);
  latest.current = value;
  const pick = (part: Partial<WheelDate>) => {
    latest.current = { ...latest.current, ...part };
    onChange(latest.current);
  };

  const height = rowHeight * 5;
  const dark = pageIsDark();
  const band = withAlpha(colors.brand, dark ? 0.2 : 0.09);
  return (
    <View style={[styles.wheel, plain && styles.wheelPlain, { height }]} accessibilityRole="none" aria-label={label}>
      <View pointerEvents="none" style={[styles.band, plain && styles.bandPlain, { top: rowHeight * 2, height: rowHeight }, !plain && { backgroundColor: band }]} />
      <Column loop flex={1.55} align="left" label="Month" items={MONTHS} index={value.month} openAt={0} rowHeight={rowHeight} plain={plain} slim={slim}
        onIndex={(i) => pick({ month: i })} />
      <Column loop flex={0.75} align="center" label="Day" items={days} index={value.day === null ? null : Math.min(value.day, dayCount) - 1} openAt={0} rowHeight={rowHeight} plain={plain} slim={slim}
        onIndex={(i) => pick({ day: i + 1 })} />
      <Column flex={1} align="right" label="Year" items={years} index={yearIndex < 0 ? null : yearIndex} openAt={years.indexOf(String(START_YEAR))} rowHeight={rowHeight} plain={plain} slim={slim} jumpTo={typedYear}
        onIndex={(i) => pick({ year: Number(years[i]) })} />
      {/* The soft fade at the top and bottom, in the card's own colour. On the page itself (plain) there is none: the
          page behind is a soft glow, not one colour, so a fade showed as a pale box with hard edges. The rows fade instead. */}
      {plain ? null : <Fade height={rowHeight * 1.8} top />}
      {plain ? null : <Fade height={rowHeight * 1.8} />}
    </View>
  );
}

function Fade({ height, top }: { height: number; top?: boolean }) {
  const id = top ? 'wheelFadeTop' : 'wheelFadeBottom';
  // Pinned to its own edge in so many words: a browser keeps absoluteFill's top: 0 under `top: undefined`, which drew
  // the bottom fade over the top rows on the website (Dec 15, fix 7).
  return (
    <View pointerEvents="none" style={[fadeStyles.fade, top ? { top: 0 } : { bottom: 0 }, { height }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1={top ? '0' : '1'} x2="0" y2={top ? '1' : '0'}>
            <Stop offset="0" stopColor={colors.surface} stopOpacity={0.95} />
            <Stop offset="1" stopColor={colors.surface} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** How many rows either side of the middle are drawn; the rest are round the back of the drum. */
const REACH = 4;
/** More rows than show, drawn ready on a phone: there the wheel can turn a few rows before the page catches up. */
const SPARE = Platform.OS === 'web' ? 0 : 3;
/** How much larger a figure is inside the band. */
const LARGER = 1.08;

/** The website: how far a finger or mouse goes before it is a drag and not a tap (points). */
const DRAG_FROM = 6;
/** The website: the mouse's place among the fingers' numbers. */
const MOUSE = -1;
/** The website: a wheel that has not moved for this long (ms) goes to its nearest row and picks it, whatever was or was not heard. */
const STANDS_STILL = 350;
/** The same with a finger thought to be holding it: its row is picked at the usual time, but the wheel only leaves the finger after this. */
const HELD_STILL = 1500;

/** The numbers closing up over the column's name on the first move. */
const CLOSE_UP = { duration: 180, easing: Easing.out(Easing.cubic) };

/** The fades' place, the same in every theme. */
const fadeStyles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0 },
});

/** The website: the ring round a column is for the keyboard, not for a tap or a drag. */
function showsRing(target: unknown): boolean {
  const el = target as HTMLElement | null;
  return typeof el?.matches === 'function' && el.matches(':focus-visible');
}

function Column({ items, index, onIndex, label, rowHeight, flex, align, plain, slim, loop = false, openAt, jumpTo }: {
  items: string[];
  /** The item picked; null for none yet. */
  index: number | null;
  onIndex: (i: number) => void;
  label: string; rowHeight: number; flex: number; align: 'left' | 'center' | 'right'; plain?: boolean; slim?: boolean;
  /** Goes round: the row above the first is the last (months, days). */
  loop?: boolean;
  /** While nothing is picked: the item just below the band, the one before it just above. */
  openAt: number;
  /** On the website: the row for digits typed on the keyboard, or null for none (yet). */
  jumpTo?: (typed: string) => number | null;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const count = items.length;
  const last = count - 1;
  // Where the wheel stands, in points from row 0, and the row it is rolling to. In a column that goes round every
  // whole number is a row: row -1 shows the last item, row `count` the first again.
  // With nothing picked it stands halfway between two rows.
  const rest = index ?? openAt - 0.5;
  const pos = useSharedValue(rest * rowHeight);
  const goal = useSharedValue(rest);
  // Nothing picked yet, and how far apart the rows stand for the column's name: 1 a whole row, 0 closed up.
  const untouched = useSharedValue(index === null);
  const gap = useSharedValue(index === null ? 1 : 0);
  const start = useSharedValue(0);
  /** The phone: the finger that is down landed on a turning wheel. */
  const caught = useSharedValue(false);
  const [near, setNear] = useState(Math.round(rest));
  const [focused, setFocused] = useState(false);
  const indexRef = useRef(index);
  indexRef.current = index;
  const countRef = useRef(count);
  countRef.current = count;
  const jumpRef = useRef(jumpTo);
  jumpRef.current = jumpTo;

  /** The website: the finger or mouse button on this column: where it went down, and its last moves (for a flick's speed). */
  const heldRef = useRef<{ id: number; x: number; y: number; at: number; dy: number; drag: boolean; lead: number; again: boolean; trail: { t: number; y: number }[] } | null>(null);

  // Told from outside (the day pulled in for a shorter month, a year typed): roll there, the short way round. A roll
  // of its own already on its way there is left alone. A column that went round with a new length (a month with
  // fewer days) stands on its row again at once.
  // So does any column when the rows change height (Safari's bars coming or going can do it): it would show another row
  // than the one picked.
  const lengthBefore = useRef(count);
  const heightBefore = useRef(rowHeight);
  useEffect(() => {
    const grew = lengthBefore.current !== count;
    const resized = rowHeight / heightBefore.current;
    lengthBefore.current = count;
    heightBefore.current = rowHeight;
    // Mid-drag, or before a first pick: the column stays under the finger, on the same row.
    if (resized !== 1 && !untouched.value && (index === null || heldRef.current?.drag)) {
      cancelAnimation(pos);
      pos.value *= resized;
      start.value *= resized;
      return;
    }
    if (index === null || (grew && loop) || resized !== 1) {
      cancelAnimation(pos);
      pos.value = rest * rowHeight;
      goal.value = rest;
      untouched.value = index === null;
      gap.value = index === null ? 1 : 0;
      setNear(Math.round(rest));
      return;
    }
    if (untouched.value) {
      untouched.value = false;
      gap.value = withTiming(0, CLOSE_UP);
    }
    if (wrap(goal.value, count, loop) === index) return;
    const target = nearestRow(goal.value, index, count, loop);
    goal.value = target;
    pos.value = withTiming(target * rowHeight, { duration: 240, easing: Easing.out(Easing.cubic) });
    setNear(target);
  }, [index, rest, count, rowHeight, loop, pos, goal, untouched, gap, start]);

  // Only a row that really changed counts: a touch that moves nothing picks nothing.
  const commit = useCallback((i: number) => { if (i !== indexRef.current) { indexRef.current = i; onIndex(i); } }, [onIndex]);

  /** The row `by` rows from where the wheel is going; from an untouched wheel, 1 is the row below the name and -1 the one above. */
  const rowFrom = (row: number, by: number) => {
    'worklet';
    return untouched.value ? openAt - 0.5 + by - Math.sign(by) * 0.5 : row + by;
  };
  /** The first move: the numbers close up and the column's name goes. */
  const touch = () => {
    'worklet';
    if (!untouched.value) return;
    untouched.value = false;
    gap.value = withTiming(0, CLOSE_UP);
  };

  /** Moves by whole rows (keys, mouse wheel, VoiceOver), or to item `to`. */
  const step = (by: number, to?: number) => {
    const n = countRef.current;
    const target = to !== undefined ? nearestRow(goal.value, to, n, loop) : loop ? rowFrom(goal.value, by) : Math.max(0, Math.min(n - 1, rowFrom(goal.value, by)));
    touch();
    goal.value = target;
    pos.value = withTiming(target * rowHeight, { duration: 200, easing: Easing.out(Easing.cubic) });
    commit(wrap(target, n, loop));
  };
  const stepRef = useRef(step);
  stepRef.current = step;

  // A click per row passed, and the rows drawn follow the wheel.
  useAnimatedReaction(() => Math.round(pos.value / rowHeight), (now, before) => {
    if (before === null || now === before) return;
    runOnJS(setNear)(now);
    if (loop || (now >= 0 && now <= last)) runOnJS(tick)();
  }, [rowHeight, last, loop]);

  /** A row the finger can land on: any, round a column that goes round; else one between the ends. */
  const within = (row: number) => {
    'worklet';
    return loop ? row : Math.max(0, Math.min(last, row));
  };

  /** Rolls to a row, carrying on at the `speed` the wheel was let go at (points a second, down the list positive). */
  const settle = (target: number, speed = 0) => {
    'worklet';
    const from = pos.value;
    const to = target * rowHeight;
    touch();
    goal.value = target;
    if (Math.abs(to - from) < 0.5) {
      pos.value = to;
    } else {
      const roll = planRoll(from, to, speed, rowHeight);
      pos.value = withTiming(to, {
        duration: roll.ms,
        easing: (k: number) => {
          'worklet';
          return (rollAt(roll, (k * roll.ms) / 1000) - from) / (to - from);
        },
      });
    }
    runOnJS(commit)(wrap(target, count, loop));
  };
  const max = last * rowHeight;
  const height = rowHeight * 5;
  /** A swipe across an untouched column, not along it: it picks nothing. */
  const sideways = (dy: number) => {
    'worklet';
    return untouched.value && Math.abs(dy) < 8;
  };
  const dragStart = () => {
    'worklet';
    cancelAnimation(pos);
    // Caught past an end: from where the finger would be, so it does not jump.
    const at = pos.value;
    start.value = loop ? at : at < 0 ? -ungive(-at, height) : at > max ? max + ungive(at - max, height) : at;
  };
  /** `lead`: how far the finger went before it counted as a drag, left out so the wheel does not jump to catch up. */
  const dragMove = (dy: number, lead = 0) => {
    'worklet';
    if (sideways(dy)) return;
    touch();
    const next = start.value - (dy - lead);
    // Past either end it gives a little, like the phone's own wheel (a column that goes round has no ends).
    pos.value = loop ? next : next < 0 ? -give(-next, height) : next > max ? max + give(next - max, height) : next;
  };
  const dragEnd = (dy: number, speed: number) => {
    'worklet';
    if (sideways(dy)) return;
    // Momentum like the iPhone's own picker (Oct 29, owner: "need to be able to flick and let it kinda
    // scroll. Like apples, right now you have to keep flicking it a bunch for it to move a little"):
    // a flick carries on about 0.4 s worth of its speed (COAST), so a hard flick runs through dozens of years.
    const projected = pos.value - speed * COAST;
    settle(within(Math.round(projected / rowHeight)), -speed);
  };
  /** Standing between two rows, or on one that is not the one picked: on to the nearest. */
  const toNearest = () => {
    'worklet';
    if (untouched.value) return;
    const row = Math.round(pos.value / rowHeight);
    if (Math.abs(pos.value - row * rowHeight) > 0.5 || row !== goal.value) settle(within(row));
  };
  const tapAt = (y: number) => {
    'worklet';
    const rows = rowUnder(y / rowHeight - 2.5);
    // A tap on the column's name picks nothing: there is no number there.
    if (untouched.value && rows === 0) return;
    settle(within(rowFrom(Math.round(pos.value / rowHeight), rows)));
  };
  /** Turning right now: a finger that lands on it catches it at once, and is not a tap on a row. */
  const turning = () => {
    'worklet';
    return !untouched.value && Math.abs(pos.value - goal.value * rowHeight) > 1;
  };
  const pan = Gesture.Pan()
    .onBegin(() => { caught.value = turning(); dragStart(); })
    .onUpdate((e) => { dragMove(e.translationY); })
    .onEnd((e) => { dragEnd(e.translationY, e.velocityY); })
    .onFinalize((_e, success) => {
      // Only a touch that never became a drag (a finger that stopped a spinning wheel and let go):
      // it lands on the nearest row. A real drag or flick was already sent on its way in onEnd, and
      // re-settling here is what used to cut every flick short at the row under the finger.
      if (!success) toNearest();
    });
  const tap = Gesture.Tap().maxDuration(400).onEnd((e) => { if (!caught.value) tapAt(e.y); });
  const gesture = Gesture.Exclusive(pan, tap);

  // The website follows the finger or the mouse itself (Dec 28: on a real iPhone the gesture library could miss the
  // finger letting go, and from then on that column followed the finger but never picked, so Continue stayed grey).
  // Nothing here waits on one event alone: a new touch replaces an old one, and a wheel that stands still picks its row.
  /** Held still under a finger: the row in the band is picked, the wheel stays where the finger has it. */
  const pickHeld = () => {
    if (untouched.value) return;
    const row = within(Math.round(pos.value / rowHeight));
    goal.value = row;
    commit(wrap(row, count, loop));
  };
  const hand = { dragStart, dragMove, dragEnd, rest: toNearest, tapAt, turning, pickHeld };
  const handRef = useRef(hand);
  handRef.current = hand;
  const stillTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const moved = useCallback(() => {
    clearTimeout(stillTimer.current);
    stillTimer.current = setTimeout(() => {
      if (!heldRef.current?.drag) { handRef.current.rest(); return; }
      handRef.current.pickHeld();
      stillTimer.current = setTimeout(() => {
        // Still there: the finger may have gone without a word. If it has not, its next move starts from here.
        if (heldRef.current) heldRef.current.again = true;
        handRef.current.rest();
      }, HELD_STILL - STANDS_STILL);
    }, STANDS_STILL);
  }, []);
  useEffect(() => () => clearTimeout(stillTimer.current), []);
  useAnimatedReaction(() => (Platform.OS === 'web' ? pos.value : 0), (at, before) => {
    if (before !== null && at !== before) runOnJS(moved)();
  }, [moved]);

  // The website: the mouse wheel, the keys, and a year typed in full.
  const node = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = node.current as unknown as HTMLElement | null;
    if (!el || typeof el.addEventListener !== 'function') return;
    let pending = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      pending += e.deltaMode === 1 ? e.deltaY * rowHeight : e.deltaY;
      const rows = Math.trunc(pending / (rowHeight * 0.75) + Math.sign(pending) * 1e-6);
      if (rows) { pending -= rows * rowHeight * 0.75; stepRef.current(rows); }
    };
    let typed = '';
    let typedAt = 0;
    const onKey = (e: KeyboardEvent) => {
      setFocused(true);
      const moves: Record<string, () => void> = {
        ArrowUp: () => stepRef.current(-1), ArrowDown: () => stepRef.current(1), PageUp: () => stepRef.current(-5), PageDown: () => stepRef.current(5),
        Home: () => stepRef.current(0, 0), End: () => stepRef.current(0, countRef.current - 1),
      };
      const move = moves[e.key];
      if (move) { e.preventDefault(); typed = ''; move(); return; }
      // Digits, one after another (a pause starts again): "1995" rolls the years to 1995.
      const jump = jumpRef.current;
      if (!jump || !/^[0-9]$/.test(e.key) || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      typed = (e.timeStamp - typedAt > 1500 ? '' : typed) + e.key;
      typedAt = e.timeStamp;
      const to = jump(typed);
      if (to !== null) { typed = ''; stepRef.current(0, to); } else if (typed.length >= 4) typed = '';
    };
    const down = (id: number, x: number, y: number) => {
      const now = performance.now();
      heldRef.current = { id, x, y, at: now, dy: 0, drag: handRef.current.turning(), lead: 0, again: false, trail: [{ t: now, y }] };
      handRef.current.dragStart();
    };
    const move = (x: number, y: number) => {
      const held = heldRef.current;
      if (!held) return;
      if (held.again) {
        held.again = false;
        held.y = y;
        held.lead = 0;
        handRef.current.dragStart();
      }
      held.dy = y - held.y;
      if (!held.drag && Math.hypot(x - held.x, held.dy) > DRAG_FROM) {
        held.drag = true;
        held.lead = Math.max(-DRAG_FROM, Math.min(DRAG_FROM, held.dy));
      }
      const now = performance.now();
      held.trail = [...held.trail.filter((p) => now - p.t < 100), { t: now, y }];
      if (held.drag) handRef.current.dragMove(held.dy, held.lead);
    };
    const up = (lifted: boolean) => {
      if (!heldRef.current) return;
      const { y, at, dy, drag, trail } = heldRef.current;
      heldRef.current = null;
      const now = performance.now();
      if (!drag) {
        if (lifted && now - at < 400) handRef.current.tapAt(y - el.getBoundingClientRect().top);
        else handRef.current.rest();
        return;
      }
      // Speed over the last tenth of a second; held still before letting go is no flick.
      const recent = trail.filter((p) => now - p.t < 100);
      const [first, latest] = [recent[0], recent[recent.length - 1]];
      const speed = lifted && recent.length > 1 && latest.t > first.t ? ((latest.y - first.y) / Math.max(latest.t - first.t, 8)) * 1000 : 0;
      handRef.current.dragEnd(dy, speed);
    };
    const find = (list: TouchList) => Array.from(list).find((t) => t.identifier === heldRef.current?.id);
    const onTouchStart = (e: TouchEvent) => {
      // A second finger changes nothing, unless the first one has gone without a word.
      if (heldRef.current && find(e.touches) && !find(e.changedTouches)) return;
      const t = e.changedTouches[0];
      down(t.identifier, t.clientX, t.clientY);
    };
    const onTouchMove = (e: TouchEvent) => {
      const t = find(e.touches);
      if (!t) return;
      if (e.cancelable) e.preventDefault();
      move(t.clientX, t.clientY);
    };
    const onTouchEnd = (e: TouchEvent) => { if (heldRef.current && !find(e.touches)) up(e.type === 'touchend'); };
    const onMouseMove = (e: MouseEvent) => { if (heldRef.current?.id === MOUSE) { if (e.buttons) move(e.clientX, e.clientY); else up(false); } };
    const onMouseUp = () => { if (heldRef.current?.id === MOUSE) up(true); };
    // The browser sends a finger's tap again as a mouse press: only a real mouse is one here.
    let lastTouch = -Infinity;
    const noteTouch = () => { lastTouch = performance.now(); };
    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || heldRef.current || performance.now() - lastTouch < 1000) return;
      down(MOUSE, e.clientX, e.clientY);
    };
    const away = () => up(false);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('keydown', onKey);
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('mousedown', onMouseDown);
    // On the whole window, before anything on the page can keep it to itself.
    const early = { capture: true, passive: true } as const;
    window.addEventListener('touchend', onTouchEnd, early);
    window.addEventListener('touchcancel', onTouchEnd, early);
    window.addEventListener('touchend', noteTouch, early);
    window.addEventListener('mousemove', onMouseMove, early);
    window.addEventListener('mouseup', onMouseUp, early);
    window.addEventListener('blur', away);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('keydown', onKey);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('touchend', onTouchEnd, early);
      window.removeEventListener('touchcancel', onTouchEnd, early);
      window.removeEventListener('touchend', noteTouch, early);
      window.removeEventListener('mousemove', onMouseMove, early);
      window.removeEventListener('mouseup', onMouseUp, early);
      window.removeEventListener('blur', away);
    };
  }, [rowHeight]);

  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'increment') step(1);
    if (e.nativeEvent.actionName === 'decrement') step(-1);
  };

  /** The rows in one of the drum's three windows: above the band, the band, below it. */
  const rowsIn = (before: number, after: number, inBand: boolean, above: number) => {
    const from = loop ? near - before - SPARE : Math.max(0, near - before - SPARE);
    const to = loop ? near + after + SPARE : Math.min(last, near + after + SPARE);
    const rows: React.ReactNode[] = [];
    for (let i = from; i <= to; i += 1) {
      rows.push(<Row key={i} i={i} text={items[wrap(i, count, loop)]} side={i < openAt ? -1 : 1} gap={gap} pos={pos} rowHeight={rowHeight} top={above * rowHeight} inBand={inBand} align={align} plain={plain} slim={slim} />);
    }
    return rows;
  };
  const now = index === null ? 'Not picked' : items[index] ?? '';
  const name = useAnimatedStyle(() => ({ opacity: gap.value }));

  const column = (
      <View
        ref={node}
        style={[styles.column, { flex }, focused && styles.columnFocused]}
        accessible
        focusable
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: now }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAction}
        aria-valuetext={now}
        aria-valuenow={index ?? undefined}
        aria-valuemin={0}
        aria-valuemax={last}
        onFocus={(e) => setFocused(showsRing(e.target))}
        onBlur={() => setFocused(false)}
      >
        {/* The rows take no touch: the column does. A row leaves the page once it is REACH rows away, and a browser never
            tells the wheel that a finger which landed on that row has let go, so a long drag was shown but not picked. */}
        <View pointerEvents="none" style={[styles.window, { top: 0, height: rowHeight * 2 }]}>{rowsIn(REACH, 1, false, 2)}</View>
        <View pointerEvents="none" style={[styles.window, { top: rowHeight * 2, height: rowHeight }]}>{rowsIn(1, 1, true, 0)}</View>
        <View pointerEvents="none" style={[styles.window, { top: rowHeight * 3, height: rowHeight * 2 }]}>{rowsIn(1, REACH, false, -1)}</View>
        <Animated.View pointerEvents="none" style={[styles.row, { top: rowHeight * 2, height: rowHeight }, name]}>
          <Text numberOfLines={1} style={[styles.rowText, plain && styles.rowTextPlain, slim && styles.rowTextSlim, styles.rowPlaceholder, { textAlign: align }]}>{label}</Text>
        </Animated.View>
      </View>
  );
  return Platform.OS === 'web' ? column : <GestureDetector gesture={gesture}>{column}</GestureDetector>;
}

const Row = memo(function Row({ i, text, side, gap, pos, rowHeight, top, inBand, align, plain, slim }: {
  i: number; text: string;
  /** Above (-1) or below (1) the column's name while nothing is picked. */
  side: -1 | 1;
  gap: SharedValue<number>; pos: SharedValue<number>; rowHeight: number;
  /** Where the middle row sits in this row's window. */
  top: number;
  /** Seen through the band: large and dark. Outside it: grey, fainter as it turns away. */
  inBand: boolean;
  align: 'left' | 'center' | 'right'; plain?: boolean; slim?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const look = useAnimatedStyle(() => {
    const { y, squash } = onDrum(i - pos.value / rowHeight + side * gap.value * 0.5);
    const size = inBand ? LARGER : 1;
    return {
      opacity: inBand ? 1 : 0.62 * squash ** 1.5,
      transform: [{ translateY: y * rowHeight * size }, { scaleX: size }, { scaleY: size * squash }],
    };
  });
  return (
    <Animated.View style={[styles.row, { top, height: rowHeight, transformOrigin: align }, look]}>
      <Text numberOfLines={1} style={[styles.rowText, plain && styles.rowTextPlain, slim && styles.rowTextSlim, { textAlign: align }]}>{text}</Text>
    </Animated.View>
  );
});

const styleDefinitions = StyleSheet.create({
  wheel: {
    flexDirection: 'row', overflow: 'hidden', borderRadius: radius.xl,
    backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    paddingHorizontal: spacing.md,
  },
  // Plain: on the page itself, no card (the wheel's own padding keeps the figures in from the band's ends).
  wheelPlain: { borderRadius: 0, backgroundColor: 'transparent', borderWidth: 0, paddingHorizontal: spacing.sm },
  band: { position: 'absolute', left: spacing.sm, right: spacing.sm, borderRadius: radius.md },
  bandPlain: { left: 0, right: 0, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt },
  column: { overflow: 'hidden', borderRadius: radius.md, ...(Platform.OS === 'web' ? { cursor: 'grab', outlineStyle: 'none', touchAction: 'none', userSelect: 'none', WebkitTouchCallout: 'none' } : null) } as object,
  columnFocused: Platform.OS === 'web' ? { outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.brand, outlineOffset: -2 } as object : {},
  window: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  row: { position: 'absolute', left: spacing.sm, right: spacing.sm, justifyContent: 'center' },
  rowText: { ...typography.title, fontSize: 21, color: colors.text, fontVariant: ['tabular-nums'] },
  rowTextPlain: { ...font('400') },
  rowTextSlim: { fontSize: 18 },
  // In the app's green, so it reads as what to pick and not as one of the numbers round it.
  rowPlaceholder: { color: colors.brand },
});
