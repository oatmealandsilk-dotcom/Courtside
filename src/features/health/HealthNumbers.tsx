import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { PaneFade } from '@/components/PickEase';
import type { DailyHealth } from '@/data/types';
import * as haptics from '@/lib/haptics';
import { hoursAndMinutes } from '@/lib/format';
import { caloriesEaten } from '@/lib/integrations';
import { TextScale, colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';

/*
 * The top of the Health page: one number large, its week as bars, and the
 * other numbers as plain rows under it, each with its own small week. A tap on
 * a row brings that number up; a tap on a bar shows that day everywhere.
 *
 * It only says where a number sits against your own week. It never says good
 * or bad: this is general information, not medical advice.
 */

/** Another number brought up: the week's bars grow or shrink to it, and a bar picked eases to green as every choice does. */
const barEase = { transitionProperty: ['height', 'backgroundColor'] as ('height' | 'backgroundColor')[], transitionDuration: [220, 140], transitionTimingFunction: 'ease-out' as const };

/** The city courts' edges are strong already: their stronger one sat so near the picked day's color that it was lost in the row (Melbourne). */
const CITIES: readonly string[] = ['ao', 'roland-garros', 'wimbledon', 'us-open'];

interface Metric {
  key: string;
  /** Large, over the number. */
  name: string;
  /** In its row, and spoken. */
  spoken: string;
  read: (d: DailyHealth) => number;
  show: (n: number) => string;
  /** The gap to the week's average, in words ("1h 24m"). */
  gap: (n: number) => string;
}

const whole = (n: number) => Math.round(n).toLocaleString();
const plain = (key: string, name: string, read: Metric['read'], unit: string, gapUnit = unit): Metric => ({
  key, name, spoken: name, read, show: (n) => `${whole(n)}${unit}`, gap: (n) => `${whole(n)}${gapUnit}`,
});

const METRICS: Metric[] = [
  plain('recovery', 'Recovery', (d) => d.recovery, '%', ' points'),
  { key: 'sleep', name: 'Sleep', spoken: 'Sleep', read: (d) => d.sleepHours, show: hoursAndMinutes, gap: hoursAndMinutes },
  { ...plain('hrv', 'HRV', (d) => d.hrvMs, ' ms'), spoken: 'Heart rate variability' },
  plain('rhr', 'Resting heart rate', (d) => d.restingHeartRate, ' bpm'),
  plain('steps', 'Steps', (d) => d.steps, ''),
  // A food app's and a watch's are two different numbers: each has its own row and its own week.
  plain('calories', 'Calories eaten', (d) => (caloriesEaten(d.sources) ? d.calories : 0), ' kcal'),
  plain('burned', 'Calories burned', (d) => (caloriesEaten(d.sources) ? 0 : d.calories), ' kcal'),
  plain('protein', 'Protein', (d) => d.proteinGrams, 'g'),
];

/** A plain day ("2026-10-06") is read as that day here, at noon: read alone it is midnight in London, the day before in America. */
const dayOf = (date: string) => new Date(date.length === 10 ? `${date}T12:00:00` : date);
const keyOf = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

interface Day { key: string; when: Date; health?: DailyHealth }

/** The seven days ending on the newest one with numbers, oldest first; a day with none is a gap, not a skipped bar. */
function weekOf(history: DailyHealth[]): Day[] {
  const byDay = new Map<string, DailyHealth>();
  // Newest first, so the first one seen for a day is the one kept.
  history.forEach((h) => { const k = keyOf(dayOf(h.date)); if (!byDay.has(k)) byDay.set(k, h); });
  const last = dayOf(history[0].date);
  return Array.from({ length: 7 }, (_, i) => {
    const when = new Date(last.getFullYear(), last.getMonth(), last.getDate() - (6 - i), 12);
    return { key: keyOf(when), when, health: byDay.get(keyOf(when)) };
  });
}

const today = () => keyOf(new Date());
const dayWords = (d: Day) => (d.key === today() ? 'Today' : d.when.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }));

/** Where the day sits against the week's average, once there are enough days to have one. */
function against(metric: Metric, value: number, values: number[]): string | null {
  const had = values.filter((v) => v > 0);
  if (had.length < 3) return null;
  const average = had.reduce((a, v) => a + v, 0) / had.length;
  const off = value - average;
  if (Math.abs(off) < average * 0.03) return `About your week’s average of ${metric.show(average)}`;
  return `${metric.gap(Math.abs(off))} ${off < 0 ? 'below' : 'above'} your week’s average`;
}

