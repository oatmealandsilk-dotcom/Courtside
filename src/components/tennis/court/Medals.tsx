import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Press } from '@/components/Press';
import type { AchievementProgress } from '@/lib/badges';
import { colors, font, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { Ball } from './Ball';

const BALL = 26;
/** What wins the ones that take a single thing; the rest say how far along you are. */
const HOW: Record<string, string> = {
  'ach-first-serve': 'Log your first session',
  'ach-first-win': 'Win a match',
  'ach-tournament': 'Enter a tournament',
};

/** The one you are closest to: the most of the way there, and of those level, the first in the list. */
export const nextMedal = (medals: AchievementProgress[]) => medals.filter((m) => !m.unlocked).sort((a, b) => b.progress - a.progress)[0];

/** Your achievements as balls in a row, one lying there for each you have won and a ring for each to come, then the next one. */
export function Medals({ medals, onPress }: { medals: AchievementProgress[]; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const won = medals.filter((m) => m.unlocked).length;
  const next = nextMedal(medals);
  const how = next ? HOW[next.achievement.id] ?? `${next.current} of ${next.target} ${next.unit} so far` : '';
  return (
    <Press accessibilityRole="link" accessibilityLabel={`${won} of ${medals.length} achievements${next ? `. Next, ${next.achievement.name}: ${how}` : ''}`} onPress={onPress} style={styles.all}>
      <View style={styles.row}>
        {medals.map((m, i) => (
          // The won ones first, whichever they were, so the row fills from the left.
          <View key={m.achievement.id} style={styles.spot}>{i < won ? <View style={styles.ball}><Ball size={BALL} /></View> : <View style={styles.ring} />}</View>
        ))}
      </View>
      {next ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.next}><Text style={styles.name}>{next.achievement.name}</Text> is next. {how}.</Text> : null}
    </Press>
  );
}

const styleDefinitions = StyleSheet.create({
  all: { paddingVertical: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -2 },
  spot: { width: BALL + 2, height: BALL + 4, alignItems: 'center', justifyContent: 'center' },
  ball: { width: BALL, height: BALL },
  ring: { width: BALL - 4, height: BALL - 4, borderRadius: BALL, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.textFaint },
  next: { ...typography.body, lineHeight: 21, color: colors.textMuted, marginTop: 8 },
  name: { ...font('600'), color: colors.text },
});
