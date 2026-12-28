import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type AccessibilityActionEvent } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import type { Scale } from '@/features/players/ratingScales';
import { tick } from '@/lib/haptics';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, spacing, typography, withAlpha } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** What each level looks like on a court, in one plain line under its name. */
export const LEVEL_LINES: Record<string, string> = {
  'Learning to rally': 'New to it, or finding your swing.',
  'Consistent at medium pace': 'You keep a friendly rally going.',
  'Dependable strokes': 'You can aim, and you play full sets.',
  'Constructing points': 'You move people around to set up a point.',
  'Pace and spin on demand': 'You change speed and spin when you want to.',
  'A weapon and a plan': 'One shot people worry about, and a way to use it.',
  'Tournament standard': 'You compete often, and win.',
  'Sectional and above': 'You play for rankings.',
  'Starting out': 'New to it, or finding your swing.',
  Developing: 'You keep a friendly rally going.',
  'Club level': 'You play full sets and hold your own.',
  'Strong club player': 'One of the stronger players at most clubs.',
  Advanced: 'You compete often, and win.',
  'High-level competitor': 'You train and play tournaments all year.',
  Elite: 'Among the best around.',
  'Pro level': 'You play for a living, or could.',
};

const STEP = 0.5;
/** The strip's height, and the lowest and highest line in it. */
const TALL = 112;
const LOW = 16;
const HIGH = 100;
/** Room each side, so the grip stays whole at both ends. */
const INSET = 15;
const GRIP = 30;
const YEAR_GRIP = 24;

const heightAt = (t: number) => {
  'worklet';
  return LOW + (HIGH - LOW) * Math.pow(t, 1.35);
};

/**
 * Your level on a strip of lines that rise to the right: slide a finger along it (or tap a spot) and the number and its
 * words change as you go, with a click a step on a phone. The minus and plus each side of the number give the exact one
 * (a UTR's tenths), so nothing is ever typed. One slider to VoiceOver; the arrow keys move it on a computer.
 * Until it is touched nothing is picked: the grip waits part way, and no line is filled.
 */
