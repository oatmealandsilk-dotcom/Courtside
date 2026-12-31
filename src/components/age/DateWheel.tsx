import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View, type AccessibilityActionEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing, cancelAnimation, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { tick } from '@/lib/haptics';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, pageIsDark, radius, spacing, typography, withAlpha } from '@/theme';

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
 * Each column starts on a faint "Month", "Day" or "Year" row, so no date is
 * shown until the person picks one, and Continue waits for all three (Oct 17
 * review: a wheel that opened on a date 20 years ago, ready after one flick,
 * was a grown-up's birthday filled in for them).
 *
 * Full, and near 2000 (Dec 15, fix 7, owner: "Do what u think is best"): the
 * months and days go round, so December and the 31st sit above "Month" and
 * "Day" and January and the 1st below; the years run newest first with
 * "Year" between 2001 and 2000. Still nothing picked until you choose. The
 * same wheel on a phone and the website, where a year typed on the keyboard
 * ("1995") jumps there.
 */

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const daysIn = (month: number, year: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/** Month 0–11, day 1–31, full year; null until that column has been picked. */
export type WheelDate = { month: number | null; day: number | null; year: number | null };

export const EMPTY_WHEEL: WheelDate = { month: null, day: null, year: null };

/** The year the wheel opens beside: "Year" sits between it and the year after. */
const START_YEAR = 2000;

/** The year column's rows: newest first, with "Year" (nothing picked) just above START_YEAR. */
function yearRows(newest: number, oldest: number): string[] {
  const list: string[] = [];
  for (let y = newest; y >= oldest; y -= 1) list.push(String(y));
  // Before START_YEAR's own row (list[newest - START_YEAR]).
  list.splice(Math.max(0, Math.min(list.length, newest - START_YEAR)), 0, 'Year');
  return list;
}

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
   * it, a neutral grey band, lighter figures, and the fades in the page's colour.
   */
  plain?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const thisYear = new Date().getFullYear();
  // Row 0 of the months and days is the column's name, faint: nothing picked yet. Both go round.
  const months = useMemo(() => ['Month', ...MONTHS], []);
  // Newest year first, with "Year" between 2001 and 2000, where the column opens.
  const years = useMemo(() => yearRows(thisYear, Math.max(1900, thisYear - 100)), [thisYear]);
  const noYear = years.indexOf('Year');
  const yearIndex = value.year === null ? noYear : years.indexOf(String(value.year));
  // On the website: a year typed in full jumps there.
  const typedYear = useCallback((typed: string) => (typed.length === 4 && years.includes(typed) ? years.indexOf(typed) : null), [years]);
  // No month yet: 31 days. No year yet: a leap year, so 29 February can be picked first.
  const dayCount = value.month === null ? 31 : daysIn(value.month, value.year ?? 2000);
  const days = useMemo(() => ['Day', ...Array.from({ length: dayCount }, (_, i) => String(i + 1))], [dayCount]);
  // A month or year with fewer days pulls the day back in (31 March → February: the 28th or 29th).
  useEffect(() => { if (value.day !== null && value.day > dayCount) onChange({ ...value, day: dayCount }); }, [dayCount, value, onChange]);

  const height = rowHeight * 5;
  const dark = pageIsDark();
  const band = withAlpha(colors.brand, dark ? 0.2 : 0.09);
  return (
    <View style={[styles.wheel, plain && styles.wheelPlain, { height }]} accessibilityRole="none" aria-label={label}>
      <View pointerEvents="none" style={[styles.band, plain && styles.bandPlain, { top: rowHeight * 2, height: rowHeight }, !plain && { backgroundColor: band }]} />
      <Column loop flex={1.55} align="left" label="Month" items={months} index={value.month === null ? 0 : value.month + 1} rowHeight={rowHeight} plain={plain}
        onIndex={(i) => onChange({ ...value, month: i === 0 ? null : i - 1 })} />
      <Column loop flex={0.75} align="center" label="Day" items={days} index={value.day === null ? 0 : Math.min(value.day, dayCount)} rowHeight={rowHeight} plain={plain}
        onIndex={(i) => onChange({ ...value, day: i === 0 ? null : i })} />
      <Column flex={1} align="right" label="Year" items={years} blank={noYear} index={yearIndex < 0 ? noYear : yearIndex} rowHeight={rowHeight} plain={plain} jumpTo={typedYear}
        onIndex={(i) => onChange({ ...value, year: i === noYear ? null : Number(years[i]) })} />
      {/* The soft fade at the top and bottom, in the card's own colour (plain: the page's). */}
      <Fade height={rowHeight * 1.8} top plain={plain} />
      <Fade height={rowHeight * 1.8} plain={plain} />
    </View>
  );
}

function Fade({ height, top, plain }: { height: number; top?: boolean; plain?: boolean }) {
  const id = `${top ? 'wheelFadeTop' : 'wheelFadeBottom'}${plain ? 'Plain' : ''}`;
  const into = plain ? colors.bg : colors.surface;
  // Pinned to its own edge in so many words: a browser keeps absoluteFill's top: 0 under `top: undefined`, which drew
  // the bottom fade over the top rows on the website (Dec 15, fix 7).
  return (
    <View pointerEvents="none" style={[fadeStyles.fade, top ? { top: 0 } : { bottom: 0 }, { height }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1={top ? '0' : '1'} x2="0" y2={top ? '1' : '0'}>
            <Stop offset="0" stopColor={into} stopOpacity={0.95} />
            <Stop offset="1" stopColor={into} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** How many rows either side of the middle are drawn; the rest are off the wheel. */
const REACH = 5;

/** The fades' place, the same in every theme. */
const fadeStyles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0 },
});

function Column({ items, index, onIndex, label, rowHeight, flex, align, plain, loop = false, blank = 0, jumpTo }: {
  items: string[]; index: number; onIndex: (i: number) => void;
  label: string; rowHeight: number; flex: number; align: 'left' | 'center' | 'right'; plain?: boolean;
  /** Goes round: the row above the first is the last (months, days). */
  loop?: boolean;
  /** The faint "nothing picked" row (the column's name). */
  blank?: number;
  /** On the website: the row for digits typed on the keyboard, or null for none (yet). */
  jumpTo?: (typed: string) => number | null;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const count = items.length;
  const last = count - 1;
  // Where the wheel stands, in points from row 0, and the row it is rolling to. In a column that goes round every
  // whole number is a row: row -1 shows the last item, row `count` the first again.
  const pos = useSharedValue(index * rowHeight);
  const goal = useSharedValue(index);
  const start = useSharedValue(0);
  const [near, setNear] = useState(index);
  const [focused, setFocused] = useState(false);
  const indexRef = useRef(index);
  indexRef.current = index;
  const countRef = useRef(count);
  countRef.current = count;
  const jumpRef = useRef(jumpTo);
  jumpRef.current = jumpTo;

  // Told from outside (the day pulled in for a shorter month, a year typed): roll there, the short way round. A roll
  // of its own already on its way there is left alone. A column that went round with a new length (a month with
  // fewer days) stands on its row again at once.
  const lengthBefore = useRef(count);
  useEffect(() => {
    const grew = lengthBefore.current !== count;
    lengthBefore.current = count;
    if (grew && loop) {
      cancelAnimation(pos);
      pos.value = index * rowHeight;
      goal.value = index;
      setNear(index);
      return;
    }
    if (wrap(goal.value, count, loop) === index) return;
    const target = nearestRow(goal.value, index, count, loop);
    goal.value = target;
    pos.value = withTiming(target * rowHeight, { duration: 240, easing: Easing.out(Easing.cubic) });
    setNear(target);
  }, [index, count, rowHeight, loop, pos, goal]);

  // Only a row that really changed counts: a touch that moves nothing picks nothing.
  const commit = useCallback((i: number) => { if (i !== indexRef.current) { indexRef.current = i; onIndex(i); } }, [onIndex]);

  /** Moves by whole rows (keys, mouse wheel, VoiceOver), or to item `to`. */
  const step = useCallback((by: number, to?: number) => {
    const n = countRef.current;
    const target = to !== undefined ? nearestRow(goal.value, to, n, loop) : loop ? goal.value + by : Math.max(0, Math.min(n - 1, goal.value + by));
    goal.value = target;
    pos.value = withTiming(target * rowHeight, { duration: 200, easing: Easing.out(Easing.cubic) });
    commit(wrap(target, n, loop));
  }, [commit, pos, goal, rowHeight, loop]);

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

  /**
   * Rolls to a row. `speed` is how fast the finger was going when it let go (points a second):
   * the roll starts at that same speed and slows to a stop on the row, so a flick glides on
   * instead of stopping dead.
   */
  const settle = (target: number, speed = 0) => {
    'worklet';
    const distancePx = Math.abs(target * rowHeight - pos.value);
    const rows = distancePx / rowHeight;
    // An ease-out-cubic roll starts at 3 × distance ÷ duration, so this duration matches the flick's speed.
    const matched = speed > 50 && distancePx > 1 ? (3 * distancePx / speed) * 1000 : 0;
    const duration = Math.max(260 + rows * 20, Math.min(1800, matched));
    goal.value = target;
    pos.value = withTiming(target * rowHeight, { duration: Math.min(1800, duration), easing: Easing.out(Easing.cubic) });
    runOnJS(commit)(wrap(target, count, loop));
  };
  const max = last * rowHeight;
  const pan = Gesture.Pan()
    .onBegin(() => { cancelAnimation(pos); start.value = pos.value; })
    .onUpdate((e) => {
      const next = start.value - e.translationY;
      // Past either end it gives a little, like the phone's own wheel (a column that goes round has no ends).
      pos.value = loop ? next : next < 0 ? next / 3 : next > max ? max + (next - max) / 3 : next;
    })
    .onEnd((e) => {
      // Momentum like the iPhone's own picker (Oct 29, owner: "need to be able to flick and let it kinda
      // scroll. Like apples, right now you have to keep flicking it a bunch for it to move a little"):
      // a flick carries on about 0.4 s worth of its speed, so a hard flick runs through dozens of years.
      const projected = pos.value - e.velocityY * 0.4;
      settle(within(Math.round(projected / rowHeight)), Math.abs(e.velocityY));
    })
    .onFinalize((_e, success) => {
      // Only a touch that never became a drag (a finger that stopped a spinning wheel and let go):
      // it lands on the nearest row. A real drag or flick was already sent on its way in onEnd, and
      // re-settling here is what used to cut every flick short at the row under the finger.
      if (success) return;
      const row = Math.round(pos.value / rowHeight);
      if (Math.abs(pos.value - row * rowHeight) > 0.5 || row !== goal.value) settle(within(row));
    });
  const tap = Gesture.Tap().maxDuration(400).onEnd((e) => {
    const rows = Math.round((e.y - rowHeight * 2.5) / rowHeight);
    settle(within(Math.round(pos.value / rowHeight) + rows));
  });
  const gesture = Gesture.Exclusive(pan, tap);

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
      const rows = Math.trunc(pending / (rowHeight * 0.75) + 1e-6);
      if (rows) { pending -= rows * rowHeight * 0.75; step(rows); }
    };
    let typed = '';
    let typedAt = 0;
    const onKey = (e: KeyboardEvent) => {
      const moves: Record<string, () => void> = {
        ArrowUp: () => step(-1), ArrowDown: () => step(1), PageUp: () => step(-5), PageDown: () => step(5),
        Home: () => step(0, 0), End: () => step(0, countRef.current - 1),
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
      if (to !== null) { typed = ''; step(0, to); } else if (typed.length >= 4) typed = '';
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('keydown', onKey);
    return () => { el.removeEventListener('wheel', onWheel); el.removeEventListener('keydown', onKey); };
  }, [rowHeight, step]);

  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'increment') step(1);
    if (e.nativeEvent.actionName === 'decrement') step(-1);
  };

  const from = loop ? near - REACH : Math.max(0, near - REACH);
  const to = loop ? near + REACH : Math.min(last, near + REACH);
  const shown: number[] = [];
  for (let i = from; i <= to; i += 1) shown.push(i);
  const rail = useAnimatedStyle(() => ({ transform: [{ translateY: rowHeight * 2 - pos.value }] }));
  const now = items[index] ?? '';

  return (
    <GestureDetector gesture={gesture}>
      <View
        ref={node}
        style={[styles.column, { flex }, focused && styles.columnFocused]}
        accessible
        focusable
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: index === blank ? 'Not picked' : now }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAction}
        aria-valuetext={index === blank ? 'Not picked' : now}
        aria-valuenow={index}
        aria-valuemin={0}
        aria-valuemax={last}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      >
        <Animated.View style={[StyleSheet.absoluteFill, rail]}>
          {shown.map((i) => {
            const item = wrap(i, count, loop);
            return <Row key={i} i={i} text={items[item]} faint={item === blank} pos={pos} rowHeight={rowHeight} align={align} plain={plain} />;
          })}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

