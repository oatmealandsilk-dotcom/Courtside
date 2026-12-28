import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { plainFoot } from '@/components/plain/Plain';
import { ASK_MEASURE, AskProgress } from '@/features/onboarding/ask/AskPage';
import { CREAM, DEEP } from '@/features/onboarding/ask/CourtPick';
import { COURT_FOCUS, COURT_PHOTOS } from '@/features/onboarding/ask/courtPhotos';
import type { SetupCount } from '@/features/onboarding/setupCount';
import { SCALES } from '@/features/players/ratingScales';
import type { SurfacePreference } from '@/data/types';
import { tap, tick } from '@/lib/haptics';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { buttonShape, colors, font, spacing, typography, withAlpha } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

export type System = 'NTRP' | 'UTR';

/**
 * Four answers in the words people use, each standing for a rating. None is above the line that needs a check
 * (ratingProof), so nobody's number is held back for a tap; a higher one is given through "I know my rating".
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

/** How long a tapped answer shows before the next question. */
const SEEN_MS = 380;

/** The exact number for someone who knows it: the scale, then minus and plus. Held down, it keeps going. */
function Known({ system, rating, onSystem, onRating, onPhoto = false }: { system: System; rating: number; onSystem: (next: System) => void; onRating: (next: number) => void; onPhoto?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const scale = SCALES[system];
  const by = system === 'UTR' ? 0.1 : 0.5;
  const now = useRef(rating);
  now.current = rating;
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = () => { if (timer.current) clearInterval(timer.current); timer.current = null; };
  useEffect(() => stop, []);
  const go = (way: 1 | -1) => { const next = Number(Math.max(scale.min, Math.min(scale.max, now.current + way * by)).toFixed(1)); if (next === now.current) { stop(); return; } now.current = next; tick(); onRating(next); };
  const ink = onPhoto ? CREAM : colors.text;
  const button = (way: 1 | -1) => (
    <Pressable accessibilityRole="button" accessibilityLabel={way < 0 ? 'Lower' : 'Higher'} onPress={() => go(way)} onLongPress={() => { stop(); timer.current = setInterval(() => go(way), 70); }} onPressOut={stop} delayLongPress={320} style={({ pressed }) => [styles.round, { borderColor: withAlpha(ink, 0.34) }, pressed && { opacity: PRESS_DIM }]}>
      <Ionicons name={way < 0 ? 'remove' : 'add'} size={24} color={ink} />
    </Pressable>
  );
  return (
    <View>
      <View style={styles.systems} accessibilityRole="radiogroup" aria-label="Rating system">
        {(['NTRP', 'UTR'] as const).map((s) => (
          <Pressable key={s} accessibilityRole="radio" accessibilityState={{ checked: s === system }} aria-checked={s === system} accessibilityLabel={s} onPress={() => onSystem(s)} style={[styles.system, { borderColor: s === system ? ink : 'transparent' }]}>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.systemText, { color: s === system ? ink : withAlpha(ink, 0.6) }]}>{s}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.known}>
        {button(-1)}
        <Text accessibilityLiveRegion="polite" accessibilityLabel={`${system} ${rating.toFixed(1)}`} maxFontSizeMultiplier={TextScale.CHROME} style={[styles.knownNumber, { color: ink }]}>{rating.toFixed(1)}</Text>
        {button(1)}
      </View>
    </View>
  );
}

/**
 * Your level, then how long you have played, over the court just picked: four plain answers each, and a tap on one goes
 * on to the next question, the court coming a little closer each time.
 */
export function TapPhoto({ surface, count, system, rating, picked, years, note, onSystem, onRating, onYears, onBack, onDone }: {
  surface: SurfacePreference;
  count: SetupCount | null;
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
  onDone: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const still = useReducedMotion();
  const [at, setAt] = useState<'level' | 'years'>('level');
  const [knows, setKnows] = useState(false);
  const near = useSharedValue(1);
  useEffect(() => { const to = at === 'level' ? 1.14 : 1.34; near.value = still ? to : withTiming(to, { duration: 1100, easing: Easing.out(Easing.cubic) }); }, [at, still, near]);
  const photo = useAnimatedStyle(() => ({ transform: [{ scale: near.value }] }));
  const later = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (later.current) clearTimeout(later.current); }, []);
  const then = (next: () => void) => { if (later.current) clearTimeout(later.current); later.current = setTimeout(next, still ? 120 : SEEN_MS); };
  const level = picked && system === 'NTRP' ? LEVELS.findIndex((l) => l.rating === rating) : -1;
  const rise = (i: number) => (still ? undefined : FadeInDown.delay(60 + i * 55).duration(420).easing(EASE_OUT));
  const back = () => { if (knows) setKnows(false); else if (at === 'years') setAt('level'); else onBack(); };
  const rows = at === 'level'
    ? LEVELS.map((l, i) => ({ key: l.name, name: l.name, line: l.line as string | undefined, on: i === level, pick: () => { tap(); onSystem('NTRP'); onRating(l.rating); then(() => setAt('years')); } }))
    : YEARS_PLAYED.map((y) => ({ key: y.name, name: y.name, line: undefined as string | undefined, on: y.value === years, pick: () => { tap(); onYears(y.value); then(onDone); } }));
  return (
    <View style={styles.root}>
      <StatusBar style="light" animated />
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        <Animated.View style={[StyleSheet.absoluteFill, photo]}>
          <Image source={COURT_PHOTOS[surface]} style={styles.photo} contentFit="cover" contentPosition={{ top: COURT_FOCUS[surface], left: '50%' }} priority="high" />
        </Animated.View>
        <LinearGradient colors={['rgba(16,34,25,0.34)', 'rgba(16,34,25,0)']} style={styles.shadeTop} />
        <LinearGradient colors={['rgba(16,34,25,0)', 'rgba(16,34,25,0.7)', 'rgba(16,34,25,0.92)']} locations={[0, 0.38, 1]} style={styles.shadeFoot} />
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} bounces={false} showsVerticalScrollIndicator={false}>
        <View key={`${at}${knows}`} style={[styles.column, { paddingTop: space.header + 60, paddingBottom: plainFoot(space.footer - spacing.md) }]}>
          <Animated.View entering={rise(0)}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{knows ? 'Your rating' : at === 'level' ? 'How good are you?' : 'How long have you played?'}</Text>
          </Animated.View>
          {knows ? (
            <Animated.View entering={rise(1)}>
              <Known system={system} rating={rating} onSystem={onSystem} onRating={onRating} onPhoto />
              {note ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>{note}</Text> : null}
              <Pressable accessibilityRole="button" accessibilityLabel="Continue" onPress={() => { onRating(rating); setKnows(false); setAt('years'); }} style={({ pressed }) => [styles.go, pressed && { opacity: PRESS_DIM }]}>
                <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.goText}>Continue</Text>
              </Pressable>
            </Animated.View>
          ) : (
            <View accessibilityRole="radiogroup" style={styles.rows}>
              {rows.map((r, i) => (
                <Animated.View key={r.key} entering={rise(i + 1)}>
                  <Pressable accessibilityRole="radio" accessibilityState={{ checked: r.on }} aria-checked={r.on} accessibilityLabel={r.line ? `${r.name}. ${r.line}` : r.name} onPress={r.pick} style={({ pressed }) => [styles.row, r.on && styles.rowOn, pressed && { opacity: PRESS_DIM }]}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.rowName, r.on && { color: DEEP }]}>{r.name}</Text>
                    {r.line ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.rowLine, r.on && { color: DEEP }]}>{r.line}</Text> : null}
                  </Pressable>
                </Animated.View>
              ))}
              <Animated.View entering={rise(5)}>
                <Pressable accessibilityRole="button" onPress={at === 'level' ? () => setKnows(true) : onDone} style={({ pressed }) => [styles.quiet, pressed && { opacity: PRESS_DIM }]}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietText}>{at === 'level' ? 'I know my NTRP or UTR' : 'Skip'}</Text>
                </Pressable>
              </Animated.View>
            </View>
          )}
        </View>
      </ScrollView>
      <View style={[styles.bar, { top: space.header - spacing.sm }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={back} style={styles.back}><Ionicons name="chevron-back" size={24} color={CREAM} /></Pressable>
        {count ? <AskProgress count={count} onPhoto /> : null}
        <View style={{ width: 44 }} />
      </View>
    </View>
  );
}

