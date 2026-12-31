import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { FeedGroup, TeamPractice } from '@/data/types';
import { GroupTile } from '@/features/groups/GroupTile';
import { paleGreen } from '@/features/lessons/look';
import { colors, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

import { AnswerButtons, openPractice } from './PracticeCard';
import { whenWords } from './words';

/** At the top of Notifications: "Are you coming?", with both answers. It goes once you have said. */
export function PracticeAsk({ practice, group }: { practice: TeamPractice; group?: FeedGroup }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.box, { backgroundColor: paleGreen() }]}>
      <Pressable accessibilityRole="link" accessibilityLabel={`${group?.name ?? 'Your group'} practice, ${whenWords(practice)}. Are you coming?`} onPress={() => openPractice(practice)} style={({ pressed }) => [styles.row, pressed && { opacity: PRESS_DIM }]}>
        <GroupTile name={group?.name ?? 'Practice'} look={group?.look} size={44} />
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{group?.name ?? 'Your group'} practice: are you coming?</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{whenWords(practice)}, {practice.place.name}</Text>
        </View>
      </Pressable>
      <AnswerButtons practice={practice} soft />
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  box: { padding: spacing.md, gap: spacing.md, borderRadius: corner(18), marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  words: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...typography.bodyStrong, color: colors.text },
  quiet: { ...typography.small, color: colors.textMuted },
});
