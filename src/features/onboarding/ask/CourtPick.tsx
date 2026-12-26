import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { FullFoot } from '@/components/setup/SetupBits';
import { AskProgress, ASK_MEASURE } from '@/features/onboarding/ask/AskPage';
import { COURT_PHOTOS } from '@/features/onboarding/ask/courtPhotos';
import type { SetupCount } from '@/features/onboarding/setupCount';
import type { SurfacePreference } from '@/data/types';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * "Pick your court", sign-up's first question: the court itself fills the top of the page, seen from the service line,
 * and turns into the one picked. All four are the same view in the same light, so only the ground changes underfoot.
 */
export function CourtPick({ count, title, lead, options, value, onChange, foot }: {
  count: SetupCount | null;
  title: string;
  lead: string;
  options: { value: SurfacePreference; label: string }[];
  value: SurfacePreference | undefined;
  onChange: (next: SurfacePreference) => void;
  foot: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const still = useReducedMotion();
  const { height } = useWindowDimensions();
  const shown = value ?? 'hard';
  const rise = (i: number) => (still ? undefined : FadeInDown.delay(i * 60).duration(420).easing(EASE_OUT));
  return (
    <View style={styles.root}>
      <ScrollView style={styles.fill} contentContainerStyle={styles.scroll} bounces={false} showsVerticalScrollIndicator={false}>
        <View style={[styles.view, { minHeight: Math.min(260, height * 0.36) }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
          {options.map((o) => <Ground key={o.value} surface={o.value} on={o.value === shown} />)}
          <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.34)', 'rgba(0,0,0,0)']} style={styles.shade} />
        </View>
        <View style={styles.column}>
          <Animated.View entering={rise(0)}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{title}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{lead}</Text>
          </Animated.View>
          <Animated.View entering={rise(1)} style={styles.samples} accessibilityRole="radiogroup" aria-label="Surface">
            {options.map((o) => {
              const on = o.value === value;
              return (
                <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} aria-checked={on} accessibilityLabel={o.label} onPress={() => onChange(o.value)} style={({ pressed }) => [styles.choice, pressed && { opacity: PRESS_DIM }]}>
                  <View style={[styles.ring, on && styles.ringOn]}>
                    <Image source={COURT_PHOTOS[o.value].sample} style={styles.sample} resizeMode="cover" />
                  </View>
                  <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.label, on && styles.labelOn]}>{o.label}</Text>
                </Pressable>
              );
            })}
          </Animated.View>
        </View>
      </ScrollView>
      <FullFoot.Provider value>{foot}</FullFoot.Provider>
      {/* How far along, over the picture. */}
      <View style={[styles.bar, { top: space.header - spacing.sm }]} pointerEvents="none">
        {count ? <AskProgress count={count} onPhoto /> : null}
      </View>
    </View>
  );
}

/** One of the courts, fading in over the last. Loaded once it has been asked for, then kept. */
function Ground({ surface, on }: { surface: SurfacePreference; on: boolean }) {
  const still = useReducedMotion();
  const [ready, setReady] = useState(false);
  const seen = useSharedValue(0);
  const show = on && ready;
  useEffect(() => { seen.value = withTiming(show ? 1 : 0, { duration: still ? 0 : 520, easing: EASE_OUT }); }, [show, still, seen]);
  const style = useAnimatedStyle(() => ({ opacity: seen.value }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Image source={COURT_PHOTOS[surface].view} onLoad={() => setReady(true)} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
    </Animated.View>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1 },
  scroll: { flexGrow: 1 },
  view: { flexGrow: 1, flexShrink: 0, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  shade: { position: 'absolute', left: 0, right: 0, top: 0, height: 110 },
  bar: { position: 'absolute', left: 0, right: 0, height: 40, flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: ASK_MEASURE, marginHorizontal: 'auto', paddingHorizontal: spacing.xl + 44 },
  column: { width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.lg },
  title: { ...typography.display, fontSize: 30, lineHeight: 36, color: colors.text },
  lead: { ...typography.body, fontSize: 16, lineHeight: 23, color: colors.textMuted, marginTop: spacing.xs },
  // The rings reach out past the words' edge, so the samples themselves line up with it.
  samples: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.lg, marginHorizontal: -4 },
  choice: { flex: 1, alignItems: 'center', gap: 6 },
  ring: { alignSelf: 'stretch', padding: 3, borderWidth: 1.5, borderColor: 'transparent', borderRadius: 13 },
  ringOn: { borderColor: colors.text },
  sample: { width: '100%', height: 60, borderRadius: 9 },
  label: { ...typography.body, fontSize: 15, lineHeight: 20, color: colors.textMuted },
  labelOn: { ...font('600'), color: colors.text },
});