/** The same two questions on the plain page, one under the other: large words, the one tapped in ink. */
export function TapPlain({ system, rating, picked, years, onSystem, onRating, onYears }: { system: System; rating: number; picked: boolean; years: number | undefined; onSystem: (next: System) => void; onRating: (next: number) => void; onYears: (next: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const [knows, setKnows] = useState(false);
  const level = picked && system === 'NTRP' ? LEVELS.findIndex((l) => l.rating === rating) : -1;
  return (
    <View>
      {knows ? <View style={{ marginTop: spacing.sm }}><Known system={system} rating={rating} onSystem={onSystem} onRating={onRating} /></View> : (
        <View accessibilityRole="radiogroup" aria-label="Your level">
          {LEVELS.map((l, i) => {
            const on = i === level;
            return (
              <Pressable key={l.name} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${l.name}. ${l.line}`} onPress={() => { tap(); onSystem('NTRP'); onRating(l.rating); }} style={({ pressed }) => [styles.word, pressed && { opacity: PRESS_DIM }]}>
                <View style={{ flex: 1 }}>
                  <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.wordName, picked && !on && styles.wordQuiet]}>{l.name}</Text>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.wordLine}>{l.line}</Text>
                </View>
                {on ? <Animated.View entering={still ? undefined : FadeIn.duration(180)}><Ionicons name="checkmark-circle" size={28} color={colors.brand} /></Animated.View> : null}
              </Pressable>
            );
          })}
        </View>
      )}
      <Pressable accessibilityRole="button" onPress={() => { if (!knows) onRating(rating); setKnows((k) => !k); }} style={({ pressed }) => [styles.link, pressed && { opacity: PRESS_DIM }]}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>{knows ? 'Pick in words instead' : 'I know my NTRP or UTR'}</Text>
      </Pressable>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.ask}>How long have you played?</Text>
      <View accessibilityRole="radiogroup" aria-label="How long have you played?" style={styles.spans}>
        {YEARS_PLAYED.map((y) => {
          const on = y.value === years;
          return (
            <Pressable key={y.name} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={y.name} onPress={() => { tap(); onYears(y.value); }} style={({ pressed }) => [styles.span, on && styles.spanOn, pressed && { opacity: PRESS_DIM }]}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.spanText, on && { ...font('600'), color: colors.bg }]}>{y.name}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: DEEP, overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  shadeTop: { position: 'absolute', left: 0, right: 0, top: 0, height: 130 },
  shadeFoot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '74%' },
  bar: { position: 'absolute', left: 0, right: 0, height: 40, flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: ASK_MEASURE, marginHorizontal: 'auto', paddingHorizontal: spacing.xl },
  back: { width: 44, height: 40, marginLeft: -9, marginRight: 9, justifyContent: 'center' },
  column: { flexGrow: 1, justifyContent: 'flex-end', width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl },
  title: { ...typography.display, fontSize: 32, lineHeight: 38, color: CREAM },
  rows: { gap: spacing.sm, marginTop: spacing.lg },
  row: { minHeight: 62, justifyContent: 'center', paddingHorizontal: spacing.lg, paddingVertical: 9, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,253,246,0.26)', backgroundColor: 'rgba(16,34,25,0.38)' },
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
  word: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 70 },
  wordName: { ...font('600'), fontSize: 26, lineHeight: 32, letterSpacing: -0.7, color: colors.text },
  wordQuiet: { color: withAlpha(colors.text, 0.42) },
  wordLine: { ...typography.body, fontSize: 15, lineHeight: 20, color: colors.textMuted },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { ...font('500'), fontSize: 15, lineHeight: 20, color: colors.brand },
  ask: { ...typography.title, fontSize: 19, lineHeight: 25, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.md },
  spans: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  span: { flexBasis: '47%', flexGrow: 1, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.text, 0.055) },
  spanOn: { backgroundColor: colors.text },
  spanText: { ...typography.body, fontSize: 16, lineHeight: 21, color: colors.text },
});
