import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { TextAction } from '@/components/plain/Plain';
import type { ID } from '@/data/types';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { DayColumns } from './DayColumns';
import { WELCOME_PATH } from './groupsWelcome';

/** On your practice group's page: who said they play which day, this week, or next if nobody has for this one. Nothing on a database without plans (306). */
export function WeekBoard({ groupId }: { groupId: ID }) {
  const styles = useThemedStyles(styleDefinitions);
  const { practicePlans, currentUserId, actions } = useApp();
  useEffect(() => { void actions.loadPracticePlans(groupId); }, [groupId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!practicePlans || practicePlans === 'off' || practicePlans.groupId !== groupId) return null;
  const week = practicePlans.rows.some((r) => r.now?.length) ? 'now' : 'next';
  const who = practicePlans.rows.flatMap((r) => { const days = r[week]; return days?.length ? [{ id: r.id, days }] : []; });
  const mine = practicePlans.rows.some((r) => r.id === currentUserId && (r.now?.length || r.next?.length));
  return (
    <View style={styles.block}>
      <View style={styles.top}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{week === 'now' ? 'Who’s playing when' : 'Who’s playing when, next week'}</Text>
        <TextAction small label={mine ? 'Change my days' : 'Pick my days'} onPress={() => router.push({ pathname: WELCOME_PATH, params: { days: groupId } })} />
      </View>
      {who.length ? <DayColumns week={week} who={who} /> : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>Nobody has picked their days yet.</Text>}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  block: { gap: spacing.md },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  title: { ...typography.bodyStrong, color: colors.text, flexShrink: 1 },
  quiet: { ...typography.small, lineHeight: 19, color: colors.textMuted },
});