export function LevelSlide({ system, scale, value, onChange }: { system: string; scale: Scale; value: number | null; onChange: (next: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const { height: tall } = useWindowDimensions();
  // The smallest phones: the number smaller and the strip closer, so the whole answer is on screen at once.
  const small = tall < 700;
  const [width, setWidth] = useState(0);
  const last = Math.round((scale.max - scale.min) / STEP);
  const span = Math.max(1, width - INSET * 2);
  const rest = 1 / 3;
  const share = value === null ? rest : (value - scale.min) / (scale.max - scale.min);
  const at = useSharedValue(share);
  const held = useSharedValue(0);
  const step = useSharedValue(-1);
  const holding = useRef(false);
  const latest = useRef({ onChange, min: scale.min });
  latest.current = { onChange, min: scale.min };
  const to = (i: number) => { tick(); latest.current.onChange(Number((latest.current.min + i * STEP).toFixed(1))); };
  const hold = (on: boolean) => { holding.current = on; };

  // Told from outside (a number typed, the other scale): glide there.
  useEffect(() => { if (!holding.current) at.value = still ? share : withTiming(share, { duration: 260, easing: EASE_OUT }); }, [share, still, at]);

  const gesture = useMemo(() => {
    const move = (x: number) => {
      'worklet';
      const t = Math.max(0, Math.min(1, (x - INSET) / span));
      at.value = t;
      const i = Math.round(t * last);
      if (i !== step.value) { step.value = i; runOnJS(to)(i); }
    };
    const pan = Gesture.Pan().activeOffsetX([-4, 4]).failOffsetY([-14, 14])
      .onStart((e) => { runOnJS(hold)(true); step.value = -1; held.value = withTiming(1, { duration: 140 }); move(e.x); })
      .onUpdate((e) => move(e.x))
      .onFinalize((_e, moved) => {
        held.value = withTiming(0, { duration: 180 });
        if (!moved) return;
        runOnJS(hold)(false);
        at.value = withTiming(Math.round(at.value * last) / last, { duration: 160, easing: EASE_OUT });
      });
    const press = Gesture.Tap().maxDuration(600).onEnd((e) => {
      const i = Math.round(Math.max(0, Math.min(1, (e.x - INSET) / span)) * last);
      at.value = withTiming(i / last, { duration: 220, easing: EASE_OUT });
      runOnJS(to)(i);
    });
    return Gesture.Exclusive(pan, press);
  }, [span, last]); // eslint-disable-line react-hooks/exhaustive-deps

  const none = value === null;
  const fill = useAnimatedStyle(() => ({ width: INSET + at.value * span }), [span]);
  const post = useAnimatedStyle(() => ({ height: heightAt(at.value) + 10, transform: [{ translateX: INSET + at.value * span - 1.5 }] }), [span]);
  const grip = useAnimatedStyle(() => ({ transform: [{ translateX: INSET + at.value * span - GRIP / 2 }, { scale: 1 + held.value * 0.14 }] }), [span]);

  const count = 45;
  const lines = (color: string) => width ? Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    return <View key={i} style={[styles.line, { left: INSET + t * span - 1.5, height: heightAt(t), backgroundColor: color }]} />;
  }) : null;

  // One step of the scale itself: half a point of NTRP, a tenth of UTR.
  const fine = system === 'UTR' ? 0.1 : 0.5;
  const by = (way: 1 | -1) => {
    tick();
    const from = none ? scale.min + Math.round(rest * last) * STEP : value;
    onChange(Number(Math.max(scale.min, Math.min(scale.max, none ? from : from + way * fine)).toFixed(1)));
  };
  const nudger = (way: 1 | -1) => {
    const end = !none && (way < 0 ? value <= scale.min : value >= scale.max);
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={way < 0 ? 'A little lower' : 'A little higher'} accessibilityState={{ disabled: end }} disabled={end} onPress={() => by(way)} style={({ pressed }) => [styles.nudge, end && styles.nudgeOff, pressed && { opacity: PRESS_DIM }]}>
        <Ionicons name={way < 0 ? 'remove' : 'add'} size={22} color={colors.text} />
      </Pressable>
    );
  };
  const index = none ? -1 : Math.round(share * last);
  const nudge = (by: 1 | -1) => to(Math.max(0, Math.min(last, index < 0 ? Math.round(rest * last) : index + by)));
  const band = none ? null : (scale.bands.find((b) => value <= b.upTo) ?? scale.bands[scale.bands.length - 1]).label;
  const said = band ? `${system} ${value!.toFixed(1)}, ${band}` : 'Not picked yet';
  const keys = Platform.OS === 'web' ? ({
    tabIndex: 0,
    onKeyDown: (e: { key: string; preventDefault: () => void }) => {
      const by = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
      if (by) { e.preventDefault(); nudge(by as 1 | -1); }
    },
  } as object) : null;

  return (
    <View>
      <View style={[styles.say, small && styles.saySmall]}>
        <View style={styles.figure}>
          {nudger(-1)}
          <Text accessibilityElementsHidden importantForAccessibility="no" aria-hidden maxFontSizeMultiplier={TextScale.CHROME} style={[styles.big, small && styles.bigSmall, none && styles.bigNone]}>{none ? '0.0' : value.toFixed(1)}</Text>
          {nudger(1)}
        </View>
        <Text accessibilityElementsHidden importantForAccessibility="no" aria-hidden maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>{band ?? 'Slide to your level'}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line1, small && styles.line1Small]}>{band ? LEVEL_LINES[band] : 'Or tap anywhere on the lines.'}</Text>
      </View>
      <GestureDetector gesture={gesture} touchAction="pan-y">
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Your level"
          accessibilityValue={{ text: said }}
          aria-valuetext={said}
          aria-valuemin={scale.min}
          aria-valuemax={scale.max}
          aria-valuenow={value ?? undefined}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e: AccessibilityActionEvent) => nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={[styles.strip, small && styles.stripSmall]}
          {...keys}
        >
          <View pointerEvents="none" style={styles.lines}>
            {lines(withAlpha(colors.text, 0.15))}
            {none ? null : <Animated.View style={[styles.fill, fill]}>{lines(colors.brand)}</Animated.View>}
            <Animated.View style={[styles.post, post, none && { backgroundColor: colors.textFaint }]} />
          </View>
          {width ? <Animated.View pointerEvents="none" style={[styles.grip, none && styles.gripNone, grip]} /> : null}
        </View>
      </GestureDetector>
      <View style={styles.ends} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.end}>New to it</Text>
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.end}>Pro</Text>
      </View>
    </View>
  );
}

/** The years on the slider: each of the first twenty, then in fives and tens. */
const YEARS = [...Array.from({ length: 21 }, (_, i) => i), 25, 30, 40, 50];

