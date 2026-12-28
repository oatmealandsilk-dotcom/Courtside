import React, { useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { plainFoot } from '@/components/plain/Plain';
import { AskProgress, ASK_MEASURE } from '@/features/onboarding/ask/AskPage';
import { COURT_FOCUS, COURT_PHOTOS } from '@/features/onboarding/ask/courtPhotos';
import type { SetupCount } from '@/features/onboarding/setupCount';
import type { SurfacePreference } from '@/data/types';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { buttonShape, font, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

/** A sideways drag this long goes on to the next court. */
const DRAG = 44;
/** Each court opens this much closer and settles back while it fades in. */
const CLOSER = 1.05;

/**
 * "Pick your court", sign-up's first question: a court fills the whole screen and turns into the one picked, by its name
 * or with a sideways swipe. Each surface has a place of its own. The words stand on the near end of the court, where the
 * picture is one plain colour, so the place above them is left alone.
 */
export function CourtPick({ count, title, lead, options, value, onChange, onContinue }: {
  count: SetupCount | null;
  title: string;
  lead: string;
  options: { value: SurfacePreference; label: string }[];
  value: SurfacePreference | undefined;
  onChange: (next: SurfacePreference) => void;
  onContinue: () => void;
}) {
  const space = useGateSpace();
  const still = useReducedMotion();
  const shown = value ?? 'hard';
  const rise = (i: number) => (still ? undefined : FadeInDown.delay(120 + i * 70).duration(480).easing(EASE_OUT));

  const go = useRef((_by: 1 | -1) => {});
  go.current = (by) => {
    const next = options[options.findIndex((o) => o.value === shown) + by];
    if (next) onChange(next.value);
  };
  const drag = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_e, g) => { if (Math.abs(g.dx) > DRAG) go.current(g.dx < 0 ? 1 : -1); },
  })).current;

  return (
    <View style={styles.root} {...drag.panHandlers}>
      {/* The phone's own clock and battery, light over the sky. */}
      <StatusBar style="light" animated />
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        {options.map((o) => <Place key={o.value} surface={o.value} on={o.value === shown} />)}
        <LinearGradient colors={['rgba(16,34,25,0.28)', 'rgba(16,34,25,0)']} style={styles.shadeTop} />
        <LinearGradient colors={['rgba(16,34,25,0)', 'rgba(16,34,25,0.36)', 'rgba(16,34,25,0.84)']} locations={[0, 0.48, 1]} style={styles.shadeFoot} />
      </View>
      <ScrollView style={styles.fill} contentContainerStyle={styles.scroll} bounces={false} showsVerticalScrollIndicator={false}>
        <View style={[styles.column, { paddingTop: space.header + 60, paddingBottom: plainFoot(space.footer - spacing.md) }]}>
          <Animated.View entering={rise(0)}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{title}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{lead}</Text>
          </Animated.View>
          <Animated.View entering={rise(1)} style={styles.choices} accessibilityRole="radiogroup" aria-label="Surface">
            {options.map((o) => {
              const on = o.value === value;
              return (
                <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} aria-checked={on} accessibilityLabel={o.label} onPress={() => onChange(o.value)} style={({ pressed }) => [styles.choice, on && styles.choiceOn, pressed && { opacity: PRESS_DIM }]}>
                  <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.label, on && styles.labelOn]}>{o.label}</Text>
                </Pressable>
              );
            })}
          </Animated.View>
          <Animated.View entering={rise(2)}>
            <Pressable accessibilityRole="button" accessibilityLabel="Continue" onPress={onContinue} style={({ pressed }) => [styles.go, pressed && { opacity: PRESS_DIM }]}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.goText}>Continue</Text>
            </Pressable>
          </Animated.View>
        </View>
      </ScrollView>
      {/* How far along, over the picture. */}
      <View style={[styles.bar, { top: space.header - spacing.sm }]} pointerEvents="none">
        {count ? <AskProgress count={count} onPhoto /> : null}
      </View>
    </View>
  );
}

/** One of the courts, fading in over the last and settling as it does. */
function Place({ surface, on }: { surface: SurfacePreference; on: boolean }) {
  const still = useReducedMotion();
  const [ready, setReady] = useState(false);
  const seen = useSharedValue(0);
  const near = useSharedValue(1);
  const show = on && ready;
  useEffect(() => {
    seen.value = withTiming(show ? 1 : 0, { duration: still ? 0 : 560, easing: EASE_OUT });
    if (show && !still) { near.value = CLOSER; near.value = withTiming(1, { duration: 1800, easing: Easing.out(Easing.cubic) }); }
  }, [show, still, seen, near]);
  const style = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ scale: near.value }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      {/* A shorter or wider screen loses some sky and the near end, never the court. */}
      <Image source={COURT_PHOTOS[surface]} onLoad={() => setReady(true)} style={styles.photo} contentFit="cover" contentPosition={{ top: COURT_FOCUS[surface], left: '50%' }} priority={on ? 'high' : 'normal'} />
    </Animated.View>
  );
}

// CourtSide's cream on its deep green, in every theme: the picture is the page here, not the theme's own ground.
export const CREAM = '#FFFDF6';
export const DEEP = '#1C3527';
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: DEEP, overflow: 'hidden' },
  fill: { flex: 1 },
  photo: { width: '100%', height: '100%' },
  shadeTop: { position: 'absolute', left: 0, right: 0, top: 0, height: 130 },
  shadeFoot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '52%' },
  bar: { position: 'absolute', left: 0, right: 0, height: 40, flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: ASK_MEASURE, marginHorizontal: 'auto', paddingHorizontal: spacing.xl + 44 },
  scroll: { flexGrow: 1 },
  column: { flexGrow: 1, justifyContent: 'flex-end', width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl },
  title: { ...typography.display, fontSize: 34, lineHeight: 40, color: CREAM },
  lead: { ...typography.body, fontSize: 16, lineHeight: 23, color: 'rgba(255,253,246,0.86)', marginTop: spacing.xs },
  choices: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xl, marginBottom: spacing.md },
  choice: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: buttonShape.radius, borderWidth: 1, borderColor: 'rgba(255,253,246,0.36)', backgroundColor: 'rgba(16,34,25,0.22)' },
  choiceOn: { borderWidth: 2, borderColor: CREAM },
  label: { ...typography.body, fontSize: 16, lineHeight: 21, color: 'rgba(255,253,246,0.88)' },
  labelOn: { ...font('600'), color: CREAM },
  go: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: buttonShape.radius, backgroundColor: CREAM },
  goText: { ...font('600'), fontSize: 16, lineHeight: 21, color: DEEP },
});
