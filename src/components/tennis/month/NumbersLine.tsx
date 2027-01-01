import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { stripItems, type PerWeek } from '@/features/players/tennisProfile';
import type { User } from '@/data/types';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font } from '@/theme';
import { TextScale, oneLine } from '@/theme/textScale';
import { useMonthTones } from './tones';

/** The numbers said on the line, from the same strip the player card shows, so the two never differ. */
export interface LineNumber { key: string; figure: string; word: string; spoken: string }
const WORD: Record<string, (figure: string) => string> = {
  record: () => 'record',
  hours: (f) => (f === '1' ? 'hour' : 'hours'),
  streak: () => 'days in a row',
};
export function lineNumbers(user: Pick<User, 'stats' | 'profile'>, week: PerWeek | null = null): LineNumber[] {
  return stripItems(user, 9, week).flatMap((i) => (WORD[i.key] ? [{ key: i.key, figure: i.figure, word: WORD[i.key](i.figure), spoken: i.spoken }] : []));
}

/** One quiet line of totals, "24–17 record", "128 hours", "9 days in a row"; what there is none of is left out. Yours opens Your sessions, where they come from. */
export function NumbersLine({ numbers, onPress, large = false }: { numbers: LineNumber[]; onPress?: () => void; /** The court page: each number large in the court's color, its word under it, in even columns. */ large?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const tones = useMonthTones();
  if (!numbers.length) return null;
  const line = large ? (
    <View style={styles.large}>
      {numbers.map((x) => (
        <View key={x.key} style={styles.column}>
          <Text {...oneLine(TextScale.CARD)} style={[styles.figureLarge, { color: tones.link }]}>{x.figure}</Text>
          <Text {...oneLine(TextScale.CARD)} style={styles.wordLarge}>{x.word.replace(/^./, (c) => c.toUpperCase())}</Text>
        </View>
      ))}
    </View>
  ) : (
    <View style={[styles.line, numbers.length < 3 && styles.few]}>
      {numbers.map((x) => (
        <Text key={x.key} maxFontSizeMultiplier={TextScale.CARD} style={styles.word}><Text style={styles.figure}>{x.figure}</Text> {x.word}</Text>
      ))}
    </View>
  );
  const said = numbers.map((x) => x.spoken).join(', ');
  if (!onPress) return <View accessible accessibilityLabel={said}>{line}</View>;
  return <Pressable accessibilityRole="link" accessibilityLabel={`${said}. See your sessions`} onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>{line}</Pressable>;
}

const styleDefinitions = StyleSheet.create({
  pressed: { opacity: PRESS_DIM },
  line: { minHeight: 48, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'space-between', columnGap: 16, paddingVertical: 8 },
  // One or two of them start at the left, as words do, not pushed to the two edges.
  few: { justifyContent: 'flex-start', columnGap: 28 },
  word: { fontSize: 13, lineHeight: 20, color: colors.textMuted },
  large: { flexDirection: 'row', gap: 12, paddingVertical: 10 },
  column: { flex: 1, minWidth: 0 },
  figureLarge: { ...font('600'), fontSize: 22, lineHeight: 27, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  wordLarge: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  figure: { ...font('600'), fontSize: 15, color: colors.text, fontVariant: ['tabular-nums'] },
});
