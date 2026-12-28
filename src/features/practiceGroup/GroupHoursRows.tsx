import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Toggle } from '@/components/ui';
import type { FeedGroup, GroupHours, ID } from '@/data/types';
import { hoursSpoken, hoursWords, shortDay } from '@/features/practiceGroup/hours';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';

type Hours = GroupHours | null | 'off' | undefined;

/** The group's to beat: its best week, the most days in one, and the streak it is on. */
export function GroupRecords({ hours, groupId, streak }: { hours: Hours; groupId: ID; streak: number }) {
  const styles = useThemedStyles(styleDefinitions);
  if (!hours || hours === 'off' || hours.groupId !== groupId || !hours.bestWeek) return null;
  const { bestWeek, mostDays } = hours;
  const rows = [
    { name: 'Best week', when: `Week of ${shortDay(bestWeek.week)}`, n: hoursWords(bestWeek.n), spoken: hoursSpoken(bestWeek.n) },
    ...(mostDays ? [{ name: 'Most days in a week', when: `Week of ${shortDay(mostDays.week)}, everyone’s added up`, n: String(mostDays.n), spoken: String(mostDays.n) }] : []),
    ...(streak > 1 ? [{ name: 'Weeks kept in a row', when: 'Now', n: String(streak), spoken: String(streak) }] : []),
  ];
  return (
    <View>
      <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, styles.head]}>Records</Text>
      {rows.map((r) => (
        <View key={r.name} style={styles.row} accessible accessibilityLabel={`${r.name}: ${r.spoken}. ${r.when}`}>
          <View style={styles.words}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.plain}>{r.name}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{r.when}</Text>
          </View>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.n}>{r.n}</Text>
        </View>
      ))}
    </View>
  );
}

/** Your own two: your hours out again, and this group's phone alerts. */
export function GroupSwitches({ hours, group }: { hours: Hours; group: FeedGroup }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  // As it was just set, while it saves.
  const [saving, setSaving] = useState<{ on?: boolean; alerts?: boolean } | null>(null);
  if (!hours || hours === 'off' || hours.groupId !== group.id) return null;
  const flip = async (set: { on?: boolean; alerts?: boolean }) => {
    if (saving) return;
    setSaving(set);
    try { await actions.setGroupHours(group.id, set); } catch (e) {
      showToast({ title: e instanceof Error ? e.message : 'That didn’t save. Try again.', icon: 'alert-circle-outline' });
    }
    setSaving(null);
  };
  const row = (name: string, about: string, value: boolean, onChange: (next: boolean) => void) => (
    <View style={styles.row}>
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.plain}>{name}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{about}</Text>
      </View>
      <Toggle value={value} onChange={onChange} accessibilityLabel={name} />
    </View>
  );
  return (
    <View>
      {/* Off, it is asked at the top instead, with what it means. */}
      {hours.on ? row('Count my hours', 'Off takes yours out of the group’s number, past weeks too.', saving?.on ?? hours.on, (on) => { void flip({ on }); }) : null}
      {row('Phone alerts', 'When you’re the last one left, when the group passes last time, and when everyone keeps their promise.', saving?.alerts ?? hours.alerts, (alerts) => { void flip({ alerts }); })}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  head: { paddingBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  words: { flex: 1, minWidth: 0, gap: 2 },
  name: { ...typography.bodyStrong, color: colors.text },
  plain: { ...typography.body, color: colors.text },
  quiet: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  n: { ...typography.title, fontSize: 21, color: colors.text, fontVariant: ['tabular-nums'] },
});
