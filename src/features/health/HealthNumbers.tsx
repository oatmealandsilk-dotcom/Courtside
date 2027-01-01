import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle, Path } from 'react-native-svg';

import { PaneFade } from '@/components/PickEase';
import { SoftGround } from '@/components/ui/SoftGround';
import type { DailyHealth } from '@/data/types';
import * as haptics from '@/lib/haptics';
import { hoursAndMinutes } from '@/lib/format';
import { caloriesEaten } from '@/lib/integrations';
import { TextScale, colors, font, pageIsDark, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';

/*
 * The top of the Health page, words first (Dec 31, owner's pick, after "don't make stuff look like a spreadsheet"): what
 * happened, said as you would say it ("You slept less than usual"), its week under it (sleep as seven moons, fuller for a
 * longer night; anything else as bars), and the other numbers as tiles that each say how they compare. A tap on a tile
 * brings that one up; a tap on a day shows that day everywhere.
 *
 * It only says where a number sits against your own week. It never says good
 * or bad: this is general information, not medical advice.
 */

/** Another number brought up: the week's bars grow or shrink to it, and a bar picked eases to green as every choice does. */
const barEase = { transitionProperty: ['height', 'backgroundColor'] as ('height' | 'backgroundColor')[], transitionDuration: [220, 140], transitionTimingFunction: 'ease-out' as const };

interface Metric {
  key: string;
  /** On its tile. */
  name: string;
  /** As the big words say it: "Your recovery is lower than usual". */
  said: string;
  icon: keyof typeof Ionicons.glyphMap;
  /** Whether "more" or "higher" fits it. */
  more: 'more' | 'higher';
  /** Adds up through the day: until it is over, less than usual says nothing. */
  grows?: boolean;
  read: (d: DailyHealth) => number;
  show: (n: number) => string;
  /** The gap to the week's average, in words ("1h 24m"). */
  gap: (n: number) => string;
}

const whole = (n: number) => Math.round(n).toLocaleString();
const plain = (key: string, name: string, said: string, icon: Metric['icon'], more: Metric['more'], read: Metric['read'], unit: string, gapUnit = unit): Metric => ({
  key, name, said, icon, more, read, show: (n) => `${whole(n)}${unit}`, gap: (n) => `${whole(n)}${gapUnit}`,
});

/** Sleep first: everyone knows what a short night is. */
const METRICS: Metric[] = [
  { key: 'sleep', name: 'Sleep', said: 'sleep', icon: 'moon-outline', more: 'more', read: (d) => d.sleepHours, show: hoursAndMinutes, gap: hoursAndMinutes },
  plain('recovery', 'Recovery', 'recovery', 'battery-half-outline', 'higher', (d) => d.recovery, '%', ' points'),
  plain('rhr', 'Resting heart', 'resting heart rate', 'heart-outline', 'higher', (d) => d.restingHeartRate, ' bpm'),
  { ...plain('steps', 'Steps', 'steps', 'walk-outline', 'more', (d) => d.steps, ''), grows: true },
  // A food app's and a watch's are two different numbers: each has its own tile and its own week.
  { ...plain('calories', 'Calories eaten', 'calories eaten', 'restaurant-outline', 'more', (d) => (caloriesEaten(d.sources) ? d.calories : 0), ' kcal'), grows: true },
  { ...plain('burned', 'Calories burned', 'calories burned', 'flame-outline', 'more', (d) => (caloriesEaten(d.sources) ? 0 : d.calories), ' kcal'), grows: true },
  plain('hrv', 'HRV', 'heart rate variability', 'pulse-outline', 'higher', (d) => d.hrvMs, ' ms'),
  { ...plain('protein', 'Protein', 'protein', 'nutrition-outline', 'more', (d) => d.proteinGrams, 'g'), grows: true },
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

/** A day against its week: how it compares in two or three words, and by how much. None until there are days enough to have a usual. */
interface Compared { side: 'less' | 'same' | 'more'; words: string; by: string }
function compare(metric: Metric, value: number, values: number[], day: Day): Compared | null {
  const had = values.filter((v) => v > 0);
  if (!value || had.length < 3) return null;
  const average = had.reduce((a, v) => a + v, 0) / had.length;
  const off = value - average;
  const by = `${metric.gap(Math.abs(off))} ${off < 0 ? 'under' : 'over'} your average`;
  const less = metric.more === 'more' ? 'less' : 'lower';
  // Still adding up: short of usual at noon is only noon.
  if (metric.grows && day.key === today() && off < average * 0.03) return { side: 'same', words: 'So far today', by: '' };
  if (Math.abs(off) < average * 0.03) return { side: 'same', words: 'Same as usual', by: 'about your average' };
  return off < 0 ? { side: 'less', words: `${less[0].toUpperCase()}${less.slice(1)} than usual`, by } : { side: 'more', words: `${metric.more === 'more' ? 'More' : 'Higher'} than usual`, by };
}

/** The big words: "You slept less than usual", "Your recovery is lower than usual", "11,400 steps so far today". */
function headline(metric: Metric, value: number, compared: Compared | null): string {
  if (!value) return metric.key === 'sleep' ? 'No sleep measured' : `No ${metric.said} measured`;
  if (metric.key === 'sleep') {
    return !compared ? `You slept ${metric.show(value)}` : compared.side === 'same' ? 'You slept the same as usual' : `You slept ${compared.side} than usual`;
  }
  if (!compared || compared.words === 'So far today') {
    // Steps name themselves; anything else is named under it.
    return `${metric.show(value)}${metric.key === 'steps' ? ' steps' : ''}${compared ? ' so far today' : ''}`;
  }
  // "Steps" and "calories" are many; the rest are one.
  const many = metric.said === 'steps' || metric.said.startsWith('calories');
  if (many) return compared.side === 'same' ? `As many ${metric.said} as usual` : `${compared.side === 'less' ? 'Fewer' : 'More'} ${metric.said} than usual`;
  return `Your ${metric.said} is ${compared.side === 'same' ? 'the same as usual' : compared.words.toLowerCase()}`;
}

/** "7:54": a night's length where "7h 54m" has no room. */
const clock = (hours: number) => { const m = Math.round(hours * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };

/**
 * A night as a moon: 8 hours or more is a full one, and each hour short takes a quarter off it, so a short night can be told from
 * a full one across the room (owner, Dec 31: first "too exaggarated", then "abit more telling"). The day picked is the largest.
 */
const FULL_NIGHT = 8;
function Moon({ hours, size }: { hours: number; size: number }) {
  const lit = hours ? Math.min(1, Math.max(0.1, 1 - (FULL_NIGHT - hours) * 0.25)) : 0;
  const across = Math.abs(1 - 2 * lit) * 17;
  const dark = pageIsDark();
  return (
    <Svg width={size} height={size} viewBox="-18 -18 36 36">
      <Circle r={17} fill={dark ? '#46534C' : '#4B574F'} />
      {lit ? <Path fill={dark ? '#F0CF78' : '#F0BE4B'} d={`M0 -17A17 17 0 0 1 0 17A${across} 17 0 0 ${lit > 0.5 ? 1 : 0} 0 -17Z`} /> : null}
    </Svg>
  );
}

export function HealthNumbers({ history }: { history: DailyHealth[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const narrow = useWindowDimensions().width < 360;
  const week = weekOf(history);
  const values = (m: Metric) => week.map((d) => (d.health ? m.read(d.health) || 0 : 0));
  // Only what a source has sent: no empty tile for a number nobody measures.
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
  const compared = compare(metric, value, shown, day);
  const title = headline(metric, value, compared);
  const sleep = metric.key === 'sleep';
  const when = sleep && day.key === today() ? 'last night' : dayWords(day);
  // Under it, the number itself, when, and by how much. Nothing said twice: with no usual yet, the big words hold the number.
  const line = !value ? dayWords(day)
    : compared?.by ? `${metric.show(value)}${when === 'last night' ? ' last night' : when === 'Today' ? ' today' : ` on ${when}`}, ${compared.by}.`
      : sleep ? (when === 'last night' ? 'Last night' : when)
        : `${metric.said[0].toUpperCase()}${metric.said.slice(1)}${compared ? '' : `, ${when === 'Today' ? 'today' : when}`}`;

  return (
    <View>
      <View style={styles.hero}>
        <SoftGround radius={corner(20)} dark={pageIsDark()} />
        <PaneFade of={metric.key}>
          <View accessible accessibilityRole="header" accessibilityLiveRegion="polite" accessibilityLabel={`${title}. ${line}`}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{title}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{line}</Text>
          </View>
          <View style={styles.week}>
            {week.map((d, i) => {
              const v = shown[i];
              const on = i === at;
              return (
                <Pressable key={d.key} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${dayWords(d)}: ${v ? metric.show(v) : 'nothing measured'}`}
                  onPress={() => { haptics.tap(); setDayKey(d.key); }} style={({ pressed }) => [styles.col, pressed && styles.pressed]}>
                  {sleep ? <View style={styles.moon}><Moon hours={v} size={on ? (narrow ? 38 : 44) : narrow ? 28 : 32} /></View> : (
                    <View style={styles.track}>
                      <Animated.View style={[styles.bar, v ? { height: `${Math.max(6, Math.round((v / top) * 100))}%` } : styles.barNone, v && on ? styles.barOn : null, still ? null : barEase]} />
                    </View>
                  )}
                  <Text style={[styles.letter, on && styles.letterOn]} maxFontSizeMultiplier={TextScale.CHROME}>{d.when.toLocaleDateString(undefined, { weekday: 'narrow' })}</Text>
                  {sleep ? <Text numberOfLines={1} style={[styles.hours, on && styles.letterOn]} maxFontSizeMultiplier={1.1}>{v ? (narrow ? clock(v) : metric.show(v)) : '–'}</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </PaneFade>
      </View>

      <PaneFade of={metric.key} style={styles.tiles}>
        {have.filter((m) => m !== metric).map((m) => {
          const mine = values(m);
          const now = mine[at];
          const words = compare(m, now, mine, day)?.words ?? null;
          const number = now ? m.show(now) : 'Not measured';
          return (
            <Pressable key={m.key} accessibilityRole="button" accessibilityLabel={`${m.said[0].toUpperCase()}${m.said.slice(1)}: ${now ? `${number}${words ? `, ${words.toLowerCase()}` : ''}` : 'nothing measured'}. Show its week`}
              onPress={() => { haptics.tap(); setPicked(m.key); }} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
              <View style={styles.tileHead}>
                <Ionicons name={m.icon} size={17} color={colors.brand} />
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.tileName} numberOfLines={1}>{m.name}</Text>
              </View>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.tileWords, !now && styles.tileNone]} numberOfLines={2}>{words ?? number}</Text>
              {words ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.tileNumber} numberOfLines={1}>{number}</Text> : null}
            </Pressable>
          );
        })}
      </PaneFade>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  hero: { borderRadius: corner(20), padding: 18, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  title: { ...font('700'), fontSize: 25, lineHeight: 30, letterSpacing: -0.6, color: colors.text },
  line: { ...typography.body, lineHeight: 21, color: colors.textMuted, marginTop: 5 },
  week: { flexDirection: 'row', marginTop: 18, marginHorizontal: -6 },
  col: { flex: 1, alignItems: 'center', gap: 4 },
  track: { height: 88, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '72%', maxWidth: 40, borderRadius: 5, backgroundColor: colors.borderStrong, opacity: 0.55 },
  barOn: { backgroundColor: colors.brand, opacity: 1 },
  barNone: { height: '2%', minHeight: 2 },
  moon: { height: 46, alignItems: 'center', justifyContent: 'center' },
  letter: { ...typography.small, lineHeight: 16, color: colors.textMuted },
  hours: { ...font('500'), fontSize: 11, lineHeight: 14, letterSpacing: -0.35, color: colors.textMuted },
  letterOn: { ...font('700'), color: colors.text },
  // Two to a row, whatever the count; on a computer too.
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  tile: { flexGrow: 1, flexBasis: '46%', minHeight: 104, borderRadius: corner(16), padding: 14, backgroundColor: colors.bgElevated },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  tileName: { ...typography.small, color: colors.textMuted, flexShrink: 1 },
  tileWords: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.25, color: colors.text, marginTop: 10 },
  tileNone: { ...font('400'), color: colors.textMuted },
  tileNumber: { ...typography.small, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  pressed: { opacity: PRESS_DIM },
});
