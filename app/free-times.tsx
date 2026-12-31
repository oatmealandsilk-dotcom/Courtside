import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { DragSheet } from '@/components/DragSheet';
import { PickFill, PickMark } from '@/components/PickEase';
import { SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import { EmptyState, SegmentedControl } from '@/components/ui';
import { DAYS, PARTS, WEEKDAY_EVENINGS, WEEKENDS, dayOfWeek, slotOf, timesAhead } from '@/features/hits/freeTimes';
import { useHitFilter } from '@/features/hits/hitFilter';
import { notKnownAdult } from '@/features/players/age';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

type Week = 'this' | 'every';

/**
 * "When are you free?" (Dec 30, owner, passing on a player: "certain times per week all that just to make it a bit easier for
 * people to use cause ppl r so busy now"): tap the mornings, afternoons and evenings that work, for the next 7 days or for
 * every week. Your Up to hit ring then turns on by itself at those times, and you hear when a hit fits (migration 307).
 * Nobody else can see the week.
 */
export default function FreeTimesSheet() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, currentUserId, freeTimes, freeTimesReady, actions } = useApp();
  const { filter } = useHitFilter(currentUserId);
  const { loadFreeTimes } = actions;
  useEffect(() => { if (currentUserId) void loadFreeTimes(); }, [currentUserId, loadFreeTimes]);
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);
  const [contentH, setContentH] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // What is saved, until something is tapped here.
  const [picked, setPicked] = useState<number[] | null>(null);
  const [weekPicked, setWeekPicked] = useState<Week | null>(null);
  const was = useMemo(() => (freeTimes ? timesAhead(freeTimes) : []), [freeTimes]);
  const slots = picked ?? was;
  const week: Week = weekPicked ?? (freeTimes && !freeTimes.everyWeek ? 'this' : 'every');
  const changed = slots.length !== was.length || slots.some((s) => !was.includes(s)) || (slots.length > 0 && was.length > 0 && !!freeTimes && (week === 'every') !== freeTimes.everyWeek);

  // For the next 7 days, the parts of today that are over can't be picked.
  const now = new Date();
  const today = dayOfWeek(now);
  const over = (day: number, part: number) => week === 'this' && day === today && now.getHours() >= PARTS[part].to;
  const count = slots.filter((s) => !over(Math.floor(s / 3), s % 3)).length;
  const last = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 6);

  const toggle = (slot: number) => {
    const on = slots.includes(slot);
    if (on) haptics.untap(); else haptics.tap();
    setPicked(on ? slots.filter((s) => s !== slot) : [...slots, slot]);
    setError('');
  };
  const allOf = (list: number[]) => list.every((s) => slots.includes(s));
  const toggleAll = (list: number[]) => {
    haptics.tap();
    setPicked(allOf(list) ? slots.filter((s) => !list.includes(s)) : [...new Set([...slots, ...list])]);
    setError('');
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    const keep = slots.filter((s) => !over(Math.floor(s / 3), s % 3));
    const ok = await actions.saveFreeTimes(keep, week === 'every', filter.miles);
    setSaving(false);
    if (!ok) { haptics.reject(); setError('That didn’t save. Check your connection and try again.'); return; }
    haptics.commit();
    showToast(keep.length ? { title: 'Your free times are saved', body: 'You’ll show as up to hit when they come.', icon: 'checkmark-circle-outline' } : { title: 'Your free times are cleared', icon: 'checkmark-circle-outline' });
    close();
  };

  const teen = !!currentUser && notKnownAdult(currentUser);
  // On a computer the box has a set height and a mouse needs less than a finger: shorter rows, so Save is in view.
  const { width, height } = useWindowDimensions();
  const short = width >= 900 && height < 900;
  const missing = freeTimesReady === false;

  return (
    <DragSheet fitContent closeSignal={closeSignal} onDismissed={() => goBack('/find-hit')} peekFraction={0.9} waitForFit contentHeight={contentH || undefined}
      header={<SheetTitle title="When are you free?" line={week === 'every' ? 'Tap the times that usually work.' : `Tap the times that work, through ${DAYS[dayOfWeek(last)]}.`} lines={2} onClose={close} />}>
      <ScrollView contentContainerStyle={formBody} onContentSizeChange={(_, h) => { const r = Math.ceil(h); if (r !== contentH) setContentH(r); }}>
        {missing ? <EmptyState icon="time-outline" title="Not ready yet" body="Setting your free times is coming soon." /> : (
          <>
            <SegmentedControl<Week> slide calm accessibilityLabel="Which weeks" segments={[{ value: 'this', label: 'Just this week' }, { value: 'every', label: 'Every week' }]} value={week} onChange={(w) => { haptics.tap(); setWeekPicked(w); }} />
            <View style={styles.grid}>
              <View style={styles.row}>
                <View style={styles.day} />
                {PARTS.map((p) => <Text key={p.label} accessible={false} maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={styles.part}>{p.label}</Text>)}
              </View>
              {DAYS.map((name, day) => (
                <View key={name} style={styles.row}>
                  <Text accessible={false} maxFontSizeMultiplier={TextScale.CHROME} style={[styles.day, styles.dayText]}>{name.slice(0, 3)}</Text>
                  {PARTS.map((p, part) => {
                    const slot = slotOf(day, part);
                    const gone = over(day, part);
                    const on = !gone && slots.includes(slot);
                    return (
                      <Pressable key={p.label} accessibilityRole="checkbox" accessibilityLabel={`${name} ${p.label.toLowerCase()}, ${p.hours}`} accessibilityState={{ checked: on, disabled: gone }} aria-checked={on} disabled={gone} onPress={() => toggle(slot)} style={({ pressed }) => [styles.cell, short && styles.cellShort, gone && styles.gone, pressed && { opacity: PRESS_DIM }]}>
                        <PickFill on={on} style={styles.cellOn} />
                        <PickMark on={on}><Ionicons name="checkmark" size={18} color={colors.brandInk} /></PickMark>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
            <View style={styles.quick}>
              {([['Weekday evenings', WEEKDAY_EVENINGS], ['Weekends', WEEKENDS]] as const).map(([label, list]) => (
                <Pressable key={label} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: allOf(list) }} aria-checked={allOf(list)} hitSlop={5} onPress={() => toggleAll(list)} style={({ pressed }) => [styles.quickChip, pressed && { opacity: PRESS_DIM }]}>
                  <Ionicons name={allOf(list) ? 'checkmark' : 'add'} size={16} color={colors.text} />
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quickText}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>
              {teen ? 'You’ll show as up to hit at those times, to friends who follow you back. Nobody sees your whole week.' : 'You’ll show as up to hit at those times, and hear when a hit fits. Nobody sees your whole week.'}
            </Text>
            {error ? <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={styles.error}>{error}</Text> : null}
            <Submit label={count ? `Save ${count} time${count === 1 ? '' : 's'}` : was.length ? 'Clear my times' : 'Save'} onPress={() => { void save(); }} disabled={!currentUserId || !changed} waiting={slots.length ? 'Saved' : 'Pick a time'} busy={saving} busyLabel="Saving…" />
          </>
        )}
      </ScrollView>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  grid: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  day: { width: 40 },
  dayText: { ...typography.smallStrong, color: colors.text },
  part: { ...typography.small, flex: 1, textAlign: 'center', color: colors.textMuted },
  // The groups' week (DayColumns): pale green to pick from, the brand's green once picked.
  cell: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: corner(12), backgroundColor: colors.brandDim, overflow: 'hidden' },
  cellShort: { height: 34 },
  cellOn: { backgroundColor: colors.brand },
  gone: { backgroundColor: colors.surfaceAlt, opacity: 0.5 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quickChip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 34, paddingHorizontal: spacing.md, borderRadius: corner(10), backgroundColor: colors.surfaceAlt },
  quickText: { ...typography.smallStrong, ...font('600'), color: colors.text },
  note: { ...typography.small, color: colors.textMuted },
  error: { ...typography.small, color: colors.danger },
});
