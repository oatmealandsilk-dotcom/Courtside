import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Press } from '@/components/Press';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { plainFoot } from '@/components/plain/Plain';
import { ASK_MEASURE, AskProgress } from '@/features/onboarding/ask/AskPage';
import { CREAM, DEEP } from '@/features/onboarding/ask/CourtPick';
import { useCourtNear, useOnCourt } from '@/features/onboarding/ask/CourtStage';
import type { SetupCount } from '@/features/onboarding/setupCount';
import { SCALES } from '@/features/players/ratingScales';
import { tap, tick } from '@/lib/haptics';
import { useAndroidBack } from '@/lib/androidBack';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { buttonShape, font, spacing, typography, withAlpha } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

export type System = 'NTRP' | 'UTR';

/**
 * Four answers in the words people use, each standing for a rating. None is above the line that needs a check
 * (ratingProof), so nobody's number is held back for a tap; a higher one is given through "I know my NTRP or UTR".
 */
export const LEVELS = [
  { name: 'Just starting', line: 'Learning the strokes', rating: 2.5 },
  { name: 'Casual', line: 'I can rally and play sets', rating: 3.5 },
  { name: 'Good', line: 'I play often and win my share', rating: 4.0 },
  { name: 'Very good', line: 'I play leagues or tournaments', rating: 4.5 },
] as const;

/** How long, as the ranges a profile already knows (format: experienceLabel). */
export const YEARS_PLAYED = [
  { name: 'Under a year', value: 0 },
  { name: '1–3 years', value: 2 },
  { name: '4–9 years', value: 6 },
  { name: '10+ years', value: 12 },
] as const;

/** The range a number of years is in. */
export const yearsRangeOf = (years: number) => (years < 1 ? 0 : years < 4 ? 2 : years < 10 ? 6 : 12);

/** How long a tapped answer shows before the next question. */
const SEEN_MS = 320;
/** How long the last question takes to go. */
const LEAVE_MS = 160;
/** How long a fresh question lets taps go, so a double tap on one never answers the next. */
const FRESH_MS = 420;

/** The exact number for someone who knows it: the scale, then minus and plus. Held down, it keeps going. */
function Known({ system, rating, onSystem, onRating }: { system: System; rating: number; onSystem: (next: System) => void; onRating: (next: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const scale = SCALES[system];
  const by = system === 'UTR' ? 0.1 : 0.5;
  const now = useRef(rating);
  now.current = rating;
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = () => { if (timer.current) clearInterval(timer.current); timer.current = null; };
  useEffect(() => stop, []);
  const go = (way: 1 | -1) => { const next = Number(Math.max(scale.min, Math.min(scale.max, now.current + way * by)).toFixed(1)); if (next === now.current) { stop(); return; } now.current = next; tick(); onRating(next); };
  const button = (way: 1 | -1) => (
    <Pressable accessibilityRole="button" accessibilityLabel={way < 0 ? 'Lower' : 'Higher'} onPress={() => go(way)} onLongPress={() => { stop(); timer.current = setInterval(() => go(way), 70); }} onPressOut={stop} delayLongPress={320} style={({ pressed }) => [styles.round, { borderColor: withAlpha(CREAM, 0.34) }, pressed && { opacity: PRESS_DIM }]}>
      <Ionicons name={way < 0 ? 'remove' : 'add'} size={24} color={CREAM} />
    </Pressable>
  );
  return (
    <View>
      <View style={styles.systems} accessibilityRole="radiogroup" aria-label="Rating system">
        {(['NTRP', 'UTR'] as const).map((s) => (
          <Press key={s} accessibilityRole="radio" accessibilityState={{ checked: s === system }} aria-checked={s === system} accessibilityLabel={s} onPress={() => onSystem(s)} style={[styles.system, { borderColor: s === system ? CREAM : 'transparent' }]}>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.systemText, { color: s === system ? CREAM : withAlpha(CREAM, 0.6) }]}>{s}</Text>
          </Press>
        ))}
      </View>
      <View style={styles.known}>
        {button(-1)}
        <Text accessibilityLiveRegion="polite" accessibilityLabel={`${system} ${rating.toFixed(1)}`} maxFontSizeMultiplier={TextScale.CHROME} style={[styles.knownNumber, { color: CREAM }]}>{rating.toFixed(1)}</Text>
        {button(1)}
      </View>
    </View>
  );
}

/**
 * Your level, then how long you have played, over the court just picked: four plain answers each, and a tap on one goes
 * on to the next question, the court coming a little closer each time.
 */
