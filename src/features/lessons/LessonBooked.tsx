import React, { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Avatar } from '@/components/ui';
import type { User } from '@/data/types';
import { TextScale, colors, font, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * The lesson is booked, said in the sheet it was booked in, as a hit that went up is (components/hits/HitUp): the time and
 * court stay where they are and the lines under them give way to this, you and your coach coming in one after the other.
 */
export function LessonBooked({ line, me, coach }: { line: string; me: User | null; coach: User | undefined }) {
  const styles = useThemedStyles(styleDefinitions);
  useEffect(() => { AccessibilityInfo.announceForAccessibility(`Your lesson is booked. ${line}`); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={styles.up}>
      <Animated.View entering={FadeInDown.duration(320).delay(140)} style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} accessibilityRole="header" style={styles.title}>Your lesson is booked.</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{line}</Text>
      </Animated.View>
      <View style={styles.faces}>
        {[me, coach].flatMap((u, i) => (u ? [<Animated.View key={u.id} entering={FadeIn.duration(240).delay(260 + i * 60)}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={52} grey /></Animated.View>] : []))}
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  up: { paddingTop: spacing.xxl, paddingBottom: spacing.md },
  words: { gap: 4 },
  title: { ...font('500'), fontSize: 28, lineHeight: 34, letterSpacing: -0.9, color: colors.text },
  line: { ...typography.body, fontSize: 16, lineHeight: 22, color: colors.textMuted },
  faces: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
});
