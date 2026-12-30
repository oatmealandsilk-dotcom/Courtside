import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeInDown, FadeInUp, ZoomIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { SetupFooter } from '@/components/setup/SetupBits';
import { Avatar } from '@/components/ui';
import type { User } from '@/data/types';
import { AskPage } from '@/features/onboarding/ask/AskPage';
import type { SetupCount } from '@/features/onboarding/setupCount';
import { climb, smooth, split, sum } from '@/features/practiceGroup/hours';
import * as haptics from '@/lib/haptics';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { EXAMPLE_MEMORIES } from './photos';

type PageProps = { count: SetupCount | null; onBack: () => void; onNext: () => void };

/* ------------------------------ The streak ------------------------------ */

/** Four weeks kept, then one missed: what each week of the play shows. */
export function Streak({ count, me, others, onBack, onNext }: PageProps & { me: User; others: User[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const [weeks, setWeeks] = useState(0);
  const [kept, setKept] = useState(0);
  const [missed, setMissed] = useState(false);
  const [broken, setBroken] = useState(false);
  const seats = [{ key: me.id, who: me as User | null, words: 'You' }, ...others.map((u) => ({ key: u.id, who: u as User | null, words: u.name.split(' ')[0] })), ...Array.from({ length: 2 - others.length }, (_, i) => ({ key: `f${i}`, who: null, words: 'A friend' }))];
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, f: () => void) => { timers.push(setTimeout(f, ms)); };
    let t = 500;
    if (still) { setWeeks(4); setKept(3); t = 2400; } else {
      for (let n = 1; n <= 4; n += 1) {
        for (let k = 1; k <= 3; k += 1) at(t + (k - 1) * 130, () => setKept(k));
        at(t + 430, () => { setWeeks(n); haptics.tap(); });
        at(t + 950, () => setKept(0));
        t += 1080;
      }
    }
    at(t, () => setKept(1));
    at(t + 130, () => setKept(2));
    at(t + 1000, () => setMissed(true));
    at(t + 1500, () => { setBroken(true); setWeeks(0); });
    return () => timers.forEach(clearTimeout);
  }, [still]);
  const flame = broken || !weeks ? colors.textFaint : colors.clay;
  return (
    <AskPage count={count} step={broken ? 'broken' : 'streak'} onBack={onBack}
      title={broken ? 'Don’t be the one to break it' : 'Everyone keeps it, the streak goes up'}
      lead={broken ? 'If one of you misses, it goes back to 0 for everyone.' : 'One more week, every week you all play your days.'}
      foot={(edge) => <SetupFooter edge={edge} primary={{ label: 'I won’t break it', onPress: onNext }} />}>
      <View style={styles.streakPage}>
        <View accessible accessibilityLabel={`Example: a streak of ${weeks} weeks`} style={styles.flame}>
          <Ionicons name="flame" size={92} color={flame} />
          <Animated.View key={`${weeks}-${broken}`} entering={still ? undefined : (broken ? FadeInUp : FadeInDown).duration(420).easing(EASE_OUT)}><Text maxFontSizeMultiplier={1} style={[styles.streak, { color: flame }]}>{weeks}</Text></Animated.View>
        </View>
        <View style={styles.trio}>
          {seats.map((s, i) => {
            const out = missed && i === 2;
            return (
              <View key={s.key} style={styles.seat}>
                <View style={out && styles.faint}>
                  {s.who ? <Avatar uri={s.who.avatarUrl} name={s.who.name} seed={s.who.avatarSeed} size={64} /> : <View style={styles.friend}><Ionicons name="person" size={26} color={colors.brand} /></View>}
                  {kept > i ? <Animated.View entering={still ? undefined : ZoomIn.duration(260).easing(EASE_OUT)} style={styles.tick}><Ionicons name="checkmark" size={14} color={colors.brandInk} /></Animated.View> : null}
                </View>
                <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={[styles.quiet, out && styles.out]}>{out ? `${s.words} missed` : s.words}</Text>
              </View>
            );
          })}
        </View>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quiet, styles.center]}>An example, not your real streak</Text>
      </View>
    </AskPage>
  );
}

