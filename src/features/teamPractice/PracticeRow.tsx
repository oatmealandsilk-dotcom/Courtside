import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { TeamPractice } from '@/data/types';
import { SHORT_WEEKDAY, inWords } from '@/lib/format';
import { colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

import { openPractice } from './PracticeCard';
import { asksWords, dayWords, practiceWaits, tally, timesWords } from './words';

/** One practice in a list: its day, its time and court, and where the answers stand. */
export function PracticeRow({ practice: p, line = true, roll = false }: { practice: TeamPractice; line?: boolean; /** Over, and nobody marked yet. */ roll?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const at = new Date(p.startsAt);
  const { coming } = tally(p);
  const end = p.calledOff ? 'Called off'
    : roll ? 'Mark who came'
      : !p.yours ? (p.answer !== null ? (p.answer ? 'You’re in' : 'You can’t') : practiceWaits(p) ? 'Answer' : '')
        : coming || !asksWords(p) ? `${coming} of ${p.team}` : asksWords(p);
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${dayWords(at)}, ${timesWords(p)}, ${p.place.name}${end ? `. ${end}` : ''}`} onPress={() => openPractice(p)} style={({ pressed }) => [styles.row, line && styles.line, pressed && { opacity: PRESS_DIM }]}>
      <View style={styles.day}>
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.weekday}>{inWords(at, SHORT_WEEKDAY)}</Text>
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.date, p.calledOff && styles.off]}>{at.getDate()}</Text>
      </View>
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.time, p.calledOff && styles.off]}>{timesWords(p)}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.quiet}>{p.place.name}</Text>
      </View>
      <View style={styles.end}>
        {end ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quiet, (roll || end === 'Answer') && styles.strong]}>{end}</Text> : null}
        <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
      </View>
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 68, paddingVertical: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  day: { width: 40, alignItems: 'center' },
  weekday: { ...typography.small, color: colors.textMuted },
  date: { ...font('600'), fontSize: 20, lineHeight: 24, color: colors.brand, fontVariant: ['tabular-nums'] },
  words: { flex: 1, minWidth: 0, gap: 1 },
  time: { ...typography.body, ...font('600'), color: colors.text },
  quiet: { ...typography.small, color: colors.textMuted },
  end: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  strong: { ...font('600'), color: colors.brand },
  off: { color: colors.textMuted, textDecorationLine: 'line-through' },
});
