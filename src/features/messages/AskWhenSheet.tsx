import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { RisingSheet, SheetGrabber } from '@/components/RisingSheet';
import { useToday } from '@/components/tennis/month/useDays';
import { Button } from '@/components/ui';
import { ASK_MAX, ASK_MIN, askTime } from '@/features/messages/askWhen';
import * as haptics from '@/lib/haptics';
import { useModalSheetBottom } from '@/lib/modalSheet';
import { colors, font, radius, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

const HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
const DAYS = 14;
const hourWords = (h: number) => `${h % 12 || 12}:00${h < 12 ? 'am' : 'pm'}`;

/** Ask when: a day, then the times that would suit you on it, up to four in all, sent as one card to vote on. */
export function AskWhenSheet({ visible, onClose, onSend }: { visible: boolean; onClose: () => void; onSend: (times: Date[]) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const bottom = useModalSheetBottom(visible, spacing.xl);
  // The date picked (its midnight), so past midnight it is still the same one. Tomorrow to start with.
  const [date, setDate] = useState<number | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  // Opened again, it starts empty.
  useEffect(() => { if (visible) { setPicked([]); setDate(days[1].getTime()); } }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  // Counted again from the new today when the date changes with the sheet open.
  const today = useToday();
  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; }), [visible, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const day = date === null ? 1 : Math.max(0, days.findIndex((d) => d.getTime() === date));
  const at = (h: number) => { const d = new Date(days[day]); d.setHours(h); return d.getTime(); };
  const toggle = (t: number) => {
    if (!picked.includes(t) && picked.length >= ASK_MAX) return;
    haptics.untap();
    setPicked((now) => (now.includes(t) ? now.filter((x) => x !== t) : [...now, t].sort((a, b) => a - b)));
  };
  return (
    <RisingSheet visible={visible} onClose={onClose} stays={!!picked.length} sheetStyle={[styles.sheet, { paddingBottom: bottom }]}>
      <SheetGrabber style={styles.grabber} />
      <Text accessibilityRole="header" style={styles.title}>When works?</Text>
      <Text style={styles.line}>Pick {ASK_MIN} to {ASK_MAX} times. Everyone here votes on one.</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.strip}>
        {days.map((d, i) => {
          const on = i === day;
          return (
            <Pressable key={d.getTime()} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })} onPress={() => { haptics.untap(); setDate(d.getTime()); }} style={({ pressed }) => [styles.day, on && styles.dayOn, pressed && styles.pressed]}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.dayWord, on && styles.dayInkSoft]}>{i === 0 ? 'Today' : d.toLocaleDateString([], { weekday: 'short' })}</Text>
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.dayNum, on && styles.dayInk]}>{d.getDate()}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.hours}>
        {HOURS.map((h) => {
          const t = at(h);
          const on = picked.includes(t);
          const off = t < Date.now() || (!on && picked.length >= ASK_MAX);
          return (
            <Pressable key={h} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: off }} accessibilityLabel={askTime(new Date(t))} disabled={off} onPress={() => toggle(t)} style={({ pressed }) => [styles.hour, on && styles.hourOn, off && styles.off, pressed && styles.pressed]}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.hourText, on && styles.hourTextOn]}>{hourWords(h)}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.chosen}>
        {picked.map((t) => (
          <Pressable key={t} accessibilityRole="button" accessibilityLabel={`Take off ${askTime(new Date(t))}`} hitSlop={6} onPress={() => toggle(t)} style={({ pressed }) => [styles.pick, pressed && styles.pressed]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.pickText}>{askTime(new Date(t))}</Text>
            <Ionicons name="close" size={14} color={colors.textMuted} />
          </Pressable>
        ))}
      </View>
      <Button label="Ask" full disabled={picked.length < ASK_MIN} onPress={() => { onClose(); onSend(picked.map((t) => new Date(t))); }} />
    </RisingSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: spacing.md },
  title: { ...typography.heading, color: colors.text },
  line: { ...typography.small, fontSize: 14, color: colors.textMuted, marginTop: 2, marginBottom: spacing.md },
  bleed: { marginHorizontal: -spacing.lg, flexGrow: 0 },
  strip: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  day: { width: 54, height: 60, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 1, backgroundColor: colors.surfaceAlt },
  dayOn: { backgroundColor: colors.text },
  dayWord: { ...typography.small, fontSize: 12, lineHeight: 15, color: colors.textMuted },
  dayNum: { ...typography.bodyStrong, fontSize: 18, lineHeight: 22, color: colors.text },
  dayInk: { color: colors.bg },
  dayInkSoft: { color: colors.bg },
  hours: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  hour: { minWidth: 58, flexGrow: 1, height: 44, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  hourOn: { borderColor: colors.brand, backgroundColor: colors.brandDim },
  hourText: { ...typography.body, fontSize: 15, color: colors.text },
  hourTextOn: { ...font('700'), color: colors.brand },
  off: { opacity: 0.35 },
  pressed: { opacity: PRESS_DIM },
  // Two lines' room from the start, so Ask stays put while times are picked.
  chosen: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start', gap: spacing.sm, minHeight: 72, paddingVertical: spacing.md },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 28 },
  pickText: { ...typography.smallStrong, color: colors.text },
});
