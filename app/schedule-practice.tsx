import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View, type TextInput } from 'react-native';
import Animated from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSearch, type CourtsState } from '@/components/CourtSearch';
import { DragSheet } from '@/components/DragSheet';
import { CourtTop, useCourtTop } from '@/components/hits/CourtTop';
import { Line, PickRow, Row, WhereList, type LineState, type WhereChoice } from '@/components/hits/HitForm1';
import { HitUp } from '@/components/hits/HitUp';
import { WHEEL_ROW, WHEEL_ROWS, Wheel } from '@/components/hits/WhenWheel';
import { Fine, Submit, formBody } from '@/components/sheet/SheetForm';
import { Field } from '@/components/ui';
import type { FeedGroup, HitRequest, TeamPractice } from '@/data/types';
import { labelOf } from '@/features/places/courtName';
import { courtRows, fetchCourts, isClosedCourt, type Court } from '@/features/players/courts';
import { formatMiles, milesBetween } from '@/features/players/geo';
import { clockWords } from '@/features/players/openToHit';
import { homeFor } from '@/features/players/positions';
import { useMyCity } from '@/features/players/useMyCity';
import { NOT_THAT_MORNING, WEEKDAYS, WEEKDAYS_LONG, daysWords } from '@/features/teamPractice/words';
import { cutWords } from '@/lib/cutWords';
import { backToPage, goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { KeyboardScrollContext, useFormKeyboard } from '@/lib/keyboardScroll';
import { show as showToast } from '@/lib/toast';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { TextScale, colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';

// The times Schedule a hit offers (app/hit-request/new.tsx).
const TIMES = Array.from({ length: (22 * 60 - 6 * 60) / 15 + 1 }, (_, i) => 6 * 60 + i * 15);
const LENGTHS = [45, 60, 75, 90, 120, 150, 180];
const WEEKS = [4, 8, 12, 26, 52];
const LEAD_MS = 10 * 60_000;

const atMinutes = (mins: number) => { const d = new Date(); d.setHours(Math.floor(mins / 60), mins % 60, 0, 0); return d; };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const isoDay = (d: Date) => `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`;
const fromIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const weekdayOf = (d: Date) => ((d.getDay() + 6) % 7) + 1;
const short = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const long = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
const lengthWords = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`);
const keyOf = (p: HitRequest['place']) => p.id ?? `${p.name}|${p.lat ?? ''}|${p.lng ?? ''}`;

type LineName = 'when' | 'where' | 'ends' | 'starts' | 'until' | 'ask' | 'note';

/**
 * Schedule practice (migration 289): Schedule a hit's own lines (HitForm1) for a coach's team: which days of the week,
 * the time, the court, until when. The whole group is asked before each one. With `id`, it changes one already there.
 */
export default function SchedulePractice() {
  const { group: groupId, id } = useLocalSearchParams<{ group?: string; id?: string }>();
  const { feedGroups, feedGroupsOn, teamPractices, currentUserId, actions } = useApp();
  const loading = useStillLoading();
  const [asked, setAsked] = useState(false);
  // Opened from a link: your groups and practices are read first.
  useEffect(() => {
    if (!currentUserId) return;
    void Promise.all([actions.loadFeedGroups(), actions.loadTeamPractices()]).finally(() => setAsked(true));
  }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  const group = feedGroups.find((g) => g.id === groupId);
  // As it was when the sheet opened: a refresh never moves what you are changing.
  const opened = useRef<TeamPractice | undefined>(undefined);
  if (id && !opened.current && Array.isArray(teamPractices)) opened.current = teamPractices.find((p) => p.practiceId === id && p.yours);
  const mine = !!group?.members.some((m) => m.id === currentUserId && m.admin);
  const ready = !!group && mine && (!id || !!opened.current);
  const gone = !ready && !loading && (!currentUserId || (asked && feedGroupsOn !== null));
  useEffect(() => { if (gone) goBack(groupId ? `/g/${groupId}` : '/groups'); }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps
  return ready ? <PracticeSheet group={group} was={opened.current} /> : null;
}

function PracticeSheet({ group, was }: { group: FeedGroup; was?: TeamPractice }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, currentUser, detectedCoords, teamPractices, actions } = useApp();
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);

  // ---- When ----
  const now = new Date();
  const [days, setDays] = useState<number[]>(was?.days ?? [weekdayOf(addDays(now, 1))]);
  const [mins, setMins] = useState(was?.startMin ?? 16 * 60);
  const [minutes, setMinutes] = useState(was?.minutes ?? 90);
  const times = TIMES.includes(mins) || !was ? TIMES : [...TIMES, was.startMin].sort((a, b) => a - b);
  const toggleDay = (d: number) => { haptics.untap(); setDays((l) => (l.includes(d) ? (l.length > 1 ? l.filter((x) => x !== d) : l) : [...l, d].sort((a, b) => a - b))); };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  // The first of them from a day on; today only while its time is still ahead.
  const firstFrom = (from: Date) => {
    let d = from;
    for (let i = 0; i < 8; i++, d = addDays(d, 1)) if (days.includes(weekdayOf(d)) && (d > today || atMinutes(mins).getTime() > now.getTime() + LEAD_MS)) return d;
    return from;
  };
  // Which week it starts in: the next one, or up to eight weeks on (a season that is not here yet).
  const running = !!was && fromIso(was.from) <= today;
  const wasFirst = was && !running ? fromIso(was.from) : null;
  const [startWeek, setStartWeek] = useState<string>(wasFirst ? 'was' : '0');
  const monday = addDays(today, 1 - weekdayOf(today));
  const starts = Array.from({ length: 9 }, (_, i) => ({ value: String(i), at: firstFrom(i ? addDays(monday, 7 * i) : today) }))
    // This week's days are all gone: its first one is next week's.
    .filter((s, i, all) => i === 0 || isoDay(s.at) !== isoDay(all[i - 1].at));
  const startOptions = [...(wasFirst ? [{ value: 'was', words: long(firstFrom(wasFirst)) }] : []), ...starts.map((s) => ({ value: s.value, words: long(s.at) }))];
  const first = startWeek === 'was' && wasFirst ? firstFrom(wasFirst) : starts.find((s) => s.value === startWeek)?.at ?? starts[0].at;

  // ---- Until ----
  const [until, setUntil] = useState<string>(was ? 'was' : '12');
  const lastOf = (v: string) => (v === 'was' && was ? fromIso(was.until) : v === 'once' ? addDays(first, 6) : addDays(first, Number(v) * 7 - 1));
  const untilOptions = [
    ...(was ? [{ value: 'was', words: `Every week until ${short(fromIso(was.until))}` }] : []),
    { value: 'once', words: days.length > 1 ? 'Just these days, once' : 'Just once' },
    ...WEEKS.map((w) => ({ value: String(w), words: `Every week until ${short(addDays(first, w * 7 - 1))}`, a11y: `Every week for ${w} weeks, until ${short(addDays(first, w * 7 - 1))}` })),
  ];

  // ---- Where ----
  // The court of this group's last one, so a second practice starts filled in.
  const before = Array.isArray(teamPractices) ? teamPractices.find((p) => p.groupId === group.id && p.yours) : undefined;
  const [place, setPlace] = useState<HitRequest['place'] | null>(was?.place ?? before?.place ?? null);
  const [typed, setTyped] = useState('');
  const { town, pending: townPending } = useMyCity(currentUser);
  const home = useMemo(() => (currentUser && !(townPending && !detectedCoords) ? homeFor(currentUser, detectedCoords, town) : null), [currentUser, detectedCoords, town, townPending]);
  const [courts, setCourts] = useState<Court[]>([]);
  const [courtsState, setCourtsState] = useState<CourtsState>('loading');
  useEffect(() => {
    if (!home) return undefined;
    let on = true;
    fetchCourts(home).then((list) => { if (on) { setCourts(list.filter((c) => !isClosedCourt(c))); setCourtsState('ready'); } }).catch(() => { if (on) { setCourts([]); setCourtsState('failed'); } });
    return () => { on = false; };
  }, [home]);
  const metaOf = (p: HitRequest['place']) => {
    if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return 'The place you typed';
    const c = p.id ? courts.find((x) => x.id === p.id) : undefined;
    return [home ? formatMiles(milesBetween(home, { lat: p.lat, lng: p.lng })) : null, c && c.count > 1 ? `${c.count} courts` : null, c?.lit ? 'lights' : null].filter(Boolean).join(' · ');
  };
  const whereRows: WhereChoice[] = [];
  const nearest: HitRequest['place'][] = courtRows(courts, home).slice(0, 4).map(({ c }) => ({ id: c.id, name: labelOf(c), lat: c.lat, lng: c.lng }));
  for (const p of [...(place ? [place] : []), ...(was ? [was.place] : []), ...nearest]) {
    if (!whereRows.some((r) => r.key === keyOf(p))) whereRows.push({ key: keyOf(p), name: p.name, meta: metaOf(p), place: p });
  }

  // ---- The rest ----
  const [courtCount, setCourtCount] = useState<number | null>(was?.courts ?? before?.courts ?? null);
  const [most, setMost] = useState<number | null>(was?.maxPlayers ?? null);
  const [askPicked, setAsk] = useState(String(was?.askDays ?? 2));
  const early = mins <= NOT_THAT_MORNING;
  const ask = early && askPicked === '0' ? '1' : askPicked;
  const [note, setNote] = useState(was?.note ?? '');
  const noteRef = useRef<TextInput>(null);

  // ---- Saving ----
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const saved = useRef(false);
  const last = lastOf(until);
  const tooEarly = last < first;
  const save = async () => {
    if (!place || saving || tooEarly) return;
    Keyboard.dismiss();
    setSaving(true);
    setError('');
    try {
      await actions.setTeamPractice({
        id: was?.practiceId, groupId: group.id, days, startMin: mins, minutes, tz: was?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
        from: running && was ? was.from : isoDay(first), until: isoDay(last), place: { id: place.id, name: place.name, lat: place.lat, lng: place.lng },
        courts: courtCount, maxPlayers: most, askDays: Number(ask), note: note.trim(),
      });
      haptics.commit();
      saved.current = true;
      if (was) { close(); return; }
      // Said in the sheet itself, as a hit that went up is, and then it goes by itself.
      setUp(true);
      leaving.current = setTimeout(close, 3200);
    } catch (e) { setError(e instanceof Error ? e.message : 'That didn’t go through.'); } finally { setSaving(false); }
  };
  const [up, setUp] = useState(false);
  // As it was when the sheet opened: scheduling a practice turns asking on, and the words stay while the sheet goes.
  const [asked] = useState(group.ask);
  const leaving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(leaving.current), []);
  // Alerts go out from about 9:30am to 7:30pm: one that starts before the next of those gets none.
  const soon = () => {
    const starting = new Date(first); starting.setMinutes(mins);
    const nextAlert = new Date(); if (nextAlert.getHours() >= 19) nextAlert.setDate(nextAlert.getDate() + 1);
    if (nextAlert.getHours() >= 19 || nextAlert.getHours() < 10) nextAlert.setHours(10, 0, 0, 0); else nextAlert.setHours(nextAlert.getHours() + 1);
    return starting < nextAlert;
  };
  const done = () => {
    clearTimeout(leaving.current);
    // Opened from the group's Practices page: back to it, never a second copy over it.
    if (saved.current && !was && backToPage((r) => r.name === 'team-practices' && (r.params as { group?: string } | undefined)?.group === group.id)) return;
    goBack(`/g/${group.id}`);
    if (!saved.current) return;
    if (was) showToast({ title: 'Practice changed', body: 'If the day, time or court moved, players who said yes get an alert, at most one every 10 minutes.', icon: 'checkmark-circle-outline' });
    // The practice you had open may be on a day it no longer has.
    else router.push({ pathname: '/team-practices', params: { group: group.id } });
  };

  const whenTitle = `${days.length === 7 ? 'Every day' : daysWords(days)}, ${clockWords(atMinutes(mins))}`;

  // ---- The lines, one open at a time ----
  const [openLine, setOpenLine] = useState<LineName | null>(null);
  const lineState = (l: LineName): LineState => (openLine === l ? 'open' : openLine ? 'small' : 'rest');
  const keyboard = useFormKeyboard();
  const court = useCourtTop();
  const [formH, setFormH] = useState(0);
  const [footH, setFootH] = useState(0);
  const toggle = (l: LineName) => {
    haptics.untap();
    Keyboard.dismiss();
    setTyped('');
    const opening = openLine !== l;
    setOpenLine(opening ? l : null);
    if (opening && l === 'note') setTimeout(() => noteRef.current?.focus(), 300);
  };
  const pickWhere = (p: HitRequest['place'] | null) => {
    if (!p) return;
    haptics.untap();
    Keyboard.dismiss();
    setPlace(p);
    setTyped('');
    setOpenLine(null);
  };
  const line = (l: LineName) => ({ state: lineState(l), onToggle: () => toggle(l) });
  const lengths = LENGTHS.includes(minutes) ? LENGTHS : [...LENGTHS, minutes].sort((a, b) => a - b);

  return (
    <DragSheet closeSignal={closeSignal} onDismissed={done} peekFraction={0.9} slideOpen waitForFit refitAfterKeyboard contentHeight={formH && footH ? formH + footH : undefined}
      coverHeader header={<CourtTop title={was ? 'Change the practice' : 'Schedule practice'} place={place} scroll={court.scroll} tall={court.tall} onClose={close} />}>
      <View style={styles.body}>
        <KeyboardScrollContext.Provider value={keyboard.reveal}>
          <Animated.ScrollView ref={keyboard.scroller} onScroll={court.onScroll} scrollEventThrottle={16} style={styles.scroll} contentContainerStyle={[styles.form, { paddingTop: court.lead + spacing.xs }]} keyboardShouldPersistTaps="handled"
            onScrollBeginDrag={keyboard.letGo} onContentSizeChange={(_w, h) => { keyboard.contentChanged(); setFormH(Math.ceil(h)); }}>
            <Line name="When" big {...line('when')} title={whenTitle}>
              <View style={styles.days} accessibilityLabel="Days of the week">
                {WEEKDAYS.map((w, i) => {
                  const on = days.includes(i + 1);
                  return (
                    <Pressable key={w} accessibilityRole="checkbox" accessibilityLabel={WEEKDAYS_LONG[i]} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => toggleDay(i + 1)} style={({ pressed }) => [styles.day, on && styles.dayOn, pressed && styles.dim]}>
                      <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.dayText, on && styles.dayTextOn]}>{w}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.wheels}>
                <View pointerEvents="none" style={styles.band} />
                <Wheel items={times.map((m) => ({ key: String(m), label: clockWords(atMinutes(m)) }))} index={Math.max(0, times.indexOf(mins))} onIndex={(i) => setMins(times[i])} label="Start time" />
              </View>
            </Line>
            <Line name="Where" {...line('where')} title={place?.name ?? 'Pick the court'}>
              <CourtSearch pillOnly pillOnSurface home={home} nearby={courts} nearbyState={courtsState} chosen={null} onChoose={pickWhere} typed={typed} onType={setTyped} />
              {typed.trim() ? null : <WhereList rows={whereRows} chosen={place ? keyOf(place) : null} onPick={pickWhere} />}
            </Line>
            <View style={styles.rows}>
              <PickRow label="Ends" value={String(minutes)} onChange={(v) => { haptics.untap(); setMinutes(Number(v)); }} {...line('ends')}
                options={lengths.map((m) => ({ value: String(m), words: `${clockWords(atMinutes(mins + m))} (${lengthWords(m)})` }))} />
              {running ? null : <PickRow label="First one" value={startOptions.some((o) => o.value === startWeek) ? startWeek : starts[0].value} onChange={setStartWeek} {...line('starts')} options={startOptions} />}
              <PickRow label="Repeats" value={until} onChange={setUntil} {...line('until')} options={untilOptions} />
              <PickRow label="Ask the team" value={ask} onChange={setAsk} {...line('ask')} options={[
                ...(early ? [] : [{ value: '0', words: 'That morning' }]), { value: '1', words: 'The day before' }, { value: '2', words: '2 days before' }, { value: '3', words: '3 days before' }, { value: '5', words: '5 days before' }, { value: '7', words: 'A week before' },
              ]} />
              <Stepper label="Courts" value={courtCount} none="Not set" first={1} max={50} onChange={setCourtCount} />
              <Stepper label="Most players" value={most} none="No limit" first={Math.max(4, Math.min(200, group.members.length - 1))} max={200} onChange={setMost} />
              <Row label="Note" value={openLine === 'note' ? 'Done' : note.trim() || 'Add'} {...line('note')}>
                <Field inputRef={noteRef} value={note} onChangeText={(v) => setNote(cutWords(v, 280))} maxLength={280} accessibilityLabel="Note" placeholder="What to bring, the plan" multiline minHeight={76} />
              </Row>
            </View>
          </Animated.ScrollView>
        </KeyboardScrollContext.Provider>
        <View style={styles.footer} onLayout={(e) => setFootH(Math.ceil(e.nativeEvent.layout.height))}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Submit radius={28} label={up ? 'Scheduled' : was ? 'Save changes' : 'Schedule practice'} done={up} onPress={() => { void save(); }} disabled={!place || tooEarly} busy={saving} waiting={!place ? 'Pick the court' : 'It ends before it starts'} onWaiting={() => { if (!place && openLine !== 'where') toggle('where'); }} />
          <Fine>{asked ? `Only people in ${group.name} can see it.` : `Only people in ${group.name} can see it. New people have to ask to join from now on, or be invited by someone in it.`}</Fine>
        </View>
        {up ? <HitUp title="Practice is scheduled." said={soon() ? 'Your team can answer now. The first one is too soon for a phone alert, so tell them yourself too.' : 'Your team can answer now. They get a phone alert before each one.'}
          me={null} invited={users.filter((u) => u.id !== currentUser?.id && group.members.some((m) => m.id === u.id))} waits when={whenTitle} where={place?.name ?? ''} lead={court.lead} onDone={close} /> : null}
      </View>
    </DragSheet>
  );
}

/** A number that may be left out: its words until the first plus, and again below the first. */
function Stepper({ label, value, none, first, max, onChange }: { label: string; value: number | null; none: string; first: number; max: number; onChange: (n: number | null) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const step = (by: 1 | -1, words: string, icon: 'add' | 'remove', off: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={words} accessibilityState={{ disabled: off }} disabled={off} style={({ pressed }) => [styles.step, pressed && styles.dim]}
      onPress={() => { haptics.untap(); onChange(value === null ? first : value + by < 1 ? null : value + by); }}>
      <Ionicons name={icon} size={22} color={off ? colors.borderStrong : colors.text} />
    </Pressable>
  );
  return (
    <Row label={label} control={(
      <View style={styles.stepper}>
        {step(-1, `${label}: one fewer`, 'remove', value === null)}
        <Text maxFontSizeMultiplier={TextScale.CHROME} accessibilityLiveRegion="polite" style={[styles.stepValue, value === null && styles.stepNone]}>{value ?? none}</Text>
        {step(1, `${label}: one more`, 'add', value !== null && value >= max)}
      </View>
    )} />
  );
}

const styleDefinitions = StyleSheet.create({
  body: { flex: 1, minHeight: 0 },
  scroll: { flex: 1, minHeight: 0 },
  form: { ...formBody, paddingTop: spacing.xs, paddingBottom: spacing.lg, gap: 0 },
  rows: { marginTop: spacing.md },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: 20, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg },
  error: { ...typography.small, color: colors.danger, textAlign: 'center' },
  dim: { opacity: PRESS_DIM },
  days: { flexDirection: 'row', gap: 5 },
  day: { flex: 1, minWidth: 0, height: 48, borderRadius: corner(14), backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.text },
  dayText: { ...font('600'), fontSize: 14, color: colors.text },
  dayTextOn: { color: colors.bg },
  wheels: { flexDirection: 'row', height: WHEEL_ROW * WHEEL_ROWS },
  band: { position: 'absolute', left: 0, right: 0, top: WHEEL_ROW * Math.floor(WHEEL_ROWS / 2), height: WHEEL_ROW, borderRadius: corner(12), backgroundColor: colors.surfaceAlt },
  // The minus and plus reach past the edge, as Players needed's do (HitForm1).
  stepper: { flexDirection: 'row', alignItems: 'center', marginRight: -11 },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 20, textAlign: 'center', ...font('600'), fontSize: 17, color: colors.text, fontVariant: ['tabular-nums'] },
  stepNone: { ...font('400'), color: colors.textMuted },
});
