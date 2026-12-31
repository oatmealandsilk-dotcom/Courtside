import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View, type TextInput } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSearch, type CourtsState } from '@/components/CourtSearch';
import { DragSheet } from '@/components/DragSheet';
import { GamePanel, Line, WhenPanel, WhereList, type LineState, type WhereChoice } from '@/components/hits/HitForm1';
import type { WheelItem } from '@/components/hits/WhenWheel';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { Fine, SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import { Field } from '@/components/ui';
import type { HitRequest } from '@/data/types';
import { anytimeOn, dayMoment, isAnytime } from '@/features/hits/anytime';
import { joinedCount, opensAtFor } from '@/features/hits/audience';
import { canEditHit, tellsPlayers, type HitChanges } from '@/features/hits/editHit';
import { FLEXIBLE_LINE, FLEXIBLE_TITLE } from '@/features/hits/flexible';
import { FORMAT_LABEL, daysAhead, levelText } from '@/features/hits/format';
import { popUp } from '@/features/notifications/whereTo';
import { labelOf } from '@/features/places/courtName';
import { courtRows, fetchCourts, isClosedCourt, type Court } from '@/features/players/courts';
import { formatMiles, milesBetween } from '@/features/players/geo';
import { clockWords } from '@/features/players/openToHit';
import { homeFor } from '@/features/players/positions';
import { useMyCity } from '@/features/players/useMyCity';
import { confirm } from '@/lib/confirm';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { KeyboardScrollContext, useFormKeyboard } from '@/lib/keyboardScroll';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale, colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';

// The same days and times Schedule a hit offers (app/hit-request/new.tsx).
const DAYS = 15;
const FIRST_MIN = 6 * 60;
const LAST_MIN = 22 * 60;
const STEP_MIN = 15;
const TIMES = Array.from({ length: (LAST_MIN - FIRST_MIN) / STEP_MIN + 1 }, (_, i) => FIRST_MIN + i * STEP_MIN);
const LEAD_MS = 10 * 60_000;
const atMinutes = (day: Date, mins: number) => { const d = new Date(day); d.setHours(Math.floor(mins / 60), mins % 60, 0, 0); return d; };
const keyOf = (p: HitRequest['place']) => (p.flexible ? 'flexible' : p.id ?? `${p.name}|${p.lat ?? ''}|${p.lng ?? ''}`);

type LineName = 'when' | 'where' | 'game' | 'note';

/**
 * Change a hit you posted (Dec 28, owner: "Should be able to edit a hit"): Schedule a hit's own lines (HitForm1), filled
 * in with the hit as it is, until it starts. The players in it are told when the time, the court or the game changes
 * (migration 276), and the sheet says so before you save. Who it is for is not changed here; an
 * invite-first hit moved to within three hours of its start opens to everyone, and the sheet says that too.
 */
export default function EditHit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { hitRequests, currentUserId } = useApp();
  // The hit as the sheet opened: a refresh while you edit never moves what you are changing.
  const live = hitRequests.find((h) => h.id === id);
  const opened = useRef<HitRequest | undefined>(undefined);
  if (!opened.current && live && canEditHit(live, currentUserId)) opened.current = live;
  // Someone else's, over or called off (an old link): nothing to change here. Before the hits are in, it waits.
  const gone = !opened.current && hitRequests.length > 0;
  useEffect(() => { if (gone) goBack('/discuss'); }, [gone]);
  return opened.current ? <EditSheet hit={opened.current} inIt={joinedCount(live ?? opened.current)} /> : null;
}

