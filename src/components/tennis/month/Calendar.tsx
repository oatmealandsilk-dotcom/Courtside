import React, { useMemo } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { DISC, DayCell, NoDay } from './DayCell';
import type { MonthTones } from './tones';
import type { Days } from './useDays';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** The days of the week over the calendar, Monday first as everywhere in the app. A screen reader hears the day on each cell instead. */
export function WeekLetters() {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden style={styles.letters}>
      {LETTERS.map((l, i) => <Text key={i} maxFontSizeMultiplier={TextScale.CARD} style={styles.letter}>{l}</Text>)}
    </View>
  );
}

/**
 * One week of days. `months`: the first day shown, and each first of a month, says its month. A day after today is
 * still to come, unless something is on it already (logged east of here, where it was tomorrow): then it is a day
 * like any other.
 */
export const WeekRow = React.memo(function WeekRow({ week, days, today, chosen, tones, onPick, onToday, first, months = false }: {
  /** Seven days, Monday first; null where another month's would be. */
  week: (string | null)[];
  days: Days;
  today: string;
  /** The chosen day when it is in this week. */
  chosen: string | null;
  tones: MonthTones;
  onPick: (day: string) => void;
  onToday: () => void;
  /** The first day the calendar shows. */
  first?: string;
  months?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  // A seventh of a narrow phone's page is less than a full circle: the dot moves out by what the circle gives up.
  const { width } = useWindowDimensions();
  const tuck = Math.max(0, DISC + 5 - (width - spacing.lg * 2) / 7) * 0.6;
  const views = useMemo(() => week.map((day) => (day ? days.view(day, { next: day > today && !days.things.has(day), month: months && (day === first || day.endsWith('-01')) }) : null)), [week, days, today, first, months]);
  return (
    <View style={styles.week}>
      {views.map((v, i) => (v ? <DayCell key={v.day} view={v} chosen={v.day === chosen} tones={tones} tuck={tuck} onPick={onPick} onToday={onToday} /> : <NoDay key={i} />))}
    </View>
  );
});

const styleDefinitions = StyleSheet.create({
  letters: { flexDirection: 'row', marginTop: 12 },
  letter: { flex: 1, textAlign: 'center', fontSize: 12, lineHeight: 16, color: colors.textMuted },
  week: { flexDirection: 'row' },
});
