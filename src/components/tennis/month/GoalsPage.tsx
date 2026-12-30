import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { EmptyState } from '@/components/ui';
import type { PlayerGoal, User } from '@/data/types';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { GreenWord } from './DayPart';
import { Part, WordRow } from './PlainRows';
import { goalSub } from './TheirPage';
import { useMonthTones } from './tones';

export const addGoal = () => router.push({ pathname: '/tennis-sheet', params: { kind: 'goal' } });
export const addTournament = () => router.push({ pathname: '/onboarding', params: { from: 'edit', step: '4' } });

/** Your goals: the ones you are on, then the ones you have done. A tap opens its sheet, to mark it done, change it or take it off. */
export function GoalsPage({ user }: { user: User }) {
  const goals = user.profile.goals;
  if (!goals.length) return <EmptyState icon="flag-outline" title="No goals yet" body="Pick something to work toward, like a better second serve. Coaches plan around it." action={{ label: 'Add a goal', onPress: addGoal }} />;
  const row = (g: PlayerGoal) => (
    <WordRow
      key={g.id}
      title={g.label}
      sub={g.done ? goalSub(g)?.replace(/^Done · /, '').replace(/^Done$/, '') || undefined : goalSub(g)}
      quiet={g.done}
      spoken={[g.label, goalSub(g), 'Mark done, edit or remove'].filter(Boolean).join('. ')}
      onPress={() => router.push({ pathname: '/tennis-sheet', params: { kind: 'goal', id: g.id } })}
    />
  );
  const going = goals.filter((g) => !g.done);
  const done = goals.filter((g) => g.done);
  return (
    <View>
      <Part first title="In progress">{going.map(row)}</Part>
      <Part first={!going.length} title="Done">{done.map(row)}</Part>
    </View>
  );
}

/** A page of yours with nothing on it yet: what there is none of, and the one thing to do about it. */
export function NothingYet({ words, ask, spoken, onPress }: { words: string; ask: string; spoken: string; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const tones = useMonthTones();
  return (
    <View style={styles.none}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.words}>{words}</Text>
      <GreenWord label={ask} spoken={spoken} tones={tones} onPress={onPress} />
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  none: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 58 },
  words: { ...typography.body, fontSize: 16, lineHeight: 21, color: colors.textMuted, flexShrink: 1 },
});