/** Years playing on a slider under its own name: nothing to type. Empty until it is touched. */
export function YearsSlide({ value, max, onChange }: { value: number | null; /** The most a teen can have played. */ max: number; onChange: (next: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const stops = useMemo(() => YEARS.filter((y) => y <= max), [max]);
  const last = stops.length - 1;
  const [width, setWidth] = useState(0);
  const span = Math.max(1, width - INSET * 2);
  const index = value === null ? -1 : stops.reduce((best, y, i) => (Math.abs(y - value) < Math.abs(stops[best] - value) ? i : best), 0);
  const share = Math.max(0, index) / last;
  const at = useSharedValue(share);
  const step = useSharedValue(-1);
  const holding = useRef(false);
  const latest = useRef(onChange);
  latest.current = onChange;
  const to = (i: number) => { tick(); latest.current(stops[i]); };
  const hold = (on: boolean) => { holding.current = on; };
  useEffect(() => { if (!holding.current) at.value = still ? share : withTiming(share, { duration: 220, easing: EASE_OUT }); }, [share, still, at]);
  const gesture = useMemo(() => {
    const move = (x: number) => {
      'worklet';
      const t = Math.max(0, Math.min(1, (x - INSET) / span));
      at.value = t;
      const i = Math.round(t * last);
      if (i !== step.value) { step.value = i; runOnJS(to)(i); }
    };
    const pan = Gesture.Pan().activeOffsetX([-4, 4]).failOffsetY([-14, 14])
      .onStart((e) => { runOnJS(hold)(true); step.value = -1; move(e.x); })
      .onUpdate((e) => move(e.x))
      .onFinalize((_e, moved) => { if (moved) { runOnJS(hold)(false); at.value = withTiming(Math.round(at.value * last) / last, { duration: 160, easing: EASE_OUT }); } });
    const press = Gesture.Tap().maxDuration(600).onEnd((e) => {
      const i = Math.round(Math.max(0, Math.min(1, (e.x - INSET) / span)) * last);
      at.value = withTiming(i / last, { duration: 200, easing: EASE_OUT });
      runOnJS(to)(i);
    });
    return Gesture.Exclusive(pan, press);
  }, [span, last, stops]); // eslint-disable-line react-hooks/exhaustive-deps
  const fill = useAnimatedStyle(() => ({ width: YEAR_GRIP / 2 + at.value * span }), [span]);
  const grip = useAnimatedStyle(() => ({ transform: [{ translateX: INSET + at.value * span - YEAR_GRIP / 2 }] }), [span]);
  const said = value === null ? 'Not set' : value === 0 ? 'Under 1' : value === 1 ? '1 year' : `${value} years`;
  const nudge = (way: 1 | -1) => to(Math.max(0, Math.min(last, index + way)));
  const keys = Platform.OS === 'web' ? ({
    tabIndex: 0,
    onKeyDown: (e: { key: string; preventDefault: () => void }) => {
      const way = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
      if (way) { e.preventDefault(); nudge(way as 1 | -1); }
    },
  } as object) : null;
  return (
    <View style={styles.years}>
      <View style={styles.yearsHead} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.stepName}>Years playing</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.yearsSaid, value === null && styles.yearsNone]}>{value === null ? 'Slide' : said}</Text>
      </View>
      <GestureDetector gesture={gesture} touchAction="pan-y">
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="How many years have you played?"
          accessibilityValue={{ text: said }}
          aria-valuetext={said}
          aria-valuemin={0}
          aria-valuemax={stops[last]}
          aria-valuenow={value ?? undefined}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e: AccessibilityActionEvent) => nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={styles.yearsStrip}
          {...keys}
        >
          <View pointerEvents="none" style={styles.yearsTrack}>{value === null ? null : <Animated.View style={[styles.yearsFill, fill]} />}</View>
          {width ? <Animated.View pointerEvents="none" style={[styles.yearsGrip, value === null && styles.gripNone, grip]} /> : null}
        </View>
      </GestureDetector>
    </View>
  );
}

