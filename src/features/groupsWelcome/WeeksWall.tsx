import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { InkButton, TextAction } from '@/components/plain/Plain';
import { Ball } from '@/components/tennis/court/Ball';
import { AskGlow } from '@/features/onboarding/ask/AskGlow';
import { ASK_MEASURE } from '@/features/onboarding/ask/AskPage';
import * as haptics from '@/lib/haptics';
import { useGateSpace } from '@/lib/useGateSpace';
import { colors, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { corner } from '@/theme/look';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { STILL_TALKED_ABOUT, WALL } from './photos';

/** Which days of each of the eight weeks the example group played, 0 for Monday. */
const PLAYED = [[1, 5], [0, 3, 5], [2, 5], [1, 3, 5], [5, 6], [1, 4, 5], [2, 3, 5], [1, 3, 5]];
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
/** The one that grows at the end: Saturday of week 6. */
const STAR = { week: 5, day: 5 };

/* The clock, in seconds: a bounce a day over week 1, the other weeks dropping in faster and faster, then the one photo. */
const FIRST = 0.5;
const BOUNCE = 0.24;
const REST = FIRST + 7 * BOUNCE + 0.3;
const weekAt = (w: number) => { 'worklet'; return w === 0 ? 0 : REST + 0.1 + (w < 2 ? 0 : 0.42 + (w - 2) * 0.17); };
const GROW = 4.5;
const END = GROW + 0.7;

const CELLS = PLAYED.flatMap((days, week) => days.map((day, k) => ({ week, day, n: PLAYED.slice(0, week).reduce((a, d) => a + d.length, 0) + k })));
const GAPS = PLAYED.flatMap((days, week) => DAYS.map((_, day) => ({ week, day })).filter(({ day }) => week === 0 || !days.includes(day)));

const share = (t: number, from: number, long: number) => { 'worklet'; return Math.min(1, Math.max(0, (t - from) / long)); };
const out = (p: number) => { 'worklet'; return 1 - (1 - p) ** 3; };
const both = (p: number) => { 'worklet'; return p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2; };
const spring = (p: number) => { 'worklet'; return p >= 1 ? 1 : 1 - Math.exp(-7 * p) * Math.cos(10 * p); };

interface Lay { left: number; pitchX: number; w: number; h: number; pitchY: number; top: number; first: number; star: { x: number; y: number; w: number; h: number } }

/**
 * The welcome's first page: what a group is, shown rather than said. The ball bounces across a week, a photo popping up on
 * each day played; seven more weeks fill in behind it; then one of those photos grows, the one they still talk about, with
 * the way in under it. The weeks are an example group's, and it says so.
 */
export function WeeksWall({ onStart, onNobody }: { onStart: () => void; onNobody: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const { width: screen, height } = useWindowDimensions();
  const width = Math.min(screen, ASK_MEASURE);
  const lay = useMemo<Lay>(() => {
    const top = space.top + 88;
    const pitchX = (width - 34) / 7;
    const pitchY = Math.min(77, (height - top - spacing.lg) / 8);
    const w = Math.min(pitchX - 4, ((pitchY - 5) * 44) / 66);
    const h = (w * 66) / 44;
    const wide = width - spacing.xl * 2;
    // Whole, at its own shape, and never so tall that the words under it have to scroll.
    const tall = Math.min(wide / 1.5, height * 0.34);
    return { left: 17 + pitchX / 2, pitchX, w, h, pitchY, top, first: Math.max(top + 60, height * 0.45), star: { x: width / 2, y: space.top + Math.max(0, height - 640) * 0.35 + tall / 2, w: tall * 1.5, h: tall } };
  }, [width, height, space.top]);

  const t = useSharedValue(0);
  const [weeks, setWeeks] = useState(0);
  const [grown, setGrown] = useState(false);
  const finish = () => { cancelAnimation(t); t.value = END; setWeeks(8); setGrown(true); };
  useEffect(() => {
    t.value = withTiming(END, { duration: END * 1000, easing: Easing.linear });
    const timers = [
      setTimeout(() => { setWeeks(1); haptics.tick(); }, (FIRST + 5 * BOUNCE) * 1000),
      ...[1, 2, 3, 4, 5, 6, 7].map((w) => setTimeout(() => { setWeeks(w + 1); haptics.tick(); }, (weekAt(w) + 0.18) * 1000)),
      setTimeout(() => { setGrown(true); haptics.landed(); }, (GROW + 0.4) * 1000),
    ];
    return () => { timers.forEach(clearTimeout); cancelAnimation(t); };
  }, [t]);

  const ball = useAnimatedStyle(() => {
    const p = (t.value - FIRST) / BOUNCE;
    const i = Math.floor(p);
    const u = p - i;
    const at = (d: number) => lay.left + d * lay.pitchX;
    const floor = lay.first - (lay.h * 1.1) / 2 - 9;
    if (p < 0) { const q = share(t.value, FIRST - 0.42, 0.42); return { opacity: q > 0 ? 1 : 0, transform: [{ translateX: -24 + (at(0) + 24) * q }, { translateY: floor - 180 * (1 - q * q) }, { rotate: `${t.value * 500}deg` }] }; }
    if (i < 6) return { opacity: 1, transform: [{ translateX: at(i) + lay.pitchX * u }, { translateY: floor - 58 * 4 * u * (1 - u) }, { rotate: `${t.value * 500}deg` }] };
    const q = share(t.value, FIRST + 6 * BOUNCE, 0.45);
    return { opacity: q < 1 ? 1 : 0, transform: [{ translateX: at(6) + 110 * q }, { translateY: floor - 190 * Math.sin(q * 1.7) }, { rotate: `${t.value * 500}deg` }] };
  });
  const letters = useAnimatedStyle(() => ({ opacity: share(t.value, 0.15, 0.25) * (1 - share(t.value, REST, 0.25)) }));

  return (
    <View style={styles.root}>
      <AskGlow strength={1.5} />
      <View style={[styles.column, { width }]}>
        {!grown ? (
          // A tap moves on to the end: nobody has to sit through it twice.
          <Pressable accessibilityRole="button" accessibilityLabel="An example group: eight weeks in a row. Tap to go on" onPress={finish} style={StyleSheet.absoluteFill}>
            {weeks ? (
              <Animated.View entering={FadeIn.duration(200)} style={[styles.count, { top: space.top - spacing.sm }]}>
                <Animated.Text key={weeks} entering={FadeInDown.duration(170).easing(EASE_OUT)} maxFontSizeMultiplier={1} style={styles.number}>{weeks}</Animated.Text>
                <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.inRow}>{weeks === 1 ? 'week in a row' : 'weeks in a row'}</Text>
              </Animated.View>
            ) : null}
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.example, { top: space.top + spacing.sm }]}>Example group</Text>
          </Pressable>
        ) : null}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Animated.View style={letters}>{DAYS.map((d, i) => <Text key={i} maxFontSizeMultiplier={1} style={[styles.letter, { left: lay.left + i * lay.pitchX - 20, top: lay.first + lay.h * 0.55 + 8 }]}>{d}</Text>)}</Animated.View>
          {GAPS.map((c) => <Gap key={`g${c.week}-${c.day}`} {...c} t={t} lay={lay} />)}
          {CELLS.map((c) => (c.week === STAR.week && c.day === STAR.day ? null : <Cell key={`${c.week}-${c.day}`} {...c} t={t} lay={lay} />))}
          <Star t={t} lay={lay} />
          <Animated.View style={[styles.ball, ball]}><Ball size={18} /></Animated.View>
        </View>
        {grown ? (
          <View style={[styles.said, { top: lay.star.y + lay.star.h / 2 + spacing.md, paddingBottom: space.footer }]}>
            <Animated.View entering={FadeInDown.delay(120).duration(380).easing(EASE_OUT)}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>The one you still talk about</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>Week 6, Saturday, in an example group</Text>
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(520).duration(460).easing(EASE_OUT)} exiting={FadeOut} style={styles.way}>
              <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>Play every week with the same few people</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>CourtSide keeps the weeks and the photos.</Text>
              <InkButton label="Start my group" onPress={onStart} style={styles.go} />
              <TextAction label="I don’t have anyone yet" tone="muted" onPress={onNobody} style={styles.nobody} />
            </Animated.View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Where a day stands: week 1 large in the middle at first, then the top row of the wall. */
function place(t: number, lay: Lay, week: number, day: number) {
  'worklet';
  const z = both(share(t, REST, 0.6));
  const row = lay.top + lay.h / 2 + week * lay.pitchY;
  return { x: lay.left + day * lay.pitchX, y: week === 0 ? lay.first + (row - lay.first) * z : row };
}

const Gap = React.memo(function Gap({ week, day, t, lay }: { week: number; day: number; t: SharedValue<number>; lay: Lay }) {
  const styles = useThemedStyles(styleDefinitions);
  const look = useAnimatedStyle(() => {
    const p = place(t.value, lay, week, day);
    return { opacity: out(share(t.value, week === 0 ? 0.15 + day * 0.04 : weekAt(week), 0.2)) * (1 - share(t.value, GROW, 0.35)), transform: [{ translateX: p.x - lay.w / 2 }, { translateY: p.y - lay.h / 2 }] };
  });
  return <Animated.View style={[styles.cell, styles.gap, { width: lay.w, height: lay.h }, look]} />;
});

const Cell = React.memo(function Cell({ week, day, n, t, lay }: { week: number; day: number; n: number; t: SharedValue<number>; lay: Lay }) {
  const styles = useThemedStyles(styleDefinitions);
  const at = week === 0 ? FIRST + day * BOUNCE : weekAt(week) + day * 0.018;
  const look = useAnimatedStyle(() => {
    const p = place(t.value, lay, week, day);
    const come = share(t.value, at, week === 0 ? 0.5 : 0.42);
    return {
      opacity: share(t.value, at, 0.1) * (1 - share(t.value, GROW, 0.35)),
      transform: [{ translateX: p.x - lay.w / 2 }, { translateY: p.y - lay.h / 2 - (week === 0 ? 0 : 90 * (1 - out(come))) }, { scale: week === 0 ? 0.3 + 0.7 * spring(come) : 1 }],
    };
  });
  return <Animated.View style={[styles.cell, { width: lay.w, height: lay.h }, look]}><Image source={WALL[(n * 7) % WALL.length]} style={styles.fill} contentFit="cover" accessible={false} /></Animated.View>;
});

/** The photo that grows: drawn at its full size, whole, and scaled down to its day until then. */
function Star({ t, lay }: { t: SharedValue<number>; lay: Lay }) {
  const styles = useThemedStyles(styleDefinitions);
  const at = weekAt(STAR.week) + STAR.day * 0.018;
  const look = useAnimatedStyle(() => {
    const p = place(t.value, lay, STAR.week, STAR.day);
    const g = both(share(t.value, GROW, 0.65));
    const w = interpolate(g, [0, 1], [lay.w, lay.star.w]);
    const h = interpolate(g, [0, 1], [lay.h, lay.star.h]);
    return {
      opacity: share(t.value, at, 0.1), width: w, height: h, borderRadius: interpolate(g, [0, 1], [8, 16]),
      transform: [{ translateX: p.x + (lay.star.x - p.x) * g - w / 2 }, { translateY: p.y + (lay.star.y - p.y) * g - h / 2 - 90 * (1 - out(share(t.value, at, 0.42))) }],
    };
  });
  return <Animated.View style={[styles.cell, look]}><Image source={STILL_TALKED_ABOUT} style={styles.fill} contentFit="cover" priority="high" accessibilityLabel="Two players shaking hands at the net" /></Animated.View>;
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  column: { flex: 1, alignSelf: 'center' },
  fill: { width: '100%', height: '100%' },
  cell: { position: 'absolute', left: 0, top: 0, borderRadius: corner(9), overflow: 'hidden' },
  gap: { backgroundColor: colors.surfaceAlt },
  ball: { position: 'absolute', left: -11, top: -11 },
  letter: { ...typography.smallStrong, position: 'absolute', width: 40, textAlign: 'center', color: colors.textMuted },
  count: { position: 'absolute', left: spacing.xl, flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  number: { ...typography.display, fontSize: 60, lineHeight: 68, color: colors.text, fontVariant: ['tabular-nums'] },
  inRow: { ...typography.bodyStrong, fontSize: 17, lineHeight: 24, color: colors.text },
  example: { ...typography.small, position: 'absolute', right: spacing.xl, color: colors.textMuted },
  said: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.xl },
  strong: { ...typography.bodyStrong, fontSize: 17, lineHeight: 23, color: colors.text },
  quiet: { ...typography.small, lineHeight: 19, color: colors.textMuted },
  way: { marginTop: 'auto' },
  title: { ...typography.display, fontSize: 26, lineHeight: 32, color: colors.text },
  lead: { ...typography.body, fontSize: 16, lineHeight: 23, color: colors.textMuted, marginTop: 4 },
  go: { alignSelf: 'stretch', marginTop: spacing.xl },
  nobody: { alignSelf: 'center', marginTop: spacing.sm },
});