export function HealthNumbers({ history }: { history: DailyHealth[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const city = CITIES.includes(useTheme().theme);
  const still = useReducedMotion();
  const week = weekOf(history);
  const values = (m: Metric) => week.map((d) => (d.health ? m.read(d.health) || 0 : 0));
  // Only what a source has sent: no row of dashes for a number nobody measures.
  const have = METRICS.filter((m) => values(m).some((v) => v > 0));
  const [picked, setPicked] = useState<string | null>(null);
  const [dayKey, setDayKey] = useState<string | null>(null);
  if (!have.length) return null;

  const metric = have.find((m) => m.key === picked) ?? have[0];
  const at = Math.max(0, week.findIndex((d) => d.key === dayKey)) || (dayKey === week[0].key ? 0 : 6);
  const day = week[at];
  const shown = values(metric);
  const top = Math.max(...shown);
  const value = shown[at];
  const line = value ? against(metric, value, shown) : null;

  return (
    <View>
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${metric.spoken}, ${dayWords(day)}: ${value ? metric.show(value) : 'nothing measured'}${line ? `. ${line}` : ''}`}>
        <PaneFade of={metric.key}>
        <View style={styles.head}>
          <Text style={styles.name}>{metric.name}</Text>
          <Text style={styles.when}>{dayWords(day)}</Text>
        </View>
        <Text style={styles.big} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={TextScale.TITLE}>
          {/* The digits large and light, their units small: "6h 6m", "58%". */}
          {value ? metric.show(value).split(/([\d.,]+)/).filter(Boolean).map((part, i) => (/\d/.test(part) ? part : <Text key={i} style={styles.unit}>{part}</Text>)) : '—'}
        </Text>
        <Text style={styles.against}>{line ?? (value ? ' ' : 'Nothing measured this day')}</Text>
        </PaneFade>
      </View>

      <View style={styles.chart}>
        {week.map((d, i) => {
          const v = shown[i];
          const on = i === at;
          return (
            <Pressable key={d.key} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${dayWords(d)}: ${v ? metric.show(v) : 'nothing measured'}`}
              onPress={() => { haptics.tap(); setDayKey(d.key); }} style={({ pressed }) => [styles.col, pressed && styles.pressed]}>
              <View style={styles.track}>
                <Animated.View style={[styles.bar, v ? { height: `${Math.max(6, Math.round((v / top) * 100))}%` } : styles.barNone, v && on ? styles.barOn : null, still ? null : barEase]} />
              </View>
              <Text style={[styles.letter, on && styles.letterOn]} maxFontSizeMultiplier={TextScale.CARD}>{d.when.toLocaleDateString(undefined, { weekday: 'narrow' })}</Text>
            </Pressable>
          );
        })}
      </View>

      <PaneFade of={metric.key}>
        {have.filter((m) => m !== metric).map((m, i) => {
          const mine = values(m);
          const high = Math.max(...mine);
          return (
            <Pressable key={m.key} accessibilityRole="button" accessibilityLabel={`${m.spoken}: ${mine[at] ? m.show(mine[at]) : 'nothing measured'}. Show its week`}
              onPress={() => { haptics.tap(); setPicked(m.key); }} style={({ pressed }) => [styles.row, i > 0 && styles.rowLine, pressed && styles.pressed]}>
              <Text style={styles.rowName} numberOfLines={1}>{m.name}</Text>
              <View style={styles.mini}>
                {mine.map((v, k) => <View key={week[k].key} style={[styles.miniBar, city && styles.miniCity, v ? { height: Math.max(3, Math.round((v / high) * 20)) } : styles.miniNone, v && k === at ? styles.barOn : null]} />)}
              </View>
              <Text style={styles.rowValue} numberOfLines={1}>{mine[at] ? m.show(mine[at]) : '—'}</Text>
            </Pressable>
          );
        })}
      </PaneFade>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md, paddingTop: spacing.sm },
  name: { ...typography.bodyStrong, color: colors.text },
  when: { ...typography.small, color: colors.textMuted },
  big: { ...font('400'), fontSize: 60, lineHeight: 66, letterSpacing: -2.4, color: colors.text, fontVariant: ['tabular-nums'], marginTop: spacing.xs },
  // In a browser a small unit keeping the figure's tall line made the line 13 taller than one with no unit, so the page
  // under it jumped between "58%" and "11,400".
  unit: { ...font('400'), fontSize: 26, letterSpacing: -0.4, color: colors.textMuted, ...(Platform.OS === 'web' ? { lineHeight: 26 } : null) },
  against: { ...typography.small, color: colors.textMuted },
  chart: { flexDirection: 'row', gap: spacing.sm, height: 132, marginTop: spacing.xl, marginBottom: spacing.lg },
  col: { flex: 1, alignItems: 'center', gap: spacing.sm },
  track: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '78%', maxWidth: 40, borderRadius: 4, backgroundColor: colors.border },
  barOn: { backgroundColor: colors.brand },
  barNone: { height: '2%', minHeight: 2 },
  letter: { ...typography.small, color: colors.textMuted },
  letterOn: { ...font('600'), color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 50 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowName: { ...typography.body, color: colors.text, flex: 1 },
  rowValue: { ...typography.bodyStrong, color: colors.text, fontVariant: ['tabular-nums'], minWidth: 84, textAlign: 'right' },
  mini: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 20 },
  miniBar: { width: 4, borderRadius: 1.5, backgroundColor: colors.borderStrong },
  miniCity: { backgroundColor: colors.border },
  miniNone: { height: 1 },
  pressed: { opacity: PRESS_DIM },
});