/** The levels in plain words, low to high: the one tapped opens up, with its number large and a line on what it means. */
export function LevelSteps({ levels, value, system, onChange }: { levels: { label: string; value: number }[]; value: number | null; system: string; onChange: (next: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const at = value === null ? -1 : levels.findIndex((l, i) => value <= l.value || i === levels.length - 1);
  return (
    <View accessibilityRole="radiogroup" aria-label="Your level" style={styles.steps}>
      {levels.map((l, i) => {
        const on = i === at;
        return (
          <Pressable key={l.label} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} aria-checked={on} accessibilityLabel={`${l.label}, ${system} ${l.value.toFixed(1)}. ${LEVEL_LINES[l.label] ?? ''}`} onPress={() => onChange(l.value)} style={({ pressed }) => [styles.step, on && styles.stepOn, pressed && { opacity: PRESS_DIM }]}>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.stepNumber, on && styles.stepNumberOn]}>{(on && value !== null ? value : l.value).toFixed(1)}</Text>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.stepName, on && styles.stepNameOn]}>{l.label}</Text>
              {on ? <Animated.Text entering={still ? undefined : FadeIn.duration(220)} maxFontSizeMultiplier={TextScale.CARD} style={styles.stepLine}>{LEVEL_LINES[l.label]}</Animated.Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  say: { alignItems: 'center', paddingTop: spacing.lg },
  big: { ...font('500'), fontSize: 92, lineHeight: 98, letterSpacing: -4, color: colors.text, textAlign: 'center', fontVariant: ['tabular-nums'] },
  saySmall: { paddingTop: 0, marginTop: -spacing.xs },
  bigSmall: { fontSize: 60, lineHeight: 66, letterSpacing: -2.4, minWidth: 124 },
  figure: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', maxWidth: 320 },
  nudge: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong },
  nudgeOff: { opacity: 0.35 },
  bigNone: { color: withAlpha(colors.text, 0.14) },
  name: { ...typography.title, fontSize: 21, lineHeight: 27, color: colors.text, textAlign: 'center' },
  // Two lines' room, so the strip stays where it is as the words change.
  line1: { ...typography.body, fontSize: 16, lineHeight: 22, minHeight: 44, marginTop: 4, color: colors.textMuted, textAlign: 'center' },
  line1Small: { fontSize: 14, lineHeight: 19, minHeight: 20, marginTop: 0 },
  strip: { height: TALL + GRIP + 8, marginTop: spacing.md, marginHorizontal: -INSET + 1, cursor: 'grab' as never, ...(Platform.OS === 'web' ? ({ userSelect: 'none' } as object) : null) },
  stripSmall: { marginTop: -spacing.sm },
  lines: { position: 'absolute', left: 0, right: 0, top: 0, height: TALL },
  line: { position: 'absolute', bottom: 0, width: 3, borderRadius: 1.5 },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
  post: { position: 'absolute', left: 0, bottom: 0, width: 3, borderRadius: 1.5, backgroundColor: colors.text },
  grip: { position: 'absolute', left: 0, top: TALL + 2, width: GRIP, height: GRIP, borderRadius: GRIP / 2, backgroundColor: colors.text, borderWidth: 9, borderColor: colors.text },
  gripNone: { backgroundColor: colors.bg },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs },
  end: { ...typography.small, color: colors.textMuted },
  years: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.lg, paddingBottom: spacing.xs },
  yearsHead: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  yearsSaid: { ...typography.body, ...font('600'), fontSize: 16, lineHeight: 22, color: colors.text, fontVariant: ['tabular-nums'] },
  yearsNone: { ...font('400'), color: colors.textMuted },
  yearsStrip: { height: 44, justifyContent: 'center', marginHorizontal: YEAR_GRIP / 2 - INSET, cursor: 'grab' as never, ...(Platform.OS === 'web' ? ({ userSelect: 'none' } as object) : null) },
  yearsTrack: { height: 4, borderRadius: 2, marginHorizontal: INSET - YEAR_GRIP / 2, overflow: 'hidden', backgroundColor: withAlpha(colors.text, 0.13) },
  yearsFill: { height: 4, borderRadius: 2, backgroundColor: colors.brand },
  yearsGrip: { position: 'absolute', left: 0, top: (44 - YEAR_GRIP) / 2, width: YEAR_GRIP, height: YEAR_GRIP, borderRadius: YEAR_GRIP / 2, backgroundColor: colors.text, borderWidth: 7, borderColor: colors.text },
  steps: { marginTop: spacing.sm, marginHorizontal: -spacing.md },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, minHeight: 46, paddingHorizontal: spacing.md, borderRadius: 14 },
  stepOn: { minHeight: 84, backgroundColor: withAlpha(colors.brand, 0.1) },
  stepNumber: { ...font('500'), width: 62, fontSize: 18, lineHeight: 24, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  stepNumberOn: { fontSize: 36, lineHeight: 42, letterSpacing: -1.2, color: colors.brand },
  stepName: { ...typography.body, fontSize: 16, lineHeight: 22, color: colors.text },
  stepNameOn: { ...font('600') },
  stepLine: { ...typography.small, fontSize: 14, lineHeight: 19, marginTop: 2, color: colors.textMuted },
});
