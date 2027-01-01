import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Submit } from '@/components/sheet/SheetForm';
import { SOFT, SOFT_DARK } from '@/components/ui/SoftGround';
import * as haptics from '@/lib/haptics';
import { font, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';
import { FLAMES, flameStage } from './flameColor';
import { FlameArt, flameAt, flameHeight } from './FlameArt';
import { streakLine, streakTitle, type Streak } from './streak';

/** It sets off as the page before it fades, lands, and only then opens onto the photo. */
const OFF = 90;
const TRAVEL = 860;
const LANDED = OFF + TRAVEL;
/** Room round the flame for its line. */
const PAD = 8;

/**
 * The flame after a hit (Dec 31, owner: "Flame should show up after your hit once it completes good transition in"): today's
 * tick on the Good hit page (`from`, its middle on the page) turns into a small flame, which grows to its place in one
 * movement and opens onto your photo. Laid over that page, on the same ground, so nothing but the flame moves.
 */
export function FlameRise({ streak, width, height, insetTop, foot, from, dark, onContinue }: {
  streak: Streak; width: number; height: number; insetTop: number; foot: number;
  from: { x: number; y: number } | null;
  dark: boolean;
  onContinue: () => void;
}) {
  const ink = dark ? SOFT_DARK : SOFT;
  const room = height - insetTop - 56 - 130 - 90 - foot;
  const flame = Math.max(90, Math.min(Math.min(width, 480) * 0.6, (room * 68) / 110));
  const tall = flameHeight(flame);
  const top = insetTop + 56 + Math.max(0, (room - tall) / 2);
  const start = from ?? { x: width / 2, y: top + tall / 2 };
  const small = 34 / tall;
  // It sets off in yesterday's color: the day it turns blue, purple or golden, it turns as it opens.
  const rising = FLAMES[flameStage(Math.max(1, streak.days - 1))].line;
  const go = useSharedValue(0);
  const open = useSharedValue(0);
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    go.value = withDelay(OFF, withTiming(1, { duration: TRAVEL, easing: Easing.bezier(0.35, 0, 0.1, 1) }));
    open.value = withDelay(LANDED + 60, withTiming(1, { duration: 650, easing: EASE_OUT }));
    const t = setTimeout(() => { setLanded(true); haptics.reward(); }, LANDED);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const dx = start.x - width / 2;
  const dy = start.y - (top + tall / 2);
  const moving = useAnimatedStyle(() => ({
    opacity: 1 - open.value,
    transform: [{ translateX: dx * (1 - go.value) }, { translateY: dy * (1 - go.value) }, { scale: small + (1 - small) * go.value }],
  }));
  // Only once the flame is in its place: until then this page's own ground is not needed.
  const art = useAnimatedStyle(() => ({ opacity: go.value < 1 ? 0 : 1 }));
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, art]}>
        <FlameArt width={width} height={height} top={top} flame={flame} photo={streak.photo} days={streak.days} lit still dark={dark} />
      </Animated.View>
      <Animated.View pointerEvents="none" entering={FadeIn.duration(160)} style={{ position: 'absolute', left: (width - flame) / 2 - PAD, top: top - PAD }}>
        <Animated.View style={moving}>
          <Svg width={flame + PAD * 2} height={tall + PAD * 2}>
            <Path d={flameAt(PAD, PAD, flame / 68)} fill={rising} stroke={rising} strokeWidth={(3.6 * flame) / 68} strokeLinejoin="round" />
          </Svg>
        </Animated.View>
      </Animated.View>
      {landed ? (
        <>
          <Animated.View entering={FadeInDown.delay(120).duration(420).easing(EASE_OUT)} style={[styles.words, { top: top + tall + 30 }]}>
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.1} style={[styles.title, { color: ink.ink, fontSize: Math.min(42, (width - 32) / 8.3) }]}>{streakTitle(streak.days)}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, { color: ink.words }]}>{streakLine(streak)}</Text>
          </Animated.View>
          <Animated.View entering={FadeIn.delay(420).duration(300)} style={[styles.foot, { paddingBottom: foot }]}>
            <Submit label="Continue" onPress={onContinue} />
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  words: { position: 'absolute', left: spacing.lg, right: spacing.lg, alignItems: 'center', gap: 8 },
  title: { ...font('500'), fontSize: 42, lineHeight: 50, letterSpacing: -1.5, textAlign: 'center' },
  line: { ...typography.body, fontSize: 17, lineHeight: 24, textAlign: 'center' },
  foot: { position: 'absolute', bottom: 0, width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.sm },
});