function Row({ i, text, faint, pos, rowHeight, align, plain }: { i: number; text: string; faint: boolean; pos: SharedValue<number>; rowHeight: number; align: 'left' | 'center' | 'right'; plain?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const look = useAnimatedStyle(() => {
    const d = (i * rowHeight - pos.value) / rowHeight;
    const far = Math.min(Math.abs(d), 3);
    return {
      opacity: 1 - far * 0.3,
      transform: [{ perspective: 600 }, { rotateX: `${Math.max(-60, Math.min(60, -d * 19))}deg` }, { scale: 1 - far * 0.04 }],
    };
  });
  return (
    <Animated.View style={[styles.row, { top: i * rowHeight, height: rowHeight }, look]}>
      <Text numberOfLines={1} style={[styles.rowText, plain && styles.rowTextPlain, faint && styles.rowPlaceholder, { textAlign: align }]}>{text}</Text>
    </Animated.View>
  );
}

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
  column: { overflow: 'hidden', borderRadius: radius.md, ...(Platform.OS === 'web' ? { cursor: 'grab', outlineStyle: 'none' } : null) } as object,
  columnFocused: Platform.OS === 'web' ? { outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.brand, outlineOffset: -2 } as object : {},
  row: { position: 'absolute', left: spacing.sm, right: spacing.sm, justifyContent: 'center' },
  rowText: { ...typography.title, fontSize: 21, color: colors.text, fontVariant: ['tabular-nums'] },
  rowTextPlain: { ...font('400') },
  rowPlaceholder: { color: colors.textFaint },
});
