import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { InkButton, TextAction } from '@/components/plain/Plain';
import { Press } from '@/components/Press';
import { Bone, Breathing } from '@/components/Skeleton';
import { Toggle } from '@/components/ui';
import { Fold } from '@/components/ui/Fold';
import { useShowOpened } from '@/components/ui/useShowOpened';
import type { Coach, Lesson } from '@/data/types';
import { Note } from '@/features/coaching/coachesFirst/Parts';
import { useBarInset } from '@/features/navigation/barInset';
import { copyLink, shareOutside } from '@/lib/shareOutside';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { LessonRow } from './LessonRow';
import { WEEKDAYS, addDays, dayKey, dayLong, dayWords, hoursWords, isAhead, offerWords, weekdayOf } from './times';
import { useMyLessons } from './useLessons';

/** Teaching days ahead that can be turned off: three weeks, as far as players can book. */
const AHEAD = 21;

/** Lessons on the page before the rest fold behind "Show all": whole days, so a full week never buries Add a lesson and the hours. */
const NEAR = 6;

/** "Mon to Fri, 4:00 to 7:00pm", or each day's own when they differ. */
function weekWords(hours: { day: number; from: number; to: number }[]): string {
  const groups = new Map<string, number[]>();
  for (let d = 1; d <= 7; d++) {
    const words = hours.filter((h) => h.day === d).map(hoursWords).join(' and ');
    if (words) groups.set(words, [...(groups.get(words) ?? []), d]);
  }
  const span = (days: number[]) => (days.length > 2 && days[days.length - 1] - days[0] === days.length - 1 ? `${WEEKDAYS[days[0] - 1]} to ${WEEKDAYS[days[days.length - 1] - 1]}` : days.map((d) => WEEKDAYS[d - 1]).join(', '));
  return [...groups].map(([words, days]) => `${span(days)}, ${words}`).join('\n');
}

/**
 * The studio's Lessons (migration 290): who is coming, by day, first. Then how they are set up, days off and the link that
 * fills them. Before there are any hours, one plain invitation to set them.
 */
