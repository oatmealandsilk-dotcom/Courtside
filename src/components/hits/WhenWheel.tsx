import React, { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { runOnJS, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';

import * as haptics from '@/lib/haptics';
import { TextScale, colors, font } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/*
 * A scroll wheel for the "Schedule a hit" sheet's When line (look 1, Dec 17; owner: "I like the apple dropdown more where
 * you scroll on their thing for time etc ... Or something more like that in our way"). The phone's own scroll view does
 * the scrolling (its flick, its slow-down) and snaps a row at a time; each row that comes to the middle is felt as a light
 * tick and told to the page at once, so the line's heading and the Schedule button change as it turns (a flick spins on
 * the phone's normal slow-down, as Apple's own picker does: "fast" stopped a strong flick after five rows). Rows ease back and
 * fade the further they are from the middle, a drum seen side on. The band behind the middle row is the page's (HitForm1's
 * WhenPanel). Since Dec 28 it is the time's alone, its middle row large; the days are a row to tap (DayStrip). No new native module: it goes out in an update.
 * The browser's twin (WhenWheel.web.tsx) does the same with the mouse wheel, a trackpad, a drag and the arrow keys.
 */

export interface WheelItem {
  key: string;
  label: string;
  /** What a screen reader says for it ("Friday, December 18"), when the label is shorthand. */
  a11y?: string;
}

/** A row's height, and how many show (one above the middle, one below). */
export const WHEEL_ROW = 46;
export const WHEEL_ROWS = 3;
const PAD = WHEEL_ROW * Math.floor(WHEEL_ROWS / 2);
/** The rows made with the wheel, this many each side of the middle; the other sixty a moment later, so the tap that opens it answers at once. */
const NEAR = 4;
const REST_MS = 420;

export function Wheel({ items, index, onIndex, min = 0, label, flex = 1 }: {
  items: WheelItem[];
  /** The row in the middle. */
  index: number;
  /** A new row came to the middle (a finger, a tap on a row, a screen reader's swipe). */
  onIndex: (i: number) => void;
  /** Rows above this are shown faint and never chosen (today's times already gone): the wheel settles on `min` instead. */
  min?: number;
  /** What a screen reader calls it ("Day", "Start time"). */
  label: string;
  flex?: number;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const ref = useAnimatedRef<Animated.ScrollView>();
  const n = items.length;
  const first = useRef(index).current;
  const [all, setAll] = useState(false);
  useEffect(() => { const t = setTimeout(() => setAll(true), REST_MS); return () => clearTimeout(t); }, []);
  // Where it opens, once: a new contentOffset moves a phone's scroll view there at once, under the finger. Later moves are scrollTo's.
  const opensAt = useRef({ x: 0, y: index * WHEEL_ROW }).current;
  const y = useSharedValue(index * WHEEL_ROW);
  // The row in the middle as the scroll last put it (never above min), on the animation thread, and as last told to the page.
  const at = useSharedValue(index);
  const told = useRef(index);
  const floor = useSharedValue(min);
  const last = useSharedValue(n - 1);
  useEffect(() => { floor.value = min; last.value = n - 1; }, [min, n, floor, last]);
  const latest = useRef(onIndex);
  latest.current = onIndex;
  const moved = useCallback((i: number) => {
    if (i === told.current) return;
    told.current = i;
    haptics.tick();
    latest.current(i);
  }, []);
  // Let go over a row that can't be chosen (above min): back to min. A flick's slide ends that on its own; a slow let-go
  // with no slide is checked a moment after.
  const sliding = useRef(false);
  const later = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(later.current), []);
  const settle = useCallback(() => {
    if (Math.round(y.value / WHEEL_ROW) < floor.value) ref.current?.scrollTo({ y: floor.value * WHEEL_ROW, animated: true });
  }, [y, floor, ref]);
  const letGo = useCallback(() => { clearTimeout(later.current); later.current = setTimeout(() => { if (!sliding.current) settle(); }, 320); }, [settle]);
  const slide = useCallback((on: boolean) => { sliding.current = on; if (!on) settle(); }, [settle]);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      y.value = e.contentOffset.y;
      const raw = Math.min(last.value, Math.max(0, Math.round(e.contentOffset.y / WHEEL_ROW)));
      const i = Math.max(floor.value, raw);
      if (i !== at.value) {
        at.value = i;
        runOnJS(moved)(i);
      }
    },
    onEndDrag: () => { runOnJS(letGo)(); },
    onMomentumBegin: () => { runOnJS(slide)(true); },
    onMomentumEnd: () => { runOnJS(slide)(false); },
  });
  // The page moved it (opened set to the time already chosen, or a time gone by once the day is today): there at once, with no tick.
  // Before the next row's tick can land, so a fast flick is never pulled back to the row before.
  useLayoutEffect(() => {
    if (index === told.current) return;
    told.current = index;
    at.value = index;
    ref.current?.scrollTo({ y: index * WHEEL_ROW, animated: false });
  }, [index, ref, at]);
  const go = (i: number) => {
    const to = Math.min(n - 1, Math.max(min, i));
    ref.current?.scrollTo({ y: to * WHEEL_ROW, animated: true });
  };
  // Only rows from `min` on are places to stop; a flick past the top settles on the first of them.
  const offsets = React.useMemo(() => Array.from({ length: Math.max(0, n - min) }, (_, k) => (min + k) * WHEEL_ROW), [n, min]);
  const step = (by: 1 | -1) => {
    const to = Math.min(n - 1, Math.max(min, index + by));
    if (to === index) return;
    told.current = to;
    at.value = to;
    latest.current(to);
    ref.current?.scrollTo({ y: to * WHEEL_ROW, animated: true });
  };
  return (
    <View style={[styles.wheel, { flex }]} accessible accessibilityRole="adjustable" accessibilityLabel={label}
      accessibilityValue={{ text: items[index]?.a11y ?? items[index]?.label ?? '' }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
      <Animated.ScrollView ref={ref} onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false}
        snapToOffsets={offsets} decelerationRate="normal" contentOffset={opensAt}
        contentContainerStyle={styles.content} nestedScrollEnabled overScrollMode="never">
        {items.map((it, i) => (all || Math.abs(i - first) <= NEAR
          ? <WheelRow key={it.key} i={i} text={it.label} y={y} gone={i < min} onPress={() => go(i)} />
          : <View key={it.key} style={styles.row} />))}
      </Animated.ScrollView>
    </View>
  );
}

