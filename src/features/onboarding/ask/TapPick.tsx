import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { plainFoot } from '@/components/plain/Plain';
import { ASK_MEASURE, AskProgress } from '@/features/onboarding/ask/AskPage';
import { CREAM, DEEP } from '@/features/onboarding/ask/CourtPick';
import { useCourtNear, useOnCourt } from '@/features/onboarding/ask/CourtStage';
import type { SetupCount } from '@/features/onboarding/setupCount';
import { needsProof } from '@/features/players/ratingProof';
import { SCALES } from '@/features/players/ratingScales';
import { tap } from '@/lib/haptics';
import { useAndroidBack } from '@/lib/androidBack';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { buttonShape, font, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

export type System = 'NTRP' | 'UTR';

/**
 * Four answers in the words people use, each standing for a rating. None is above the line that needs a check
 * (ratingProof), so nobody's number is held back for a tap; a higher one is given as a number.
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

/** How a level is given: the player's own number on either scale, or the four answers in words. */
type Way = System | 'words';
const WAYS: { way: Way; name: string }[] = [{ way: 'NTRP', name: 'NTRP' }, { way: 'UTR', name: 'UTR' }, { way: 'words', name: 'Not sure' }];

/** The numbers from one to another, `by` apart, without the drift of adding decimals. */
const run = (from: number, to: number, by: number) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => Number((from + i * by).toFixed(1)));
const NTRPS = run(SCALES.NTRP.min, SCALES.NTRP.max, 0.5);
const UTRS = run(SCALES.UTR.min, Math.floor(SCALES.UTR.max), 1);
/** The tenths of a whole UTR: 7.0 to 7.9, stopping where the scale does. */
const tenthsOf = (whole: number) => run(whole, Math.min(whole + 0.9, SCALES.UTR.max), 0.1);

/** One number to tap. */
interface Cell { key: string; text: string; label: string; on: boolean; pick: () => void }

/** Numbers to tap, `across` in a row, sharing the height the four worded answers take. */
function Numbers({ cells, across, tall }: { cells: Cell[]; across: number; tall: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const rows = Array.from({ length: Math.ceil(cells.length / across) }, (_, i) => cells.slice(i * across, (i + 1) * across));
  return (
    <View style={styles.numbers}>
      {rows.map((row) => (
        <View key={row[0].key} style={styles.numberRow}>
          {row.map((c) => (
            <Pressable key={c.key} accessibilityRole="button" accessibilityState={{ selected: c.on }} accessibilityLabel={c.label} onPress={c.pick} style={({ pressed }) => [styles.number, { minHeight: tall }, c.on && styles.rowOn, pressed && { opacity: PRESS_DIM }]}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.numberText, across > 4 && styles.numberSmall, c.on && { color: DEEP }]}>{c.text}</Text>
            </Pressable>
          ))}
          {/* A short last row keeps its numbers the size of the others. */}
          {Array.from({ length: across - row.length }, (_, i) => <View key={`gap${i}`} style={styles.numberGap} />)}
        </View>
      ))}
    </View>
  );
}

/**
 * Your level, then how long you have played, over the court just picked. A tap on an answer goes on to the next question,
 * the court coming a little closer each time. The level opens on the numbers (Dec 28, owner: "most players know their
 * nrtp or utr"): NTRP in one tap, UTR in two (7, then 7.4), and "Not sure" has the four answers in words.
 */