export function LessonsPanel({ coach, canList, onYourPage }: { coach: Coach; /** Their page is written, so it can be shown to players. */ canList: boolean; onYourPage: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { lessonSetup: setup, currentUser, actions } = useApp();
  const { lessons, failed, again } = useMyLessons(true);
  const [daysOpen, setDaysOpen] = useState(false);
  const daysBox = useShowOpened(daysOpen, 240, useBarInset());
  const [all, setAll] = useState(false);
  const [busyDay, setBusyDay] = useState<string | null>(null);
  const [listing, setListing] = useState(false);
  // On right here, not only on Your page: until then nobody can book.
  const list = async () => {
    setListing(true);
    try { await actions.saveCoachListing({ listed: true }); showToast({ title: 'Players can see your times', body: 'Share your link to fill them.', icon: 'checkmark-circle-outline' }); }
    catch (e) { showToast({ title: e instanceof Error ? e.message : 'That didn’t go through.', icon: 'alert-circle-outline' }); } finally { setListing(false); }
  };

  if (failed) return <Note title="Couldn’t load your lessons" line="Check your connection and try again." action={{ label: 'Try again', onPress: again }} />;
  if (lessons === 'off') return <Note title="Lessons are on their way" line="Setting your hours opens here soon." />;
  if (!lessons) return <Breathing><View accessibilityRole="progressbar" accessibilityLabel="Loading" style={styles.wait}>{[0, 1, 2].map((i) => <View key={i} style={styles.waitRow}><Bone w={44} h={44} r={22} /><View style={styles.waitWords}><Bone w="50%" h={13} /><Bone w="34%" h={11} /></View></View>)}</View></Breathing>;

  const mine = lessons.filter((l) => l.yours);
  const ahead = mine.filter((l) => isAhead(l));
  if (!setup) {
    return (
      <View style={styles.start}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} accessibilityRole="header" style={styles.startTitle}>Let players book you</Text>
        <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.startLine}>Pick the court you teach at and the hours you’re free. Players choose a time, you get a notification, and it lands here.</Text>
        <InkButton label="Set your hours" onPress={() => router.push('/lesson-hours')} style={styles.startButton} />
      </View>
    );
  }

  const link = `https://app.courtsidebase.com/coach/${coach.id}${currentUser?.handle ? `?ref=${encodeURIComponent(currentUser.handle)}` : ''}`;
  const share = async () => {
    try { const said = await shareOutside('Book a tennis lesson with me on CourtSide', link); if (said) showToast({ title: 'Link copied', icon: 'checkmark-circle-outline' }); } catch { /* the share sheet was closed */ }
  };
  const copy = async () => { showToast((await copyLink(link)) ? { title: 'Link copied', body: 'Paste it in a text or your Instagram bio.', icon: 'checkmark-circle-outline' } : { title: `Copy this link: ${link}`, icon: 'link-outline', long: true }); };

  const byDays: { day: string; lessons: Lesson[] }[] = [];
  for (const l of ahead) {
    const day = dayKey(l.startsAt, l.tz);
    const last = byDays[byDays.length - 1];
    if (last?.day === day) last.lessons.push(l); else byDays.push({ day, lessons: [l] });
  }
  // The nearest days first; three or fewer left over aren't worth a tap.
  let cut = byDays.length;
  for (let i = 0, n = 0; i < byDays.length; i++) {
    n += byDays[i].lessons.length;
    if (n >= NEAR) { if (ahead.length - n > 3) cut = i + 1; break; }
  }
  const dayOf = (d: (typeof byDays)[number]) => {
    const on = d.lessons.filter((l) => !l.cancelledBy).length;
    return (
      <View key={d.day} style={styles.day}>
        <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.dayName}>{dayWords(d.day, setup.tz)}<Text style={styles.count}>{`  ${on || 'No'} ${on === 1 ? 'lesson' : 'lessons'}`}</Text></Text>
        {d.lessons.map((l, i) => <LessonRow key={l.id} lesson={l} under last={i === d.lessons.length - 1} />)}
      </View>
    );
  };
  const today = dayKey(new Date(), setup.tz);
  const teaching = Array.from({ length: AHEAD + 1 }, (_, i) => addDays(today, i)).filter((d) => setup.hours.some((h) => h.day === weekdayOf(d)) || setup.daysOff.includes(d));
  const off = teaching.filter((d) => setup.daysOff.includes(d));
  const setOff = async (day: string, next: boolean) => {
    if (busyDay) return;
    setBusyDay(day);
    try {
      await actions.setLessonDayOff(day, next);
      const still = ahead.filter((l) => !l.cancelledBy && dayKey(l.startsAt, l.tz) === day).length;
      if (next && still) showToast({ title: `You still have ${still === 1 ? 'a lesson' : `${still} lessons`} that day`, body: 'Open it to cancel. Its player gets a notification.', icon: 'calendar-outline', long: true });
    } catch (e) { showToast({ title: e instanceof Error ? e.message : 'That didn’t go through.', icon: 'alert-circle-outline' }); } finally { setBusyDay(null); }
  };

  return (
    <View>
      <Fold open={!coach.listed || !setup.open}>
        {!coach.listed ? (
          <View style={styles.warn}>
            <View style={styles.words}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.warnTitle}>Players can’t see your times yet</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{canList ? 'Turn them on when you’re ready.' : 'Finish your page first, then turn them on.'}</Text>
            </View>
            {canList ? <InkButton small label="Turn on" accessibilityLabel="Let players see your times" loading={listing} onPress={() => { void list(); }} /> : <InkButton small label="Your page" onPress={onYourPage} />}
          </View>
        ) : (
          <View style={styles.warn}>
            <View style={styles.words}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.warnTitle}>You’re not taking lessons right now</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>Taking lessons is off in your hours.</Text>
            </View>
            <InkButton small tone="quiet" label="Your hours" onPress={() => router.push('/lesson-hours')} />
          </View>
        )}
      </Fold>
      {byDays.length ? byDays.slice(0, cut).map(dayOf) : <Note title="No lessons coming up" line="Share your link and they show here as players book." />}
      {cut < byDays.length ? (
        <>
          <Fold open={all}>{byDays.slice(cut).map(dayOf)}</Fold>
          <Fold open={!all}><TextAction small tone="muted" label={`Show all ${ahead.length} lessons`} onPress={() => setAll(true)} style={styles.more} /></Fold>
        </>
      ) : null}
      <View style={styles.buttons}>
        {coach.listed && setup.open ? <InkButton label="Share your link" onPress={() => { void share(); }} style={styles.grow} /> : null}
        <InkButton tone="quiet" label="Add a lesson" onPress={() => router.push('/add-lesson')} style={styles.grow} />
      </View>

      <View style={styles.setup}>
        {coach.listed && setup.open ? (
          <Press accessibilityRole="button" accessibilityLabel="Copy your link" onPress={() => { void copy(); }} style={styles.setupRow}>
            <View style={styles.words}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>Your link</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>For a text or your Instagram bio</Text>
            </View>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.change}>Copy</Text>
          </Press>
        ) : null}
        <Press accessibilityRole="link" accessibilityLabel={`Your hours. ${weekWords(setup.hours)}. Change`} onPress={() => router.push('/lesson-hours')} style={[styles.setupRow, coach.listed && setup.open && styles.line]}>
          <View style={styles.words}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>Your hours</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{[weekWords(setup.hours) || 'None set', setup.place.name, setup.offers.map(offerWords).join(' or ')].join('\n')}</Text>
          </View>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.change}>Change</Text>
        </Press>
        <View ref={daysBox} collapsable={false}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: daysOpen }} accessibilityLabel={`Days off: ${off.length ? off.map(dayLong).join(', ') : 'none'}`} onPress={() => setDaysOpen((o) => !o)} style={({ pressed }) => [styles.setupRow, styles.line, pressed && styles.dim]}>
            <View style={styles.words}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>Days off</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{off.length ? off.map((d) => dayWords(d, setup.tz)).join(', ') : 'None in the next three weeks'}</Text>
            </View>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.change}>{daysOpen ? 'Done' : 'Change'}</Text>
          </Pressable>
          <Fold open={daysOpen}>
            {teaching.map((d) => (
              <View key={d} style={styles.offRow}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.offDay, setup.daysOff.includes(d) && styles.offOn]}>{dayLong(d)}</Text>
                <Toggle tint={colors.text} haptic disabled={busyDay === d} value={!setup.daysOff.includes(d)} onChange={(on) => { void setOff(d, !on); }} accessibilityLabel={`Teaching ${dayLong(d)}`} />
              </View>
            ))}
          </Fold>
        </View>
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  wait: { gap: spacing.lg },
  waitRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  waitWords: { flex: 1, gap: 8 },
  start: { paddingTop: spacing.md, gap: spacing.sm, alignItems: 'flex-start', maxWidth: 440 },
  startTitle: { ...font('700'), fontSize: 26, lineHeight: 32, letterSpacing: -0.9, color: colors.text },
  startLine: { ...typography.body, lineHeight: 22, color: colors.textMuted },
  startButton: { alignSelf: 'stretch', marginTop: spacing.md },
  warn: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  warnTitle: { ...font('600'), fontSize: 16, lineHeight: 21, color: colors.text },
  day: { paddingTop: spacing.md },
  dayName: { ...font('700'), fontSize: 17, lineHeight: 22, letterSpacing: -0.4, color: colors.text },
  count: { ...font('400'), color: colors.textMuted },
  more: { alignSelf: 'flex-start', paddingHorizontal: 0, marginTop: spacing.sm },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingTop: spacing.lg },
  grow: { flexGrow: 1, flexBasis: 140, paddingHorizontal: spacing.sm },
  setup: { marginTop: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  setupRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.md },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  words: { flex: 1, minWidth: 0, gap: 2 },
  label: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text },
  small: { ...typography.small, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  change: { ...typography.body, fontSize: 15, lineHeight: 22, color: colors.textMuted },
  offRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 48 },
  offDay: { ...typography.body, fontSize: 16, color: colors.text, flexShrink: 1 },
  offOn: { color: colors.textMuted, textDecorationLine: 'line-through' },
  dim: { opacity: PRESS_DIM },
});
