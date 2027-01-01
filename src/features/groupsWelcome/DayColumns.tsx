import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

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
const FACE = 32;

/**
 * The seven days of this week or the next, from Monday, with who plays on each: their faces drop into it. `onToggle`: they
 * can be picked (`days`, 1 to 7), and your own face drops in. `tall`: how high they stand; `lit`: the one day picked out.
 */
export function DayColumns({ week, days = [], who, tall, lit, onToggle }: { tall?: number; lit?: number; week: 'now' | 'next'; days?: number[]; who: { id: ID; days: number[] }[]; onToggle?: (day: number) => void }) {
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
            <PickWords maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.day, !onToggle && !there.length && styles.none, on && styles.wordsOn]}>{inWords(date, { weekday: 'short' })}</PickWords>
            <PickWords maxFontSizeMultiplier={TextScale.CHROME} style={[styles.date, !onToggle && !there.length && styles.none, on && styles.wordsOn]}>{date.getDate()}</PickWords>
            <View style={styles.faces}>
              {shown.length < there.length ? <Text maxFontSizeMultiplier={1} style={[styles.more, on && styles.wordsOn]}>+{there.length - shown.length}</Text> : null}
              {[...shown].reverse().map((w, k) => { const u = person(w.id); return <Drop key={w.id} from={(tall ?? 120) * 0.6} wait={onToggle ? 0 : who.findIndex((x) => x.id === w.id) * 420 + i * 30} style={[styles.face, k > 0 && styles.lap]}><Avatar uri={u?.avatarUrl} name={u?.name ?? 'A player'} seed={u?.avatarSeed ?? w.id} size={FACE} /></Drop>; })}
              {onToggle && on && currentUser ? <Drop from={(tall ?? 120) * 0.7} wait={0} style={[styles.face, shown.length > 0 && styles.lap]}><Avatar uri={currentUser.avatarUrl} name={currentUser.name} seed={currentUser.avatarSeed} size={FACE} /></Drop> : null}
            </View>
          </>
        );
        return onToggle ? (
          <Pressable key={n} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => { if (on) haptics.untap(); else haptics.tap(); onToggle(n); }} style={({ pressed }) => [styles.column, styles.pick, !!tall && { height: tall }, pressed && styles.dim]}>{inside}</Pressable>
        ) : <View key={n} accessible accessibilityLabel={label} style={[styles.column, styles.show, !!tall && { height: tall }, lit === n && styles.lit]}>{inside}</View>;
      })}
    </View>
  );
}

/** A face falling into its day and settling with one small bounce. */
function Drop({ from, wait, style, children }: { from: number; wait: number; style: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const y = useSharedValue(-from);
  const seen = useSharedValue(0);
  useEffect(() => {
    seen.value = withDelay(wait, withTiming(1, { duration: 90 }));
    y.value = withDelay(wait, withSequence(
      withTiming(0, { duration: 320, easing: Easing.in(Easing.quad) }),
      withTiming(-10, { duration: 120, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 140, easing: Easing.in(Easing.quad) }),
    ));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const look = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ translateY: y.value }] }));
  return <Animated.View style={[style, look]}>{children}</Animated.View>;
}

const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  column: { flex: 1, minWidth: 0, alignItems: 'center', paddingTop: spacing.md, paddingBottom: spacing.sm, borderRadius: corner(16), backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  pick: { minHeight: 148 },
  show: { minHeight: 124 },
  on: { backgroundColor: colors.brandDim },
  lit: { backgroundColor: colors.brandDim },
  day: { ...typography.smallStrong, color: colors.text },
  date: { ...typography.small, fontSize: 12, lineHeight: 16, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  none: { color: colors.textMuted },
  wordsOn: { color: colors.brand },
  faces: { marginTop: 'auto', paddingTop: 6, alignItems: 'center' },
  face: { borderRadius: 18, borderWidth: 2, borderColor: colors.bg },
  lap: { marginTop: -7 },
  more: { ...typography.smallStrong, fontSize: 11, marginBottom: 2, color: colors.textMuted },
  dim: { opacity: PRESS_DIM },
});