function EditSheet({ hit, inIt }: { hit: HitRequest; inIt: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, detectedCoords, users, actions } = useApp();
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);

  // ---- When ----
  const was = useMemo(() => {
    const at = dayMoment(hit.startsAt);
    const anytime = isAnytime(hit.startsAt);
    return { day: daysAhead(at, new Date()), mins: anytime ? 18 * 60 : at.getHours() * 60 + at.getMinutes(), anytime };
  }, [hit]);
  const days = useMemo(() => Array.from({ length: Math.max(DAYS, was.day + 1) }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; }), [was]);
  const [day, setDay] = useState(was.day);
  const [mins, setMins] = useState(was.mins);
  const [anytime, setAnytime] = useState(was.anytime);
  const now = new Date();
  // The hit's own time stays on its day's wheel, whatever minute it is on, and until it has gone by.
  const timesOn = (d: number) => (d === was.day && !was.anytime && !TIMES.includes(was.mins) ? [...TIMES, was.mins].sort((a, b) => a - b) : TIMES);
  const firstOn = (d: number) => (d !== 0 ? 0 : timesOn(0).findIndex((m) => {
    const at = atMinutes(days[0], m).getTime();
    return at >= now.getTime() + LEAD_MS || (was.day === 0 && !was.anytime && m === was.mins && at > now.getTime());
  }));
  // Late in the evening today has no time left; it stays only while the hit itself is today, at any time.
  const todayTimes = firstOn(0) >= 0;
  const dayOffset = todayTimes || was.day === 0 ? 0 : 1;
  const times = timesOn(day);
  const timeMin = Math.max(0, firstOn(day));
  const dayItems: WheelItem[] = days.slice(dayOffset).map((d, k) => {
    const i = k + dayOffset;
    const full = d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    return {
      key: d.toDateString(),
      label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }),
      a11y: i === 0 ? `Today, ${full}` : i === 1 ? `Tomorrow, ${full}` : full,
    };
  });
  // A time the day has: the nearest one on its wheel, never one gone by.
  const fit = (d: number, m: number) => {
    const list = timesOn(d).slice(Math.max(0, firstOn(d)));
    return list.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a), list[0]);
  };
  const onDay = (k: number) => {
    const d = k + dayOffset;
    setDay(d);
    if (d === 0 && !todayTimes) { setAnytime(true); return; }
    setMins((m) => fit(d, m));
  };
  const onAnytime = (on: boolean) => {
    haptics.untap();
    setAnytime(on);
    if (!on && day === 0 && !todayTimes) { setDay(1); setMins((m) => fit(1, m)); }
    else if (!on) setMins((m) => fit(day, m));
  };
  const whenSame = day === was.day && anytime === was.anytime && (anytime || mins === was.mins);
  const start = whenSame ? new Date(hit.startsAt) : anytime ? anytimeOn(days[day]) : atMinutes(days[day], mins);
  const past = start.getTime() <= now.getTime();
  const shown = days[day];
  const dayWord = day === 0 ? 'Today' : day === 1 ? 'Tomorrow' : shown.toLocaleDateString([], day < 7 ? { weekday: 'long' } : { weekday: 'short', month: 'short', day: 'numeric' });

  // ---- Where ----
  const [place, setPlace] = useState(hit.place);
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
    if (p.flexible) return FLEXIBLE_LINE;
    if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return 'The place you typed';
    const c = p.id ? courts.find((x) => x.id === p.id) : undefined;
    return [home ? formatMiles(milesBetween(home, { lat: p.lat, lng: p.lng })) : null, c && c.count > 1 ? `${c.count} courts` : null, c?.lit ? 'lights' : null].filter(Boolean).join(' · ');
  };
  const whereRows: WhereChoice[] = [];
  const nearest: HitRequest['place'][] = courtRows(courts, home).slice(0, 3).map(({ c }) => ({ id: c.id, name: labelOf(c), lat: c.lat, lng: c.lng }));
  for (const p of [place, hit.place, ...nearest]) {
    if (!whereRows.some((r) => r.key === keyOf(p))) whereRows.push({ key: keyOf(p), name: p.flexible ? FLEXIBLE_TITLE : p.name, meta: metaOf(p), place: p });
  }

  // ---- Game, level, players ----
  const rating = currentUser?.profile.rating;
  const scale = currentUser?.profile.skillSystem;
  const step = scale === 'UTR' ? 1 : 0.5;
  const hadLevel = hit.levelMin !== undefined || hit.levelMax !== undefined;
  const [format, setFormat] = useState(hit.format);
  const [level, setLevel] = useState<'mine' | 'any'>(hadLevel ? 'mine' : 'any');
  const [spots, setSpots] = useState(hit.spots);
  const fewest = Math.max(1, inIt);
  // A number picked by hand, now or as it went up, outlives a change of the game.
  const usual = (f: HitRequest['format']) => (f === 'doubles' ? 3 : 1);
  const countSet = useRef(hit.spots !== usual(hit.format));
  // As many as the website lets a hit have (7, not counting you), when it already has more than this app's 3.
  const most = Math.max(3, hit.spots > 3 ? 7 : 3);
  const pickFormat = (f: HitRequest['format']) => {
    if (f === format) return;
    haptics.untap();
    setFormat(f);
    if (!countSet.current) setSpots(Math.max(fewest, usual(f)));
  };
  // Left as it was, the hit keeps the very levels it went up with, even if your rating has moved since.
  const range = level === 'any' ? null
    : hadLevel ? { levelMin: hit.levelMin, levelMax: hit.levelMax }
      : rating ? { levelMin: Math.max(1, rating - step), levelMax: Math.min(16.5, rating + step) } : null;
  const levelWords = range ? levelText(range, scale) : 'Any level';

  // ---- Note ----
  const [note, setNote] = useState(hit.note ?? '');
  const noteRef = useRef<TextInput>(null);

  // ---- What changed, and saving it ----
  const changes: HitChanges = {
    ...(whenSame ? {} : { startsAt: start.toISOString() }),
    ...(keyOf(place) === keyOf(hit.place) ? {} : { place }),
    ...(format === hit.format ? {} : { format }),
    ...(Math.max(spots, fewest) === hit.spots ? {} : { spots: Math.max(spots, fewest) }),
    ...((level === 'mine') === hadLevel ? {} : { level: range ? { min: range.levelMin!, max: range.levelMax! } : null }),
    ...(note.trim() === (hit.note ?? '').trim() ? {} : { note: note.trim() || null }),
  };
  const changed = Object.keys(changes).length > 0;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const saved = useRef<HitChanges | null>(null);
  const save = async () => {
    if (!changed || past || saving) return;
    Keyboard.dismiss();
    setSaving(true);
    setError('');
    const failed = await actions.editHit(hit.id, changes);
    setSaving(false);
    if (failed) { setError(failed); return; }
    saved.current = changes;
    close();
  };
  const named = hit.joinedIds.length === inIt && inIt === 1 ? users.find((u) => u.id === hit.joinedIds[0])?.name.split(' ')[0] : undefined;
  const who = named ?? (inIt === 1 ? 'The player who’s in' : `The ${inIt} players who are in`);
  const done = () => {
    goBack('/discuss');
    if (!saved.current) return;
    showToast({
      title: 'Your hit is changed',
      body: inIt && tellsPlayers(saved.current) ? `${who} ${inIt === 1 ? 'gets' : 'get'} a note about it.` : undefined,
      icon: 'checkmark-circle-outline',
      href: popUp.hitUp(hit.id),
    });
  };
  // Invite first, not open yet, and moved so near that its hour for the invited is over (the server's rule): said before saving.
  const opensNow = hit.audience === 'invite_first' && !whenSame && !!hit.opensAt && Date.parse(hit.opensAt) > now.getTime()
    && Date.parse(opensAtFor(start.toISOString(), Date.parse(hit.createdAt))) <= now.getTime() + 60_000;
  const fine = !inIt ? 'Nobody’s in yet, so nobody gets a note.'
    : tellsPlayers(changes) ? `${who} ${inIt === 1 ? 'gets' : 'get'} a note, and it’s said in the chat.`
      : `${who} ${inIt === 1 ? 'gets' : 'get'} a note if the time, court or game changes.`;

  // Deleting it is calling it off, as on its card (Dec 31, owner: "You can also delete a hit when you edit it"): it asks
  // first, and whoever is in gets a note. The sheet goes with it, whatever was changed and not saved.
  const remove = () => {
    if (saving) return;
    Keyboard.dismiss();
    confirm({
      title: 'Delete this hit?',
      message: inIt ? `It comes off Open hits, and ${inIt === 1 ? 'the player who’s in gets' : `the ${inIt} players who are in get`} a note.` : 'It comes off Open hits.',
      confirmLabel: 'Delete', destructive: true,
      onConfirm: () => { const gone = actions.cancelHit(hit.id); saved.current = null; close(); return gone; },
    });
  };

  // ---- The lines, one open at a time ----
  const [openLine, setOpenLine] = useState<LineName | null>(null);
  const lineState = (l: LineName): LineState => (openLine === l ? 'open' : openLine ? 'small' : 'rest');
  const ruled = (l: LineName, above: LineName) => openLine !== l && openLine !== above;
  const keyboard = useFormKeyboard();
  // The sheet is as tall as its lines need, as Schedule a hit's is.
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

  return (
    <DragSheet closeSignal={closeSignal} onDismissed={done} peekFraction={0.9} slideOpen waitForFit refitAfterKeyboard contentHeight={formH && footH ? formH + footH : undefined}
      header={<SheetTitle title="Edit your hit" line="Tap a line to change it." onClose={close} />}>
      <View style={styles.body}>
        <KeyboardScrollContext.Provider value={keyboard.reveal}>
          <ScrollView ref={keyboard.scroller} style={styles.scroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled"
            onScrollBeginDrag={keyboard.letGo} onContentSizeChange={(_w, h) => { keyboard.contentChanged(); setFormH(Math.ceil(h)); }}>
            <Line name="When" state={lineState('when')} onToggle={() => toggle('when')} done
              icon={(c) => <Ionicons name="calendar-clear-outline" size={21} color={c} />}
              title={anytime ? `${dayWord}, anytime` : `${dayWord} at ${clockWords(atMinutes(shown, mins))}`}
              sub={shown.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}>
              <WhenPanel days={dayItems} day={Math.max(0, day - dayOffset)} onDay={onDay}
                times={times.map((m) => ({ key: String(m), label: clockWords(atMinutes(days[0], m)) }))} time={Math.max(0, times.indexOf(mins))}
                onTime={(i) => setMins(times[Math.min(times.length - 1, Math.max(timeMin, i))])} timeMin={timeMin} anytime={anytime} onAnytime={onAnytime} />
            </Line>
            <Line name="Where" state={lineState('where')} onToggle={() => toggle('where')} rule={ruled('where', 'when')}
              icon={(c) => (place.flexible ? <Ionicons name="chatbubble-outline" size={21} color={c} /> : typeof place.lat !== 'number' ? <Ionicons name="location-outline" size={21} color={c} /> : <CourtGlyph size={19} color={c} />)}
              title={place.flexible ? FLEXIBLE_TITLE : place.name} sub={metaOf(place)}>
              <CourtSearch pillOnly pillOnSurface home={home} nearby={courts} nearbyState={courtsState} chosen={null} onChoose={pickWhere} typed={typed} onType={setTyped} />
              {typed.trim() ? null : <WhereList rows={whereRows} chosen={keyOf(place)} onPick={pickWhere} />}
            </Line>
            <Line name="Game" state={lineState('game')} onToggle={() => toggle('game')} rule={ruled('game', 'where')}
              icon={(c) => <Ionicons name="tennisball-outline" size={21} color={c} />}
              title={`${FORMAT_LABEL[format]}, ${range ? levelWords : 'any level'}`} sub={`You need ${spots} ${spots === 1 ? 'player' : 'players'}`}>
              <GamePanel format={format} onFormat={pickFormat} level={level} onLevel={(v) => { if (v !== level) { haptics.untap(); setLevel(v); } }} rating={rating}
                levelHint={rating ? (range ? levelWords.replace('–', ' to ') : 'Anyone can join') : undefined}
                spots={spots} fewest={fewest} most={most} onStep={(by) => { haptics.untap(); countSet.current = true; setSpots((n) => Math.min(most, Math.max(fewest, n + by))); }} />
            </Line>
            <Line name="Note" state={lineState('note')} onToggle={() => toggle('note')} rule={ruled('note', 'game')} done
              icon={(c) => <Ionicons name="pencil-outline" size={20} color={c} />} title={openLine === 'note' ? 'Note' : note.trim() || 'Add a note'} muted={!note.trim() && openLine !== 'note'}>
              <Field inputRef={noteRef} value={note} onChangeText={(v) => setNote(v.slice(0, 280))} maxLength={280} accessibilityLabel="Note" placeholder="Pace, match play, who brings balls" multiline minHeight={76} />
            </Line>
            <Pressable accessibilityRole="button" accessibilityLabel="Delete this hit" disabled={saving} onPress={remove} style={({ pressed }) => [styles.remove, pressed && { opacity: PRESS_DIM }]}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.removeText}>Delete hit</Text>
            </Pressable>
          </ScrollView>
        </KeyboardScrollContext.Provider>
        <View style={styles.footer} onLayout={(e) => setFootH(Math.ceil(e.nativeEvent.layout.height))}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Submit label="Save changes" onPress={() => { void save(); }} disabled={!changed || past} busy={saving} waiting={past ? 'Pick a later time' : 'Nothing changed yet'} />
          {opensNow ? <Fine>It starts within 3 hours, so it opens to everyone now.</Fine> : null}
          <Fine>{fine}</Fine>
        </View>
      </View>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  body: { flex: 1, minHeight: 0 },
  scroll: { flex: 1, minHeight: 0 },
  form: { ...formBody, paddingTop: spacing.xs, paddingBottom: spacing.lg, gap: 0 },
  // Quiet, away from Save: red words, no box. Save stays the one button.
  remove: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg, marginTop: spacing.xs },
  removeText: { ...typography.small, ...font('600'), color: colors.danger },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg },
  error: { ...typography.small, color: colors.danger, textAlign: 'center' },
});
