import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PickFill, PickWords } from '@/components/PickEase';
import { Avatar } from '@/components/ui';
import type { ID } from '@/data/types';
import { weekStart } from '@/features/commit/week';
import { inWords } from '@/lib/format';
import * as haptics from '@/lib/haptics';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { corner } from '@/theme/look';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** The faces a day has room for; the rest are a number. */
const FACES = 3;

/** The seven days of this week or the next, from Monday, with who plays on each. `onToggle`: they can be picked (`days`, 1 to 7). */
export function DayColumns({ week, days = [], who, onToggle }: { week: 'now' | 'next'; days?: number[]; who: { id: ID; days: number[] }[]; onToggle?: (day: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, currentUser } = useApp();
  const monday = weekStart();
  const person = (id: ID) => (id === currentUser?.id ? currentUser : users.find((u) => u.id === id));
  return (
    <View style={styles.row}>
      {Array.from({ length: 7 }, (_, i) => {
        const n = i + 1;
        const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i + (week === 'next' ? 7 : 0));
        const there = who.filter((w) => w.days.includes(n));
        const on = days.includes(n);
        const shown = there.length > FACES ? there.slice(0, FACES - 1) : there;
        const names = there.map((w) => (w.id === currentUser?.id ? 'you' : person(w.id)?.name.split(' ')[0] ?? 'a player'));
        const label = `${inWords(date, { weekday: 'long', month: 'long', day: 'numeric' })}${names.length ? `, ${names.join(', ')} playing` : ''}`;
        const inside = (
          <>
            {onToggle ? <PickFill on={on} style={styles.on} /> : null}
            <PickWords maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.day, !onToggle && !there.length && styles.none, on && styles.inkOn]}>{inWords(date, { weekday: 'short' })}</PickWords>
            <PickWords maxFontSizeMultiplier={TextScale.CHROME} style={[styles.date, !onToggle && !there.length && styles.none, on && styles.inkOn]}>{date.getDate()}</PickWords>
            <View style={styles.faces}>
              {shown.map((w, k) => { const u = person(w.id); return <View key={w.id} style={[styles.face, k > 0 && styles.lap]}><Avatar uri={u?.avatarUrl} name={u?.name ?? 'A player'} seed={u?.avatarSeed ?? w.id} size={24} /></View>; })}
              {shown.length < there.length ? <Text maxFontSizeMultiplier={1} style={[styles.more, on && styles.inkOn]}>+{there.length - shown.length}</Text> : null}
            </View>
          </>
        );
        return onToggle ? (
          <Pressable key={n} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => { if (on) haptics.untap(); else haptics.tap(); onToggle(n); }} style={({ pressed }) => [styles.column, styles.pick, pressed && styles.dim]}>{inside}</Pressable>
        ) : <View key={n} accessible accessibilityLabel={label} style={[styles.column, styles.show, !there.length && styles.empty]}>{inside}</View>;
      })}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  column: { flex: 1, minWidth: 0, alignItems: 'center', paddingTop: spacing.md, paddingBottom: spacing.sm, borderRadius: corner(16), backgroundColor: colors.brandDim, overflow: 'hidden' },
  pick: { minHeight: 148 },
  show: { minHeight: 124 },
  empty: { backgroundColor: colors.surfaceAlt },
  on: { backgroundColor: colors.brand },
  day: { ...typography.smallStrong, color: colors.brand },
  date: { ...typography.small, fontSize: 12, lineHeight: 16, color: colors.brand, fontVariant: ['tabular-nums'] },
  none: { color: colors.textMuted },
  inkOn: { color: colors.brandInk },
  faces: { marginTop: 'auto', paddingTop: 6, alignItems: 'center' },
  face: { borderRadius: 14, borderWidth: 2, borderColor: colors.bg },
  lap: { marginTop: -7 },
  more: { ...typography.smallStrong, fontSize: 11, color: colors.brand },
  dim: { opacity: PRESS_DIM },
});
