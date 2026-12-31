import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { dayMoment } from '@/features/hits/anytime';
import { SHORT_WEEKDAY, inWords } from '@/lib/format';
import { colors, font } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** The day of a hit as a page off a calendar: "SAT" over "2". `over`: played or called off, so it goes grey. */
export function DayTile({ startsAt, size = 44, over = false }: { startsAt: string; size?: number; over?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const d = dayMoment(startsAt);
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.tile, { width: size, height: size, borderRadius: Math.round(size * 0.26) }]}>
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.day, over && styles.quiet]}>{inWords(d, SHORT_WEEKDAY).toUpperCase()}</Text>
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.num, { fontSize: Math.round(size * 0.42), lineHeight: Math.round(size * 0.46) }, over && styles.quiet]}>{d.getDate()}</Text>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  day: { ...font('600'), fontSize: 10, lineHeight: 12, letterSpacing: 0.4, color: colors.danger },
  num: { ...font('600'), color: colors.text },
  quiet: { color: colors.textFaint },
});
