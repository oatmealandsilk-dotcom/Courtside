import React from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { colors, font, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import type { DayName } from './byDay';

/** "Tomorrow  Dec 29", over the first of a day's hits in a list. The cards under it say only their time. */
export function DayHeading({ day, style }: { day: DayName | undefined; style?: StyleProp<TextStyle> }) {
  const styles = useThemedStyles(styleDefinitions);
  if (!day) return null;
  return (
    <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={[styles.day, style]}>
      {day.name}<Text style={styles.date}>{`  ${day.date}`}</Text>
    </Text>
  );
}

const styleDefinitions = StyleSheet.create({
  day: { ...typography.bodyStrong, ...font('700'), fontSize: 17, lineHeight: 22, letterSpacing: -0.4, color: colors.text },
  date: { ...font('400'), color: colors.textMuted },
});
