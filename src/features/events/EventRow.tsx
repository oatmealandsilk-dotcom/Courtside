import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { SHORT_WEEKDAY, inWords } from '@/lib/format';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import type { EventItem } from './model';

/** One event in a list, on a practice row's own measures (features/teamPractice/PracticeRow): its day, what it is, when and where, and how it stands. */
export function EventRow({ event: e, line = true }: { event: EventItem; line?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Press accessibilityRole="link" accessibilityLabel={`${e.name}, ${e.day} at ${e.time}, ${e.place}${e.end ? `. ${e.end}` : ''}`} onPress={() => router.push(e.href as never)} style={[styles.row, line && styles.line]}>
      <View style={styles.day}>
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.weekday}>{inWords(e.date, SHORT_WEEKDAY)}</Text>
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.date}>{e.date.getDate()}</Text>
      </View>
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.name}>{e.name}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.quiet}>{e.line ?? `${e.time}, ${e.place}`}</Text>
      </View>
      {e.end ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quiet, styles.end, e.now && styles.now]}>{e.end}</Text> : null}
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
    </Press>
  );
}

const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 66, paddingVertical: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  day: { width: 36, alignItems: 'center', marginRight: spacing.xs },
  weekday: { ...typography.small, color: colors.textMuted },
  date: { ...font('600'), fontSize: 20, lineHeight: 24, color: colors.brand, fontVariant: ['tabular-nums'] },
  words: { flex: 1, minWidth: 0, gap: 1 },
  name: { ...typography.body, ...font('600'), color: colors.text },
  quiet: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  end: { fontVariant: ['tabular-nums'] },
  now: { ...font('600'), color: colors.brand },
});
