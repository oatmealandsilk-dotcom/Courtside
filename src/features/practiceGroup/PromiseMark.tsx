import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';

import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors } from '@/theme';
import { DAYS_MAX } from './practiceGroup';

const ACircle = Animated.createAnimatedComponent(Circle);
const EASE = Easing.bezier(0.22, 1, 0.36, 1);
const DAYS = Array.from({ length: DAYS_MAX }, (_, i) => i);

/** Everything below is measured in a box this wide, then drawn at `box`. */
const BOX = 200;
const STROKE = 6;
const GAP = 9;
/** The disc for a number of days: wider with each one. */
const disc = (days: number) => { 'worklet'; return 96 + days * 9; };
/** The empty disc's core, against its full size. */
const CORE = 0.54;

/** The rings that leave the mark as a promise is made or kept: more of them, going further and slower, for more days. */
const waves = (days: number) => (days >= 6 ? 3 : days >= 3 ? 2 : 1);
/** Never as far as the words above and below it. */
const reach = (days: number) => { 'worklet'; return 0.08 + days * 0.025; };
const waveMs = (days: number) => 600 + days * 90;
const WAVE_GAP = 170;
/** From the finish until the last ring has gone. */
export const finishMs = (days: number) => waveMs(days) + (waves(days) - 1) * WAVE_GAP;

/**
 * A promise of one to seven days, drawn at its size (Dec 28, owner: "a seven day streak promise is greater than a one
 * day streak"). Each day is a seventh of the ring round it, so only a promise of all seven closes the ring; the disc
 * inside is wider with each day, and the rings that leave it at the finish go further. `fill` is how much of the
 * promise has been held, 0 to 1. The unpromised days are never drawn: one day is a small promise, not a poor one.
 */
export function PromiseMark({ days, fill, burst, box = BOX, children }: { days: number; fill: SharedValue<number>; /** Goes up by one each time the finish should play. */ burst: number; box?: number; children?: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  const k = box / BOX;
  // The disc and ring glide to their new size as another number is picked.
  const size = useSharedValue(days);
  useEffect(() => { size.value = withTiming(days, { duration: 260, easing: EASE }); }, [days, size]);
  const wide = useAnimatedStyle(() => { const d = disc(size.value) * k; return { width: d, height: d, borderRadius: d / 2 }; });
  const core = useAnimatedStyle(() => ({ transform: [{ scale: CORE + (1 - CORE) * fill.value }] }));

  return (
    <View style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}>
      {burst > 0 ? DAYS.slice(0, waves(days)).map((i) => <Wave key={`${burst}-${i}`} index={i} days={days} k={k} />) : null}
      <Svg width={box} height={box} viewBox={`0 0 ${BOX} ${BOX}`} style={StyleSheet.absoluteFill} pointerEvents="none">
        {DAYS.map((i) => <Day key={i} index={i} days={days} size={size} fill={fill} />)}
      </Svg>
      <Animated.View style={[styles.disc, wide]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.core, core]} />
        {children}
      </Animated.View>
    </View>
  );
}

/** One day's seventh of the ring: pale while it is only picked, filling as its turn comes. The run of days is centred on the top. */
function Day({ index, days, size, fill }: { index: number; days: number; size: SharedValue<number>; fill: SharedValue<number> }) {
  const radius = useDerivedValue(() => disc(size.value) / 2 + GAP + STROKE / 2);
  // How much of this day there is (it draws in as it is picked), and where the run starts.
  const there = useDerivedValue(() => Math.max(0, Math.min(1, size.value - index)));
  const at = useDerivedValue(() => (index - size.value / 2) / DAYS_MAX);
  // All seven: the gaps between them close as the ring does.
  const gap = useDerivedValue(() => (days === DAYS_MAX ? 12 * (1 - Math.max(0, fill.value * 8 - 7)) : 12));
  const arc = (part: number) => {
    'worklet';
    const lap = 2 * Math.PI * radius.value;
    const drawn = Math.max(0, lap / DAYS_MAX - gap.value) * part + 0.01;
    // Repeats once a lap exactly, so a day that crosses the circle's own start is drawn whole.
    return { r: radius.value, strokeDasharray: [drawn, lap - drawn], strokeDashoffset: -(((at.value + 1) % 1) * lap + gap.value / 2), opacity: part > 0.01 ? 1 : 0 };
  };
  const track = useAnimatedProps(() => arc(there.value));
  const held = useAnimatedProps(() => arc(Math.max(0, Math.min(1, fill.value * days - index)) * there.value));
  const ring = { cx: BOX / 2, cy: BOX / 2, fill: 'none', strokeWidth: STROKE, strokeLinecap: 'round' as const, transform: `rotate(-90 ${BOX / 2} ${BOX / 2})` };
  return (
    <>
      <ACircle {...ring} stroke={colors.brandDim} animatedProps={track} />
      <ACircle {...ring} stroke={colors.brand} animatedProps={held} />
    </>
  );
}

/** One thin ring leaving the mark. */
function Wave({ index, days, k }: { index: number; days: number; k: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const go = useSharedValue(0);
  useEffect(() => { go.value = withDelay(index * WAVE_GAP, withTiming(1, { duration: waveMs(days), easing: EASE })); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const d = (disc(days) + (GAP + STROKE) * 2) * k;
  const look = useAnimatedStyle(() => ({ opacity: go.value === 0 ? 0 : 0.7 * (1 - go.value), transform: [{ scale: 1 + reach(days) * go.value }] }));
  return <Animated.View pointerEvents="none" style={[styles.wave, { width: d, height: d, borderRadius: d / 2 }, look]} />;
}

const styleDefinitions = StyleSheet.create({
  disc: { backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  core: { borderRadius: 999, backgroundColor: colors.brand },
  wave: { position: 'absolute', borderWidth: 1.5, borderColor: colors.brand },
});