export function TapPick({ count, title, startAt, system, rating, picked, years, note, onSystem, onRating, onYears, onBack, onDone }: {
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
  onDone: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const still = useReducedMotion();
  const [at, setAt] = useState<'level' | 'years'>(startAt);
  const [way, setWay] = useState<Way>(picked ? system : 'NTRP');
  // The whole UTR tapped, its tenths showing.
  const [whole, setWhole] = useState<number | null>(null);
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
    const turn = () => { seen.value = 1; setWhole(null); setAt(next); };
    if (still) { turn(); return; }
    seen.value = withTiming(0, { duration: LEAVE_MS });
    later.current = setTimeout(turn, LEAVE_MS);
  };
  const early = () => Date.now() - freshAt.current < FRESH_MS;
  const then = (next: () => void) => { drop(); later.current = setTimeout(next, still ? 120 : SEEN_MS); };
  const level = picked && system === 'NTRP' ? LEVELS.findIndex((l) => l.rating === rating) : -1;
  const isMine = (s: System, n: number) => picked && system === s && Math.abs(rating - n) < 1e-9;
  // A number above the line stays on the page, to say what others see of it (ratingProof) before going on.
  const held = at === 'level' && way !== 'words' && picked && system === way && needsProof(system, rating) && (way === 'NTRP' || whole === Math.floor(rating));
  // The note coming or going moves the numbers, so each change lets a double tap's second half go (freshAt).
  const give = (s: System, n: number) => { if (early()) return; freshAt.current = Date.now(); tap(); onSystem(s); onRating(n); if (needsProof(s, n)) drop(); else then(() => show('years')); };
  const openWhole = (n: number | null) => { if (early()) return; tap(); drop(); freshAt.current = Date.now(); setWhole(n); };
  const turnTo = (next: Way) => { if (next === way) return; tap(); drop(); freshAt.current = Date.now(); setWhole(null); setWay(next); };
  const cells: Cell[] = way === 'NTRP'
    ? NTRPS.map((n) => ({ key: `n${n}`, text: n.toFixed(1), label: `NTRP ${n.toFixed(1)}`, on: isMine('NTRP', n), pick: () => give('NTRP', n) }))
    : whole === null
      ? UTRS.map((n) => ({ key: `u${n}`, text: String(n), label: `UTR ${n}`, on: picked && system === 'UTR' && Math.floor(rating) === n, pick: () => openWhole(n) }))
      : tenthsOf(whole).map((n) => ({ key: `t${n}`, text: n.toFixed(1), label: `UTR ${n.toFixed(1)}`, on: isMine('UTR', n), pick: () => give('UTR', n) }));
  // Small phones: lower numbers, so the note and Continue fit under them without the title sliding under the Back arrow.
  const short = useWindowDimensions().height < 640;
  // On a short screen the note and Continue start below the edge: the page moves down to them.
  const scroller = useRef<ScrollView>(null);
  useEffect(() => { if (!held) return; const t = setTimeout(() => scroller.current?.scrollToEnd({ animated: !still }), 60); return () => clearTimeout(t); }, [held, still]);
  const rise = (i: number) => (still ? undefined : FadeInDown.delay(60 + i * 55).duration(420).easing(EASE_OUT));
  const back = () => { drop(); if (at === 'level' && whole !== null) { freshAt.current = Date.now(); setWhole(null); } else if (at === 'years') show('level'); else onBack(); };
  useAndroidBack(() => { back(); return true; }, useOnCourt());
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
      <ScrollView ref={scroller} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} bounces={false} showsVerticalScrollIndicator={false}>
        <Animated.View key={at} style={[styles.column, words, { paddingTop: space.header + 60, paddingBottom: plainFoot(space.footer - spacing.md) }]}>
          <Animated.View entering={rise(0)}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{at === 'level' ? title : 'How long have you played?'}</Text>
          </Animated.View>
          {at === 'level' ? (
            <Animated.View entering={rise(1)} style={styles.ways} accessibilityRole="radiogroup" aria-label="How to give your level">
              {WAYS.map((w) => (
                <Pressable key={w.way} accessibilityRole="radio" accessibilityState={{ checked: w.way === way }} aria-checked={w.way === way} accessibilityLabel={w.name} onPress={() => turnTo(w.way)} style={({ pressed }) => [styles.way, w.way === way && styles.wayOn, pressed && { opacity: PRESS_DIM }]}>
                  <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.wayText, w.way === way && { color: DEEP }]}>{w.name}</Text>
                </Pressable>
              ))}
            </Animated.View>
          ) : null}
          {at === 'level' && way !== 'words' ? (
            <Animated.View key={`${way}${whole}`} entering={rise(1)} style={styles.answers}>
              <Numbers cells={cells} across={way === 'UTR' && whole !== null ? 5 : 4} tall={way === 'UTR' && whole === null ? 62 : short ? 62 : 85} />
              {held ? (
                <View style={styles.held}>
                  {note ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>{note}</Text> : null}
                  <Pressable accessibilityRole="button" accessibilityLabel="Continue" onPress={() => { if (early()) return; tap(); show('years'); }} style={({ pressed }) => [styles.go, pressed && { opacity: PRESS_DIM }]}>
                    <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.goText}>Continue</Text>
                  </Pressable>
                </View>
              ) : null}
              {whole !== null ? (
                <Pressable accessibilityRole="button" onPress={() => openWhole(null)} style={({ pressed }) => [styles.quiet, pressed && { opacity: PRESS_DIM }]}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietText}>All UTR numbers</Text>
                </Pressable>
              ) : null}
            </Animated.View>
          ) : (
            <View key={at === 'level' ? 'words' : 'years'} style={at === 'level' ? styles.answers : styles.years}>
              {rows.map((r, i) => (
                <Animated.View key={r.key} entering={rise(i + 1)}>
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
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={() => { if (!early()) back(); }} style={styles.back}><Ionicons name="chevron-back" size={24} color={CREAM} /></Pressable>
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
  years: { gap: spacing.sm, marginTop: spacing.lg },
  // As tall as the four worded answers whichever way is picked, so the choice above never moves.
  answers: { gap: spacing.sm, marginTop: spacing.md, minHeight: 4 * 62 + 3 * spacing.sm },
  ways: { flexDirection: 'row', marginTop: spacing.lg, padding: 3, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,253,246,0.26)', backgroundColor: 'rgba(16,34,25,0.38)' },
  way: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  wayOn: { backgroundColor: CREAM },
  wayText: { ...font('600'), fontSize: 16, lineHeight: 21, color: CREAM },
  numbers: { gap: spacing.sm },
  numberRow: { flexDirection: 'row', gap: spacing.sm },
  number: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,253,246,0.26)', backgroundColor: 'rgba(16,34,25,0.38)' },
  numberGap: { flex: 1 },
  numberText: { ...font('600'), fontSize: 20, lineHeight: 26, letterSpacing: -0.2, color: CREAM, fontVariant: ['tabular-nums'] },
  // Five across on the narrowest phones leaves little room for "12.5".
  numberSmall: { fontSize: 17, lineHeight: 22 },
  held: { marginTop: spacing.sm },
  row: { minHeight: 62, justifyContent: 'center', paddingHorizontal: spacing.lg, paddingVertical: 9, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,253,246,0.26)', backgroundColor: 'rgba(16,34,25,0.38)' },
  rowOn: { backgroundColor: CREAM, borderColor: CREAM },
  rowName: { ...font('600'), fontSize: 18, lineHeight: 23, letterSpacing: -0.2, color: CREAM },
  rowLine: { ...typography.small, fontSize: 14, lineHeight: 19, color: 'rgba(255,253,246,0.8)' },
  quiet: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  quietText: { ...font('500'), fontSize: 15, lineHeight: 20, color: 'rgba(255,253,246,0.86)' },
  note: { ...typography.small, fontSize: 14, lineHeight: 19, color: 'rgba(255,253,246,0.8)', marginBottom: spacing.lg, textAlign: 'center' },
  go: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: buttonShape.radius, backgroundColor: CREAM },
  goText: { ...font('600'), fontSize: 16, lineHeight: 21, color: DEEP },
});