/* ------------------------------ The weeks ------------------------------ */

/** The example group's minutes, week by week: 76 hours 32 minutes. */
const MINUTES = [330, 462, 552, 672, 858, 630, 654, 434];
const TOTAL = sum(MINUTES);
const LINE = smooth(climb(MINUTES));
const DRAW_MS = 3000;
const PIN = 46;

export function Weeks({ count, onBack, onNext }: PageProps) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const { height } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState(still ? 1 : 0);
  useEffect(() => {
    if (still) { setAt(1); return undefined; }
    let frame = 0;
    let from = 0;
    const step = (t: number) => {
      from = from || t + 350;
      const p = Math.max(0, Math.min(1, (t - from) / DRAW_MS));
      setAt(p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [still]);

  const plot = Math.max(170, Math.min(340, height - 520));
  // Room over the line for a picture standing on it, and at its end for the last one's half.
  const tall = plot + PIN + 16;
  const end = width - PIN / 2;
  const x = (v: number) => v * end;
  const y = (v: number) => tall - 4 - (LINE(v) / TOTAL) * (plot - 8);
  const steps = Math.max(1, Math.round(at * 90));
  const path = Array.from({ length: steps + 1 }, (_, i) => { const v = (at * i) / steps; return `${i ? 'L' : 'M'}${x(v).toFixed(1)} ${y(v).toFixed(1)}`; }).join('');
  const { h, m } = split(Math.round(LINE(at)));
  const done = split(TOTAL);
  return (
    <AskPage count={count} step="weeks" title="Watch your weeks add up" lead="Every hour your group plays, on one line." onBack={onBack} foot={(edge) => <SetupFooter edge={edge} primary={{ label: 'Next', onPress: onNext }} />}>
      <View>
        <Text accessibilityLabel={`Example: ${done.h} hours ${done.m} minutes together over eight weeks`} maxFontSizeMultiplier={1} style={styles.number}>{h}<Text style={styles.unit}>h </Text>{String(m).padStart(2, '0')}<Text style={styles.unit}>m</Text></Text>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: tall }}>
          {width ? (
            <>
              <Svg width={width} height={tall} accessible={false}>
                <Line x1={0} x2={width} y1={tall - 1} y2={tall - 1} stroke={colors.border} strokeWidth={1} />
                <Path d={`${path}L${x(at).toFixed(1)} ${tall - 1}L0 ${tall - 1}Z`} fill={colors.brand} fillOpacity={0.08} />
                <Path d={path} stroke={colors.brand} strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" />
                <Circle cx={Math.max(5, x(at))} cy={y(at)} r={5.5} fill={colors.brand} />
              </Svg>
              {EXAMPLE_MEMORIES.map((e) => {
                const on = (e.week + 1) / MINUTES.length;
                if (at < on - 0.002) return null;
                return <Animated.View key={e.words} entering={still ? undefined : ZoomIn.duration(420).easing(EASE_OUT)} style={[styles.pin, { left: x(on) - PIN / 2, top: y(on) - PIN - 10 }]}><Image source={e.photo} style={styles.fill} contentFit="cover" accessible={false} /></Animated.View>;
              })}
            </>
          ) : null}
        </View>
        <View style={styles.ends}>
          {['Week 1', 'Example group', 'Week 8'].map((w) => <Text key={w} maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{w}</Text>)}
        </View>
      </View>
    </AskPage>
  );
}

/* ------------------------------ The memories ------------------------------ */

const EACH_MS = 1500;

