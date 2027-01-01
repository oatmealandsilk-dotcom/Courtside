import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Easing, useSharedValue, withTiming } from 'react-native-reanimated';

import * as haptics from '@/lib/haptics';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { PromiseMark } from './PromiseMark';
import { DAYS_MAX, daysWords } from './practiceGroup';

/** A day of the ring as it draws itself, the first time. */
const DAY_MS = 170;

/**
 * Your promise, kept: the same mark it was made with, at the size of what was promised (PromiseMark). The first time it
 * is seen that week it closes day by day; after that it is simply there.
 */
export function KeptPromise({ days, me, week }: { days: number; me: string; week: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const fill = useSharedValue(0);
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    let on = true;
    let end: ReturnType<typeof setTimeout> | undefined;
    const key = `courtside-promise-kept-${me}`;
    const what = `${week}:${days}`;
    void AsyncStorage.getItem(key).catch(() => what).then((seen) => {
      if (!on) return;
      if (seen === what) { fill.value = 1; return; }
      void AsyncStorage.setItem(key, what).catch(() => undefined);
      const ms = 300 + days * DAY_MS;
      fill.value = withTiming(1, { duration: ms, easing: Easing.inOut(Easing.quad) });
      end = setTimeout(() => { setBurst((n) => n + 1); haptics.promised(days); }, ms);
    });
    return () => { on = false; clearTimeout(end); };
  }, [days, me, week, fill]);

  const every = days === DAYS_MAX;
  return (
    <View style={styles.row} accessible accessibilityLabel={`${daysWords(days)} promised and played this week`}>
      <PromiseMark days={days} fill={fill} burst={burst} box={128}>
        <Text maxFontSizeMultiplier={1} style={[styles.number, { fontSize: 24 + days * 2, lineHeight: 30 + days * 2 }]}>{days}</Text>
      </PromiseMark>
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.title, { fontSize: 18 + days, lineHeight: 23 + days }]}>{every ? 'Every day, kept' : `${daysWords(days)}, kept`}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{every ? 'You promised all 7 days and played them.' : `You promised ${daysWords(days)} this week and played ${days === 1 ? 'it' : 'them'}.`}</Text>
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  words: { flex: 1, minWidth: 0, gap: 4 },
  title: { ...typography.display, color: colors.text },
  quiet: { ...typography.small, lineHeight: 19, color: colors.textMuted },
  number: { ...typography.display, color: colors.brandInk, fontVariant: ['tabular-nums'] },
});
