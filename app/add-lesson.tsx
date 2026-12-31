import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { DayStrip } from '@/components/hits/DayStrip';
import { PickRow, Row } from '@/components/hits/FormRows';
import { Line, type LineState } from '@/components/hits/HitForm1';
import { SheetFrame } from '@/components/hits/SheetFrame';
import { WHEEL_ROW, WHEEL_ROWS, Wheel } from '@/components/hits/WhenWheel';
import { Fine, Submit } from '@/components/sheet/SheetForm';
import { Field } from '@/components/ui';
import type { LessonSetup } from '@/data/types';
import { paleGreen } from '@/features/lessons/look';
import { addDays, clockAt, dayDate, dayKey, dayLong, dayTop, dayWords, lengthWords, momentAt, weekdayOf } from '@/features/lessons/times';
import { useMyLessons } from '@/features/lessons/useLessons';
import { goBack } from '@/lib/goBack';
import { cutWords } from '@/lib/cutWords';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, spacing } from '@/theme';
import { corner } from '@/theme/look';
import { useThemedStyles } from '@/theme/ThemeProvider';

const DAYS = 60;
const STEP = 15;
const TIMES = Array.from({ length: (22 * 60 - 5 * 60) / STEP + 1 }, (_, i) => 5 * 60 + i * STEP);
const LENGTHS = [30, 45, 60, 75, 90, 120, 180];

/** A lesson the coach booked outside the app (a text, in person): put in here, so no player takes that time (migration 290). */
export default function AddLesson() {
  const { start, minutes, day } = useLocalSearchParams<{ start?: string; minutes?: string; day?: string }>();
  const { lessonSetup, currentUserId } = useApp();
  const loading = useStillLoading();
  const { lessons, failed } = useMyLessons();
  const opened = useRef<LessonSetup | null>(null);
  if (lessonSetup && !opened.current) opened.current = lessonSetup;
  const gone = !opened.current && !loading && (!currentUserId || failed || lessons !== undefined);
  useEffect(() => { if (gone) goBack('/coach-studio'); }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps
  return opened.current ? <Sheet setup={opened.current} start={start} onDay={day} length={Number(minutes) || undefined} /> : null;
}

function Sheet({ setup, start, onDay, length }: { setup: LessonSetup; start?: string; /** Opened from a day in the studio: that day ("2027-01-07"). */ onDay?: string; length?: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions, lessons } = useApp();
  const { tz } = setup;
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);
  const given = start && Number.isFinite(Date.parse(start)) ? new Date(start) : null;
  const today = dayKey(new Date(), tz);
  const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i));
  const minsOf = (at: Date) => { const p = at.toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).split(':').map(Number); return p[0] * 60 + p[1]; };
  const [day, setDay] = useState(given ? Math.max(0, days.indexOf(dayKey(given, tz))) : onDay && days.includes(onDay) ? days.indexOf(onDay) : 1);
  const [mins, setMins] = useState(() => {
    if (given) return minsOf(given);
    // The first of that day's hours with no lesson in it already.
    const taken = (Array.isArray(lessons) ? lessons : []).filter((l) => l.yours && !l.cancelledBy).map((l) => [Date.parse(l.startsAt), Date.parse(l.endsAt)]);
    const free = (m: number) => { const from = Date.parse(momentAt(days[day], m, tz)); return from > Date.now() && !taken.some(([a, b]) => from < b && from + 60 * 60_000 > a); };
    const that = setup.hours.filter((h) => h.day === weekdayOf(days[day]));
    for (const h of that) for (let m = h.from; m < h.to; m += 60) if (free(m)) return m;
    return (that[0] ?? setup.hours[0])?.from ?? 16 * 60;
  });
  const times = TIMES.includes(mins) ? TIMES : [...TIMES, mins].sort((a, b) => a - b);
  const [minutes, setMinutes] = useState(length ?? (setup.offers.find((o) => o.minutes === 60) ?? setup.offers[0])?.minutes ?? 60);
  const lengths = LENGTHS.includes(minutes) ? LENGTHS : [...LENGTHS, minutes].sort((a, b) => a - b);
  const [who, setWho] = useState('');
  const [openLine, setOpenLine] = useState<'when' | 'length' | null>(given ? null : 'when');
  const state = (l: 'when' | 'length'): LineState => (openLine === l ? 'open' : openLine ? 'small' : 'rest');
  const toggle = (l: 'when' | 'length') => { haptics.untap(); Keyboard.dismiss(); setOpenLine((o) => (o === l ? null : l)); };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saved = useRef(false);
  const at = momentAt(days[day], mins, tz);
  const past = Date.parse(at) <= Date.now();
  const save = async () => {
    if (busy || past) return;
    Keyboard.dismiss();
    setBusy(true);
    setError('');
    try { await actions.holdLessonTime(at, minutes, who.trim()); haptics.commit(); saved.current = true; close(); } catch (e) {
      const words = e instanceof Error ? e.message : 'That didn’t go through.';
      setError(/just taken/.test(words) ? 'You have a lesson then already.' : words);
    } finally { setBusy(false); }
  };
  const done = () => { goBack('/coach-studio'); if (saved.current) showToast({ title: 'Lesson added', body: 'Nobody else can book that time.', icon: 'checkmark-circle-outline' }); };
  return (
    <SheetFrame title="Add a lesson" closeSignal={closeSignal} onClose={close} onDismissed={done} error={error}
      foot={<><Submit label="Add lesson" onPress={() => { void save(); }} disabled={past} waiting="That time has passed" onWaiting={() => { if (openLine !== 'when') toggle('when'); }} busy={busy} /><Fine>For a lesson you set up outside CourtSide. Only you can see it.</Fine></>}>
      <Line name="When" big state={state('when')} onToggle={() => toggle('when')} title={`${dayWords(days[day], tz)}, ${clockAt(mins)}`}>
        <DayStrip day={day} onDay={setDay} days={days.map((d) => ({ key: d, top: dayTop(d, tz), date: String(dayDate(d).getUTCDate()), a11y: dayLong(d) }))} />
        <View style={styles.wheels}>
          <View pointerEvents="none" style={[styles.band, { backgroundColor: paleGreen() }]} />
          <Wheel items={times.map((m) => ({ key: String(m), label: clockAt(m) }))} index={Math.max(0, times.indexOf(mins))} onIndex={(i) => setMins(times[i])} label="Start time" />
        </View>
      </Line>
      <View style={styles.rows}>
        <PickRow label="Length" value={String(minutes)} onChange={(v) => setMinutes(Number(v))} state={state('length')} onToggle={() => toggle('length')} options={lengths.map((m) => ({ value: String(m), words: lengthWords(m) }))} />
        <Row label="Who" control={<View style={styles.who}><Field well value={who} onChangeText={(v) => setWho(cutWords(v, 60))} maxLength={60} accessibilityLabel="Who the lesson is with" placeholder="Name, if you like" /></View>} />
      </View>
    </SheetFrame>
  );
}

const styleDefinitions = StyleSheet.create({
  wheels: { flexDirection: 'row', height: WHEEL_ROW * WHEEL_ROWS },
  band: { position: 'absolute', left: 0, right: 0, top: WHEEL_ROW * Math.floor(WHEEL_ROWS / 2), height: WHEEL_ROW, borderRadius: corner(12), backgroundColor: colors.surfaceAlt },
  rows: { marginTop: spacing.md },
  who: { flex: 1, maxWidth: 240 },
});
