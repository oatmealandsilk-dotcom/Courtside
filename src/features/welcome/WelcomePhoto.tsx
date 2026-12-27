import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { BrandMark } from '@/components/BrandMark';
import { InkButton, TextAction, plainFoot } from '@/components/plain/Plain';
import type { OPENING_PHOTO } from '@/features/onboarding/ask/openingPhoto';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, radius, spacing, wordmarkFont } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

const WIDE = 768;
/** The words and the two ways in, under the picture: the picture takes what is left of the screen. */
const WORDS = 262;
/** It opens this much closer and settles back, slowly enough to be felt rather than watched. */
const CLOSER = 1.07;
const SETTLE_MS = 2400;

/** The welcome: one real photo to the screen's edges, the name, one line, and the two ways in. */
export function WelcomePhoto({ photo, onCreate, onLogIn, still = false }: { photo: NonNullable<typeof OPENING_PHOTO>; onCreate: () => void; onLogIn: () => void; still?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const reduced = useReducedMotion() || still;
  const space = useGateSpace();
  const { width, height } = useWindowDimensions();
  const wide = width >= WIDE;
  const foot = plainFoot(space.footer - spacing.md);
  const w = wide ? 400 : width;
  const h = wide ? Math.round(Math.min(w / photo.wide, height - WORDS - spacing.xxxl * 2)) : Math.round(Math.max(280, height - WORDS - foot));

  const settle = useSharedValue(reduced ? 1 : CLOSER);
  useEffect(() => { settle.value = reduced ? 1 : withTiming(1, { duration: SETTLE_MS, easing: Easing.out(Easing.cubic) }); }, [reduced, settle]);
  const picture = useAnimatedStyle(() => ({ transform: [{ scale: settle.value }] }));
  const rise = (i: number) => (reduced ? undefined : FadeInDown.delay(180 + i * 80).duration(560).easing(EASE_OUT));

  return (
    <View style={styles.root}>
      <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={[styles.page, wide && styles.pageWide]}>
        <View style={[{ width: w, height: h }, styles.picture, wide && styles.pictureWide]} accessible accessibilityRole="image" accessibilityLabel={photo.says}>
          <Animated.View style={[StyleSheet.absoluteFill, picture]}>
            {/* A shorter screen loses the court at the foot of the picture, never a face. */}
            <Image source={photo.source} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: '12%', left: '50%' }} priority="high" />
          </Animated.View>
        </View>
        <View style={[styles.words, { width: w, paddingBottom: wide ? 0 : foot }]}>
          <Animated.View entering={rise(0)} style={styles.lockup}>
            <BrandMark size={22} />
            <Text allowFontScaling={false} style={styles.wordmark}>CourtSide</Text>
          </Animated.View>
          <Animated.Text entering={rise(1)} accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.headline}>Find someone{'\n'}to hit with.</Animated.Text>
          <View style={styles.air} />
          <Animated.View entering={rise(2)} style={styles.actions}>
            <InkButton label="Create an account" onPress={onCreate} style={styles.create} />
            <TextAction label="Log in" onPress={onLogIn} style={styles.logIn} />
          </Animated.View>
        </View>
      </ScrollView>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { flexGrow: 1, alignItems: 'center' },
  pageWide: { justifyContent: 'center', paddingVertical: spacing.xxl },
  picture: { overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  pictureWide: { borderRadius: radius.lg },
  words: { flexGrow: 1, paddingHorizontal: spacing.xl, paddingTop: 20, minHeight: WORDS },
  lockup: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  wordmark: { ...wordmarkFont('600'), fontSize: 19, lineHeight: 24, letterSpacing: -0.7, color: colors.brand },
  headline: { ...font('500'), fontSize: 34, lineHeight: 39, letterSpacing: -0.9, color: colors.text, marginTop: spacing.md },
  air: { flexGrow: 1, minHeight: spacing.lg },
  actions: { gap: spacing.xs },
  create: { alignSelf: 'stretch', minHeight: 50 },
  logIn: { alignSelf: 'center' },
});