export function Memories({ count, onBack, onNext }: PageProps) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const [on, setOn] = useState(0);
  /** A picture was tapped: they turn by themselves no more. */
  const held = useRef(false);
  useEffect(() => {
    if (still || held.current || on === EXAMPLE_MEMORIES.length - 1) return undefined;
    const t = setTimeout(() => { if (!held.current) setOn(on + 1); }, EACH_MS);
    return () => clearTimeout(t);
  }, [on, still]);
  const now = EXAMPLE_MEMORIES[on];
  return (
    <AskPage count={count} step="memories" title="Never forget the legendary hit" lead="The one you’ll all still bring up. Photos and clips stay on the week they happened." onBack={onBack} foot={(edge) => <SetupFooter edge={edge} primary={{ label: 'Go make some', onPress: onNext }} />}>
      <View style={styles.memories}>
        <View style={styles.shot}>
          {/* All of them there from the start, so each one fades over the last with nothing to wait for. */}
          {EXAMPLE_MEMORIES.map((m, i) => <Shot key={m.words} photo={m.photo} words={m.words} there={i <= on} front={i === on} />)}
        </View>
        <View accessible accessibilityLiveRegion="polite">
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.caption}>{now.words}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{now.when}, example group</Text>
        </View>
        <View style={styles.thumbs}>
          {EXAMPLE_MEMORIES.map((m, i) => (
            <Pressable key={m.words} accessibilityRole="button" accessibilityLabel={m.words} accessibilityState={{ selected: i === on }} onPress={() => { held.current = true; haptics.tap(); setOn(i); }} style={[styles.thumb, i === on ? styles.thumbOn : styles.faint]}>
              <Image source={m.photo} style={styles.thumbPhoto} contentFit="cover" accessible={false} />
            </Pressable>
          ))}
        </View>
      </View>
    </AskPage>
  );
}

function Shot({ photo, words, there, front }: { photo: (typeof EXAMPLE_MEMORIES)[number]['photo']; words: string; there: boolean; front: boolean }) {
  const seen = useSharedValue(there ? 1 : 0);
  useEffect(() => { seen.value = withTiming(there ? 1 : 0, { duration: 450, easing: EASE_OUT }); }, [there, seen]);
  const look = useAnimatedStyle(() => ({ opacity: seen.value }));
  return <Animated.View style={[StyleSheet.absoluteFill, look]}><Image source={photo} accessible={front} accessibilityLabel={front ? words : undefined} style={StyleSheet.absoluteFill} contentFit="cover" /></Animated.View>;
}

const styleDefinitions = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  center: { textAlign: 'center' },
  quiet: { ...typography.small, lineHeight: 19, color: colors.textMuted },
  streakPage: { flexGrow: 1, justifyContent: 'center', gap: spacing.xl, paddingVertical: spacing.lg },
  flame: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  streak: { ...typography.display, fontSize: 128, lineHeight: 140, fontVariant: ['tabular-nums'] },
  trio: { flexDirection: 'row', justifyContent: 'center', gap: spacing.lg },
  seat: { width: 88, alignItems: 'center', gap: spacing.sm },
  friend: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  faint: { opacity: 0.5 },
  out: { color: colors.text },
  tick: { position: 'absolute', right: -4, bottom: -4, width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.bg, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  number: { ...typography.display, fontSize: 68, lineHeight: 76, color: colors.brand, fontVariant: ['tabular-nums'] },
  unit: { fontSize: 26 },
  pin: { position: 'absolute', width: PIN, height: PIN, borderRadius: PIN / 2, borderWidth: 2.5, borderColor: colors.bg, overflow: 'hidden', backgroundColor: colors.brandDim },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm },
  memories: { gap: spacing.md },
  // Edge to edge on a phone, at the photos' own shape: nothing of them is cut.
  shot: { marginHorizontal: -spacing.xl, aspectRatio: 1.5, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  caption: { ...typography.display, fontSize: 20, lineHeight: 26, color: colors.text },
  thumbs: { flexDirection: 'row', gap: spacing.sm },
  thumb: { flex: 1, height: 54, borderRadius: 12, padding: 2, borderWidth: 2, borderColor: 'transparent' },
  thumbOn: { borderColor: colors.brand },
  thumbPhoto: { width: '100%', height: '100%', borderRadius: 8 },
});
