import React, { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/BrandMark';
import { InkButton, TextAction, plainFoot } from '@/components/plain/Plain';
import type { OPENING_PHOTO } from '@/features/onboarding/ask/openingPhoto';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, radius, spacing, wordmarkFont } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_SHRINK } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** Wider than tall by this much and half the window holds both players, so the words get the other half. */
const SIDEWAYS = 1.16;
/** Shorter than this (a split screen) there is no court left under their shoes for the words. */
const SHORT = 500;
/** It opens this much closer and settles back, slowly enough to be felt rather than watched. */
const CLOSER = 1.05;
const SETTLE_MS = 2400;
/** The name's line and the gap under it. */
const NAME = 24;
const NAME_GAP = 8;
/** A headline line's height over its size, and how far the words may grow with the phone's text size. */
const LINE = 1.04;
const GROW = TextScale.TITLE;
/** The buttons' height, and the clear court between shoes, words and buttons. */
const BUTTON = 54;
const CLEAR = spacing.md;

/** The words and buttons lie on the picture, not on the page, so these stay the same in every theme. */
const ON_COURT = '#1B2A33';
const NAME_ON_COURT = '#1F5A38';
const LIGHT = '#FFFFFF';
const DARK = '#16352F';

type Props = { photo: NonNullable<typeof OPENING_PHOTO>; onCreate: () => void; onLogIn: () => void; still?: boolean };

/** The welcome: one real photo over the whole screen, the words and the two ways in on the court at its foot. */
export function WelcomePhoto(props: Props) {
  const { width, height } = useWindowDimensions();
  return width > height * SIDEWAYS || height < SHORT ? <Beside {...props} /> : <Full {...props} />;
}

/** The photo `drawn` tall in a space `w` wide: its top kept, slid across so the players are in the middle, its own court under it. */
function Photo({ photo, drawn, w, still }: { photo: Props['photo']; drawn: number; w: number; still: boolean }) {
  const reduced = useReducedMotion() || still;
  const settle = useSharedValue(reduced ? 1 : CLOSER);
  useEffect(() => { settle.value = reduced ? 1 : withTiming(1, { duration: SETTLE_MS, easing: Easing.out(Easing.cubic) }); }, [reduced, settle]);
  const move = useAnimatedStyle(() => ({ transform: [{ scale: settle.value }] }));
  const across = drawn * photo.wide;
  const left = -Math.max(0, Math.min(across - w, across * photo.players - w / 2));
  return (
    <View style={[StyleSheet.absoluteFill, styles.clip, { backgroundColor: photo.ground }]} accessible accessibilityRole="image" accessibilityLabel={photo.says}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.fromTop, move]}>
        <Image source={photo.source} style={{ position: 'absolute', top: 0, left, width: across, height: drawn }} contentFit="cover" priority="high" />
      </Animated.View>
    </View>
  );
}

function Full({ photo, onCreate, onLogIn, still = false }: Props) {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion() || still;
  const bottom = plainFoot(insets.bottom);
  const size = Math.max(26, Math.min(48, width * 0.094, height * 0.047));
  const words = NAME + NAME_GAP + size * LINE * 2 * Math.max(1, Math.min(GROW, fontScale));
  // As tall as leaves the shoes clear of the words and both players inside the sides, but always the full width.
  const clear = (height - bottom - BUTTON - CLEAR * 2 - words) / photo.feet;
  const drawn = Math.max(width / photo.wide, Math.min(clear, width / (photo.wide * photo.span)));
  const fade = (i: number) => (reduced ? undefined : FadeIn.delay(200 + i * 120).duration(560).easing(EASE_OUT));

  return (
    <View style={[styles.root, { backgroundColor: photo.ground }]}>
      <StatusBar style="light" animated />
      <Photo photo={photo} drawn={drawn} w={width} still={still} />
      <View pointerEvents="box-none" style={[styles.foot, { bottom }]}>
        <Animated.View entering={fade(0)} pointerEvents="none">
          <View style={styles.lockup}>
            <BrandMark size={21} color={NAME_ON_COURT} />
            <Text allowFontScaling={false} style={[styles.wordmark, { color: NAME_ON_COURT }]}>CourtSide</Text>
          </View>
          <Text accessibilityRole="header" maxFontSizeMultiplier={GROW} style={[styles.headline, { fontSize: size, lineHeight: size * LINE, letterSpacing: size * -0.03 }]}>Find someone{'\n'}to hit with.</Text>
        </Animated.View>
        <Animated.View entering={fade(1)} style={styles.actions}>
          <PhotoButton label="Create an account" onPress={onCreate} ground={LIGHT} ink={DARK} wide />
          <PhotoButton label="Log in" onPress={onLogIn} ground={DARK} ink={LIGHT} />
        </Animated.View>
      </View>
    </View>
  );
}

function PhotoButton({ label, onPress, ground, ink, wide = false }: { label: string; onPress: () => void; ground: string; ink: string; wide?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.button, wide && styles.buttonWide, { backgroundColor: ground }, pressed && styles.pressed]}>
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={[styles.buttonText, { color: ink }]}>{label}</Text>
    </Pressable>
  );
}

/** A tablet or a computer: the words and the ways in on the page, the photo beside them, the full height of the window. */
function Beside({ photo, onCreate, onLogIn, still = false }: Props) {
  const page = useThemedStyles(pageStyles);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // A narrow half would break "someone" in two.
  const size = Math.max(24, Math.min(46, (width / 2 - spacing.xxl * 2) / 4.8));
  return (
    <View style={page.root}>
      <ScrollView style={styles.half} contentContainerStyle={[styles.column, { paddingLeft: Math.max(spacing.xxl, insets.left) }]} bounces={false} showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
          <View style={styles.lockup}>
            <BrandMark size={24} />
            <Text allowFontScaling={false} style={[styles.wordmark, page.name]}>CourtSide</Text>
          </View>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={[page.headline, { fontSize: size, lineHeight: size * 1.09, letterSpacing: size * -0.03 }]}>Find someone{'\n'}to hit with.</Text>
          <InkButton label="Create an account" onPress={onCreate} style={styles.create} />
          <TextAction label="Log in" onPress={onLogIn} style={styles.logIn} />
        </View>
      </ScrollView>
      <View style={styles.half}><Photo photo={photo} drawn={Math.max(height, width / 2 / photo.wide)} w={width / 2} still={still} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  clip: { overflow: 'hidden' },
  fromTop: { transformOrigin: 'top' },
  foot: { position: 'absolute', left: spacing.xl, right: spacing.xl, gap: CLEAR },
  lockup: { flexDirection: 'row', alignItems: 'center', gap: 7, height: NAME, marginBottom: NAME_GAP },
  wordmark: { ...wordmarkFont('600'), fontSize: 19, lineHeight: 24, letterSpacing: -0.7 },
  headline: { ...font('600'), color: ON_COURT },
  actions: { flexDirection: 'row', gap: spacing.sm, width: '100%', maxWidth: 420 },
  button: { minHeight: BUTTON, borderRadius: radius.pill, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  buttonWide: { flex: 1 },
  buttonText: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2 },
  pressed: { transform: [{ scale: PRESS_SHRINK }] },
  half: { flex: 1 },
  column: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xxl },
  inner: { width: '100%', maxWidth: 380 },
  create: { alignSelf: 'stretch', minHeight: 50 },
  logIn: { alignSelf: 'center', marginTop: spacing.xs },
});

const pageStyles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', backgroundColor: colors.bg },
  name: { color: colors.brand },
  headline: { ...font('500'), color: colors.text, marginTop: spacing.sm, marginBottom: spacing.xxl },
});