export function TapPick({ count, title, startAt, system, rating, picked, years, note, onSystem, onRating, onYears, onBack, backRef, onDone }: {
  count: SetupCount | null;
  title: string;
  /** Coming back from the page after: the second question, the one just left. */
  startAt: 'level' | 'years';
  system: System;
  rating: number;
  /** A level was given already (coming back). */
  picked: boolean;
  years: number | undefined;
  note?: string;
  onSystem: (next: System) => void;
  onRating: (next: number) => void;
  onYears: (next: number) => void;
  onBack: () => void;
  /** Handed this page's own way back, for the browser's Back (the page around it holds that). */
  backRef?: { current: (() => void) | null };
  onDone: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const still = useReducedMotion();
  const [at, setAt] = useState<'level' | 'years'>(startAt);
  const [knows, setKnows] = useState(false);
  useCourtNear(at === 'level' ? 1.14 : 1.34);
  const seen = useSharedValue(1);
  const words = useAnimatedStyle(() => ({ opacity: seen.value }));
  const later = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (later.current) clearTimeout(later.current); }, []);
  const drop = () => { if (later.current) clearTimeout(later.current); later.current = null; seen.value = 1; };
  const freshAt = useRef(Date.now());
  // The last question fades before the next one comes up.
  const show = (next: 'level' | 'years') => {
    drop();
    freshAt.current = Date.now();
    const turn = () => { seen.value = 1; setKnows(false); setAt(next); };
    if (still) { turn(); return; }
    seen.value = withTiming(0, { duration: LEAVE_MS });
    later.current = setTimeout(turn, LEAVE_MS);
  };
  const early = () => Date.now() - freshAt.current < FRESH_MS;
  const then = (next: () => void) => { drop(); later.current = setTimeout(next, still ? 120 : SEEN_MS); };
  const level = picked && system === 'NTRP' ? LEVELS.findIndex((l) => l.rating === rating) : -1;
  // Their own number, not one of the four answers.
  const ownNumber = picked && level < 0;
  const rise = (i: number) => (still ? undefined : FadeInDown.delay(60 + i * 55).duration(420).easing(EASE_OUT));
  const back = () => { drop(); if (knows) setKnows(false); else if (at === 'years') show('level'); else onBack(); };
  useAndroidBack(() => { back(); return true; }, useOnCourt());
  if (backRef) backRef.current = back;
  const rows = at === 'level'
    ? LEVELS.map((l, i) => ({ key: l.name, name: l.name, line: l.line as string | undefined, on: i === level, pick: () => { if (early()) return; tap(); onSystem('NTRP'); onRating(l.rating); then(() => show('years')); } }))
    : YEARS_PLAYED.map((y) => ({ key: y.name, name: y.name, line: undefined as string | undefined, on: y.value === years, pick: () => { if (early()) return; tap(); onYears(y.value); then(onDone); } }));
  return (
    <View style={styles.root}>
      <StatusBar style="light" animated />
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        <LinearGradient colors={['rgba(16,34,25,0.34)', 'rgba(16,34,25,0)']} style={styles.shadeTop} />
        <LinearGradient colors={['rgba(16,34,25,0)', 'rgba(16,34,25,0.7)', 'rgba(16,34,25,0.92)']} locations={[0, 0.38, 1]} style={styles.shadeFoot} />
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} bounces={false} showsVerticalScrollIndicator={false}>
        <Animated.View key={`${at}${knows}`} style={[styles.column, words, { paddingTop: space.header + 60, paddingBottom: plainFoot(space.footer - spacing.md) }]}>
          <Animated.View entering={rise(0)}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{knows ? 'Your rating' : at === 'level' ? title : 'How long have you played?'}</Text>
          </Animated.View>
          {knows ? (
            <Animated.View entering={rise(1)}>
              <Known system={system} rating={rating} onSystem={onSystem} onRating={onRating} />
              {note ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>{note}</Text> : null}
              <Pressable accessibilityRole="button" accessibilityLabel="Continue" onPress={() => { tap(); onRating(rating); show('years'); }} style={({ pressed }) => [styles.go, pressed && { opacity: PRESS_DIM }]}>
                <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.goText}>Continue</Text>
              </Pressable>
            </Animated.View>
          ) : (
            <View style={styles.rows}>
              {/* The number, for the many who know theirs: first, as a button like the answers (Dec 28, owner: "it's just tucked away"). */}
              {at === 'level' ? (
                <Animated.View entering={rise(1)}>
                  <Pressable accessibilityRole="button" accessibilityState={{ selected: ownNumber }} accessibilityLabel={ownNumber ? `Your rating: ${system} ${rating.toFixed(1)}. Change it` : 'I know my NTRP or UTR'} onPress={() => { if (early()) return; tap(); drop(); setKnows(true); }} style={({ pressed }) => [styles.row, styles.knowRow, ownNumber && styles.rowOn, pressed && { opacity: PRESS_DIM }]}>
                    <View style={{ flex: 1 }}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.rowName, ownNumber && { color: DEEP }]}>{ownNumber ? `${system} ${rating.toFixed(1)}` : 'I know my NTRP or UTR'}</Text>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.rowLine, ownNumber && { color: DEEP }]}>{ownNumber ? 'Your rating' : 'Enter my number'}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={ownNumber ? DEEP : CREAM} />
                  </Pressable>
                </Animated.View>
              ) : null}
              {rows.map((r, i) => (
                <Animated.View key={r.key} entering={rise(at === 'level' ? i + 2 : i + 1)}>
                  <Pressable accessibilityRole="button" accessibilityState={{ selected: r.on }} accessibilityLabel={r.line ? `${r.name}. ${r.line}` : r.name} onPress={r.pick} style={({ pressed }) => [styles.row, r.on && styles.rowOn, pressed && { opacity: PRESS_DIM }]}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.rowName, r.on && { color: DEEP }]}>{r.name}</Text>
                    {r.line ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.rowLine, r.on && { color: DEEP }]}>{r.line}</Text> : null}
                  </Pressable>
                </Animated.View>
              ))}
              {at === 'years' ? (
                <Animated.View entering={rise(5)}>
                  <Pressable accessibilityRole="button" onPress={() => { if (early()) return; drop(); onDone(); }} style={({ pressed }) => [styles.quiet, pressed && { opacity: PRESS_DIM }]}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietText}>{years === undefined ? 'Skip' : 'Continue'}</Text>
                  </Pressable>
                </Animated.View>
              ) : null}
            </View>
          )}
        </Animated.View>
      </ScrollView>
      <View style={[styles.bar, { top: space.header - spacing.sm }]}>
        <Press accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={() => { if (!early()) back(); }} style={styles.back}><Ionicons name="chevron-back" size={24} color={CREAM} /></Press>
        {count ? <AskProgress count={count} onPhoto /> : null}
        <View style={{ width: 44 }} />
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  shadeTop: { position: 'absolute', left: 0, right: 0, top: 0, height: 130 },
  shadeFoot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '74%' },
  bar: { position: 'absolute', left: 0, right: 0, height: 40, flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: ASK_MEASURE, marginHorizontal: 'auto', paddingHorizontal: spacing.xl },
  back: { width: 44, height: 40, marginLeft: -9, marginRight: 9, justifyContent: 'center' },
  column: { flexGrow: 1, justifyContent: 'flex-end', width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl },
  title: { ...typography.display, fontSize: 32, lineHeight: 38, color: CREAM },
  rows: { gap: spacing.sm, marginTop: spacing.lg },
  row: { minHeight: 62, justifyContent: 'center', paddingHorizontal: spacing.lg, paddingVertical: 9, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,253,246,0.26)', backgroundColor: 'rgba(16,34,25,0.38)' },
  knowRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderColor: 'rgba(255,253,246,0.7)' },
  rowOn: { backgroundColor: CREAM, borderColor: CREAM },
  rowName: { ...font('600'), fontSize: 18, lineHeight: 23, letterSpacing: -0.2, color: CREAM },
  rowLine: { ...typography.small, fontSize: 14, lineHeight: 19, color: 'rgba(255,253,246,0.8)' },
  quiet: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  quietText: { ...font('500'), fontSize: 15, lineHeight: 20, color: 'rgba(255,253,246,0.86)' },
  note: { ...typography.small, fontSize: 14, lineHeight: 19, color: 'rgba(255,253,246,0.8)', marginBottom: spacing.lg, textAlign: 'center' },
  go: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: buttonShape.radius, backgroundColor: CREAM },
  goText: { ...font('600'), fontSize: 16, lineHeight: 21, color: DEEP },
  systems: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl, marginTop: spacing.md },
  system: { minHeight: 40, justifyContent: 'center', borderBottomWidth: 2 },
  systemText: { ...font('600'), fontSize: 16, lineHeight: 21 },
  known: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: spacing.lg },
  knownNumber: { ...font('500'), fontSize: 80, lineHeight: 88, letterSpacing: -3, fontVariant: ['tabular-nums'] },
  round: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