/** One row: it tips back and fades with its distance from the middle. A tap brings it there. */
const WheelRow = memo(function WheelRow({ i, text, y, gone, onPress }: { i: number; text: string; y: SharedValue<number>; gone: boolean; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const look = useAnimatedStyle(() => {
    const d = (i * WHEEL_ROW - y.value) / WHEEL_ROW;
    const a = Math.min(3, Math.abs(d));
    return {
      opacity: Math.max(0.16, 1 - a * 0.42) * (gone ? 0.45 : 1),
      transform: [{ perspective: 480 }, { rotateX: `${Math.max(-2.6, Math.min(2.6, d)) * -17}deg` }, { scale: 1 - Math.min(1, a) * 0.3 }],
    };
  });
  return (
    <Pressable onPress={onPress} disabled={gone} style={styles.row} importantForAccessibility="no" accessibilityElementsHidden>
      <Animated.Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.rowText, gone && styles.rowGone, look]}>{text}</Animated.Text>
    </Pressable>
  );
});

const styleDefinitions = StyleSheet.create({
  wheel: { height: WHEEL_ROW * WHEEL_ROWS, overflow: 'hidden' },
  content: { paddingVertical: PAD },
  row: { height: WHEEL_ROW, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  rowText: { fontSize: 26, lineHeight: 32, ...font('500'), letterSpacing: -0.5, color: colors.text, fontVariant: ['tabular-nums'] },
  rowGone: { color: colors.textFaint },
});
