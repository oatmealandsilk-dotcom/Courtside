import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { DragSheet } from '@/components/DragSheet';
import { PickFill, PickMark } from '@/components/PickEase';
import { HitStage, StageButton, youSeat } from '@/components/hits/HitStage';
import { InkButton, TextAction } from '@/components/plain/Plain';
import { openToHitNote } from '@/components/UpToday';
import { formBody } from '@/components/sheet/SheetForm';
import { EmptyState, SegmentedControl } from '@/components/ui';
import { DAYS, PARTS, USUAL, dayOfWeek, isUsual, slotOf, timesAhead } from '@/features/hits/freeTimes';
import { useHitFilter } from '@/features/hits/hitFilter';
import { notKnownAdult } from '@/features/players/age';
import { useMayRing } from '@/features/players/useLocationToggle';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { colors, font, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

type Week = 'this' | 'every';

/**
 * "When do you like to play?": you on an empty court, and six big taps (Dec 31, owner: "Make things intuitive and make ppl want
 * to, don't make stuff look like a spreadsheet"). The days and hours one by one are behind "Pick exact times". It began as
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
  // Nothing is picked before what is saved has come: saving would write over it.
  const [asking, setAsking] = useState(true);
  const ask = useCallback(() => { setAsking(true); void loadFreeTimes().finally(() => setAsking(false)); }, [loadFreeTimes]);
  useEffect(() => { if (currentUserId) ask(); }, [currentUserId, ask]);
  const mayRing = useMayRing();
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
    const keep = slots.filter((s) => !over(Math.floor(s / 3), s % 3));
    setSaving(true);
    setError('');
    if (keep.length && !(await mayRing())) { setSaving(false); return; }
    const ok = await actions.saveFreeTimes(keep, week === 'every', filter.miles);
    setSaving(false);
    if (!ok) { haptics.reject(); setError('That didn’t save. Check your connection and try again.'); return; }
    haptics.commit();
    showToast(keep.length ? { title: 'Your free times are saved', body: 'You’ll show as up to hit when they come.', icon: 'checkmark-circle-outline' } : { title: 'Your free times are cleared', icon: 'checkmark-circle-outline' });
    close();
  };

  const teen = !!currentUser && notKnownAdult(currentUser);
  // Exact times from the start for whoever has ones the big taps can't say.
  const [exactPicked, setExact] = useState<boolean | null>(null);
  const exact = exactPicked ?? (was.length > 0 && (!!freeTimes && !freeTimes.everyWeek || !isUsual(was)));
  const missing = freeTimesReady === false;
  const { width, height } = useWindowDimensions();
  // On a computer the sheet is a box in the middle (DragSheet.web), and a mouse needs less than a finger: shorter rows.
  const box = isDesktopBrowser() && width >= 700;
  const sheetW = box ? Math.min(520, width - 48) : width;
  const short = height < 760 || box;
  const courtH = exact ? 118 : Math.round(Math.min(330, Math.max(150, height * (short ? 0.24 : 0.36))));
  const stage = (
    <View style={{ height: courtH, overflow: 'hidden' }}>
      <HitStage surface="grass" width={sheetW} height={courtH} top={exact ? 14 : 34} foot={exact ? 260 : courtH + (short ? 130 : 70)} far={exact ? [] : [youSeat(currentUser)]} near={[]} still />
      <View style={styles.lip} />
      <StageButton icon="close" label="Close" onPress={close} style={styles.close} />
    </View>
  );

  return (
    <DragSheet fitContent coverHeader closeSignal={closeSignal} onDismissed={() => goBack('/find-hit')} peekFraction={0.95} waitForFit contentHeight={contentH || undefined} header={stage}>
      <ScrollView contentContainerStyle={[formBody, styles.body]} onContentSizeChange={(_, h) => { const r = Math.ceil(h); if (r !== contentH) setContentH(r); }}>
        {missing ? <EmptyState icon="time-outline" title="Not ready yet" body="Setting your free times is coming soon." /> : freeTimesReady === null ? (asking ? <View style={styles.waiting}><CourtSpinner size={28} /></View>
          : <EmptyState icon="cloud-offline-outline" title="Couldn’t load this" body="Check your connection and try again." action={{ label: 'Try again', onPress: ask }} />) : (
          <>
            <View>
              <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>When do you like to play?</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{teen ? 'Your Up to hit turns on by itself then.' : 'We’ll tell you when a hit fits.'}</Text>
            </View>
            {exact ? (
              <>
                <SegmentedControl<Week> slide calm accessibilityLabel="Which weeks" segments={[{ value: 'every', label: 'Every week' }, { value: 'this', label: 'Just this week' }]} value={week} onChange={(w) => { haptics.tap(); setWeekPicked(w); }} />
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
              </>
            ) : (
              <View style={styles.usual}>
                {USUAL.map(({ label, slots: list }) => {
                  const on = allOf([...list]);
                  const [days, part] = label.split(' ');
                  return (
                    <Pressable key={label} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => { setWeekPicked('every'); toggleAll([...list]); }} style={({ pressed }) => [styles.tile, short && styles.tileShort, pressed && { opacity: PRESS_DIM }]}>
                      <PickFill on={on} style={styles.cellOn} />
                      <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.tileDays, on && styles.onText]}>{days}</Text>
                      <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} adjustsFontSizeToFit style={[styles.tilePart, sheetW < 360 && styles.tilePartSmall, on && styles.onText]}>{part}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
            {error ? <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={styles.error}>{error}</Text> : null}
            <View>
              <InkButton tone="brand" label={!count && was.length ? 'Clear my times' : was.length ? 'Save my times' : 'Find me a hit'} disabled={!currentUserId || !changed} loading={saving} onPress={() => { void save(); }} />
              <TextAction small tone="brand" label={exact ? 'Back to the simple picks' : 'Pick exact times'} onPress={() => { haptics.untap(); setExact(!exact); }} style={styles.other} />
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>You’ll show as up to hit at those times. {currentUser ? `${openToHitNote(currentUser)} ` : ''}Nobody sees your whole week.</Text>
            </View>
          </>
        )}
      </ScrollView>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  waiting: { height: 220, alignItems: 'center', justifyContent: 'center' },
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
  body: { paddingTop: 2, gap: spacing.lg },
  lip: { position: 'absolute', left: 0, right: 0, bottom: -1, height: 25, borderTopLeftRadius: corner(24), borderTopRightRadius: corner(24), backgroundColor: colors.bg },
  close: { position: 'absolute', left: 14, top: 16 },
  title: { ...font('600'), fontSize: 26, lineHeight: 31, letterSpacing: -0.8, color: colors.text },
  line: { ...typography.body, fontSize: 15, lineHeight: 21, color: colors.textMuted, marginTop: 4 },
  usual: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // Three to a row: the week's on the first, the weekend's on the second.
  tile: { flexBasis: '30%', flexGrow: 1, height: 74, borderRadius: corner(18), backgroundColor: colors.brandDim, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 1, paddingHorizontal: 6 },
  tileShort: { height: 60 },
  tileDays: { ...typography.small, fontSize: 13, color: colors.textMuted },
  tilePart: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.3, color: colors.text },
  tilePartSmall: { fontSize: 14 },
  onText: { color: colors.brandInk },
  other: { alignSelf: 'center', marginTop: 6 },
  note: { ...typography.small, color: colors.textMuted, textAlign: 'center', marginTop: 2 },
  error: { ...typography.small, color: colors.danger },
});
