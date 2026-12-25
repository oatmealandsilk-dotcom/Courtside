import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { BrandMark } from '@/components/BrandMark';
import { InkButton, PlainActions, TextAction, plainFoot } from '@/components/plain/Plain';
import type { OPENING_PHOTO } from '@/features/onboarding/court/openingPhoto';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, radius, spacing, typography, wordmarkFont } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

const WIDE = 768;
/** How close on the ball it opens, how long it holds there, and how long it takes to pull back to the whole player. */
const CLOSE = 3.1;
const HOLD_MS = 420;
const PULL_MS = 1500;

/**
 * The welcome on a photo: it opens close on the ball meeting the strings, pulls back to the player at full stretch, and the
 * words and the two ways in rise under it. The same sheet over a picture as every page of setup after it.
 */
export function WelcomePhoto({ photo, onCreate, onLogIn, still = false }: { photo: NonNullable<typeof OPENING_PHOTO>; onCreate: () => void; onLogIn: () => void; still?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const reduced = useReducedMotion() || still;
  const space = useGateSpace();
  const { width, height } = useWindowDimensions();
  const wide = width >= WIDE;
  const w = wide ? 460 : width;
  // The whole player across the screen; a short phone trims the sky and the court, never the player's sides.
  const h = Math.round(Math.min(w / photo.wide, height * 0.56));

  const zoom = useSharedValue(reduced ? 1 : CLOSE);
  useEffect(() => { zoom.value = reduced ? 1 : withDelay(HOLD_MS, withTiming(1, { duration: PULL_MS, easing: Easing.inOut(Easing.cubic) })); }, [reduced, zoom]);
  // Close, the ball sits at the picture's middle; pulled back, the picture is where it belongs.
  const pull = useAnimatedStyle(() => {
    const k = (zoom.value - 1) / (CLOSE - 1);
    return { transform: [{ translateX: k * (0.5 - photo.focus.x) * w * CLOSE }, { translateY: k * (0.5 - photo.focus.y) * h * CLOSE }, { scale: zoom.value }] };
  });
  const rise = (i: number) => (reduced ? undefined : FadeInDown.delay(HOLD_MS + PULL_MS - 620 + i * 90).duration(520).easing(EASE_OUT));

  return (
    <View style={styles.root}>
      <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={[styles.page, wide && styles.pageWide]}>
        <View style={[{ width: w, height: h }, styles.picture, wide && styles.pictureWide]} accessible accessibilityRole="image" accessibilityLabel="A player at full stretch, hitting a forehand">
          <Animated.View style={[StyleSheet.absoluteFill, pull]}><Image source={photo.source} style={StyleSheet.absoluteFill} contentFit="cover" priority="high" /></Animated.View>
        </View>
        <View style={[styles.sheet, { width: w }, wide ? null : styles.sheetLap, { paddingBottom: wide ? spacing.xl : plainFoot(space.footer - spacing.md) }]}>
          <Animated.View entering={rise(0)} style={styles.lockup}>
            <BrandMark size={24} />
            <Text allowFontScaling={false} style={styles.wordmark}>CourtSide</Text>
          </Animated.View>
          <Animated.Text entering={rise(1)} accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.headline}>Find someone{'\n'}to hit with.</Animated.Text>
          <Animated.Text entering={rise(2)} maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>Open hits near you, every session logged, and your tennis people in one place.</Animated.Text>
          <View style={styles.air} />
          <Animated.View entering={rise(3)}>
            <PlainActions align="start" style={styles.actions}>
              <InkButton label="Create an account" onPress={onCreate} />
              <TextAction label="Log in" onPress={onLogIn} />
            </PlainActions>
          </Animated.View>
        </View>
      </ScrollView>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { flexGrow: 1, alignItems: 'center' },
  pageWide: { justifyContent: 'center' },
  picture: { overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  pictureWide: { borderRadius: radius.xl },
  sheet: { flexGrow: 1, backgroundColor: colors.bg, paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
  sheetLap: { marginTop: -26, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  lockup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wordmark: { ...wordmarkFont('600'), fontSize: 22, lineHeight: 26, letterSpacing: -0.8, color: colors.brand },
  air: { flexGrow: 1, minHeight: spacing.xl },
  headline: { ...font('400'), fontSize: 36, lineHeight: 41, letterSpacing: -0.9, color: colors.text, marginTop: spacing.xl },
  lead: { ...typography.body, fontSize: 16, lineHeight: 23, color: colors.textMuted, marginTop: spacing.md },
  actions: { marginTop: spacing.xl },
});
