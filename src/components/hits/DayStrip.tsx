import React, { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { useFormInk } from './formTone';
import * as haptics from '@/lib/haptics';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { TextScale, colors, font, spacing } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';

/*
 * The days of the "Schedule a hit" sheet's When line, in a row (Dec 28, owner: "Schedule a hit time thing can look
 * better"; of three looks, "A. Days in a row"). Each says its weekday and its date, so the dates are read at a glance, and
 * one tap picks it; the time keeps its wheel (WhenWheel). A picked day glides to the middle, so the days after it come
 * into reach, also with a mouse, which has no sideways flick.
 */

export interface DayItem {
  key: string;
  /** "Today", "Tue". */
  top: string;
  /** "29". */
  date: string;
  /** What a screen reader says ("Tomorrow, Tuesday, December 29"). */
  a11y: string;
}

const DAY_W = 56;
const GAP = 6;

export function DayStrip({ days, day, onDay }: { days: DayItem[]; day: number; onDay: (i: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const tone = useFormInk();
  const scroller = useRef<ScrollView>(null);
  const width = useRef(0);
  const bring = (animated: boolean) => {
    if (!width.current) return;
    scroller.current?.scrollTo({ x: Math.max(0, spacing.sm + day * (DAY_W + GAP) - (width.current - DAY_W) / 2), animated });
  };
  useEffect(() => { bring(!still); }, [day, days.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel="Day"
      onLayout={(e) => { const first = !width.current; width.current = e.nativeEvent.layout.width; if (first) bring(false); }}
      style={styles.strip} contentContainerStyle={styles.row}>
      {days.map((d, i) => {
        const on = i === day;
        return (
          <Pressable key={d.key} accessibilityRole="radio" accessibilityLabel={d.a11y} accessibilityState={{ checked: on }} aria-checked={on}
            onPress={() => { if (!on) { haptics.untap(); onDay(i); } }}
            style={({ pressed }) => [styles.day, on && [styles.on, tone.green && { backgroundColor: tone.fill, borderColor: tone.fill }], pressed && !on && styles.dim]}>
            <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.top, on && styles.topOn, on && tone.green && { color: tone.ink }]}>{d.top}</Text>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.date, on && styles.dateOn, on && tone.green && { color: tone.ink }]}>{d.date}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styleDefinitions = StyleSheet.create({
  // To the open line's edges, so a day cut off at the side says there are more.
  strip: { marginHorizontal: -spacing.sm, flexGrow: 0 },
  row: { gap: GAP, paddingHorizontal: spacing.sm },
  day: { width: DAY_W, minHeight: 66, paddingVertical: 9, gap: 2, borderRadius: corner(14), borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  // Chosen: solid ink, as the sheet is black and white (Dec 28).
  on: { backgroundColor: colors.text, borderColor: colors.text },
  dim: { opacity: PRESS_DIM },
  top: { fontSize: 12, lineHeight: 16, ...font('500'), color: colors.textMuted },
  topOn: { color: colors.bg },
  dateOn: { color: colors.bg },
  date: { fontSize: 19, lineHeight: 24, ...font('500'), letterSpacing: -0.3, color: colors.text, fontVariant: ['tabular-nums'] },
});
