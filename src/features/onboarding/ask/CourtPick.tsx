import React, { useRef } from 'react';
import { PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { plainFoot } from '@/components/plain/Plain';
import type { SidewaysSwipe } from '@/components/PageSwipeBack';
import { EDGE } from '@/components/setup/StepSwipe';
import { AskProgress, ASK_MEASURE } from '@/features/onboarding/ask/AskPage';
import { useCourtNear, useOnCourt } from '@/features/onboarding/ask/CourtStage';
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
/**
 * "Pick your court", sign-up's first question: the court behind it (CourtStage) turns into the one picked, by its name
 * or with a sideways swipe. Each surface has a place of its own. The words stand on the near end of the court, where the
 * picture is one plain colour, so the place above them is left alone.
 */
export function CourtPick({ count, title, lead, options, value, onChange, onContinue, onBack, swipe }: {
  count: SetupCount | null;
  title: string;
  lead: string;
  options: { value: SurfacePreference; label: string }[];
  value: SurfacePreference | undefined;
  onChange: (next: SurfacePreference) => void;
  onContinue: () => void;
  /** The chevron at the top left, as on the pages after it; none with nothing to go back to. */
  onBack?: () => void;
  /** An iPhone's sideways swipes come from the page around this one (StepSwipe), which has the finger. */
  swipe: React.RefObject<SidewaysSwipe | null>;
}) {
  const space = useGateSpace();
  const still = useReducedMotion();
  useCourtNear(1);
  const shown = value ?? 'hard';
  const rise = (i: number) => (still ? undefined : FadeInDown.delay(120 + i * 70).duration(480).easing(EASE_OUT));

  const go = useRef((_by: 1 | -1) => {});
  go.current = (by) => {
    const next = options[options.findIndex((o) => o.value === shown) + by];
    if (next) onChange(next.value);
    // An iPhone: a swipe to the right with no court before this one is the way back, as on the pages after it.
    else if (by < 0 && Platform.OS === 'ios') onBack?.();
  };
  // An iPhone: from the screen's left edge it is the way back, whichever court is up.
  // Not while a page, or the wait before the first one, covers the court: the picture would change unseen.
  const front = useOnCourt();
  swipe.current = (by, from) => {
    if (!front) return;
    if (by < 0 && from < EDGE && onBack) onBack();
    else go.current(by);
  };
  const drag = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_e, g) => {
      if (Math.abs(g.dx) > DRAG) go.current(g.dx < 0 ? 1 : -1);
    },
  })).current;

  return (
    <View style={styles.root} {...(Platform.OS === 'ios' ? null : drag.panHandlers)}>
      {/* The phone's own clock and battery, light over the sky. */}
      <StatusBar style="light" animated />
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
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
      <View style={[styles.bar, { top: space.header - spacing.sm }]} pointerEvents="box-none">
        <View style={styles.side} pointerEvents="box-none">
          {onBack ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={onBack} style={({ pressed }) => [styles.back, pressed && { opacity: PRESS_DIM }]}>
              <Ionicons name="chevron-back" size={24} color={CREAM} />
            </Pressable>
          ) : null}
        </View>
        {count ? <AskProgress count={count} onPhoto /> : null}
        <View style={styles.side} pointerEvents="none" />
      </View>
    </View>
  );
}

// CourtSide's cream on its deep green, in every theme: the picture is the page here, not the theme's own ground.
export const CREAM = '#FFFDF6';
export const DEEP = '#1C3527';
const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  fill: { flex: 1 },
  shadeTop: { position: 'absolute', left: 0, right: 0, top: 0, height: 130 },
  shadeFoot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '52%' },
  bar: { position: 'absolute', left: 0, right: 0, height: 40, flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: ASK_MEASURE, marginHorizontal: 'auto', paddingHorizontal: spacing.xl },
  // As AskPage's own bar: the same room at both ends, the chevron's point on the words' left edge.
  side: { width: 44, height: 40, justifyContent: 'center' },
  back: { width: 44, height: 40, marginLeft: -9, justifyContent: 'center' },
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
