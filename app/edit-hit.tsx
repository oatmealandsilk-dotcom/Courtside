import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View, type TextInput } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { CourtSearch, type CourtsState } from '@/components/CourtSearch';
import { DragSheet } from '@/components/DragSheet';
import { useToday } from '@/components/tennis/month/useDays';
import { HitCourt, useCourtRoom } from '@/components/hits/HitCourt';
import { otherClockLine } from '@/features/hits/courtClock';
import { Cells, GameTabs, LINE_MS, Line, Options, WhenPanel, WhereList, WordsRow, levelOptions, type LineState, type WhereChoice } from '@/components/hits/HitForm1';
import { HitNameField } from '@/components/hits/HitNameField';
import type { DayItem } from '@/components/hits/DayStrip';
import { Fine, SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import { StillComing } from '@/components/StillComing';
import { EmptyState, Field } from '@/components/ui';
import { Collapse } from '@/components/ui/Collapse';
import { Fold, useFoldTogether, useFoldTrack } from '@/components/ui/Fold';
import type { HitRequest } from '@/data/types';
import { anytimeOn, dayMoment, isAnytime } from '@/features/hits/anytime';
import { HIT_FRIENDS, joinedCount, opensAtFor, savedSpots } from '@/features/hits/audience';
import { canEditHit, tellsPlayers, type HitChanges } from '@/features/hits/editHit';
import { FLEXIBLE_LINE, FLEXIBLE_TITLE } from '@/features/hits/flexible';
import { daysAhead, levelText } from '@/features/hits/format';
import { confirmCallOff } from '@/features/hits/repeat';
import { cleanHitName } from '@/features/hits/hitName';
import { popUp } from '@/features/notifications/whereTo';
import { labelOf } from '@/features/places/courtName';
import { notKnownAdult } from '@/features/players/age';
import { courtRows, fetchCourts, isClosedCourt, type Court } from '@/features/players/courts';
import { formatMiles, milesBetween } from '@/features/players/geo';
import { clockWords } from '@/features/players/openToHit';
import { homeFor, homeIsStandIn } from '@/features/players/positions';
import { useNoHomeLine } from '@/features/players/useNoHomeLine';
import { useMyCity } from '@/features/players/useMyCity';
import { goBack, useTabLeave } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';
import { useStillLoading } from '@/lib/useStillLoading';
import { confirm } from '@/lib/confirm';
import * as haptics from '@/lib/haptics';
import { KeyboardScrollContext, useFormKeyboard } from '@/lib/keyboardScroll';
import { useKeysUp } from '@/lib/useKeysUp';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale, colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { cutWords } from '@/lib/cutWords';

// The same days and times Schedule a hit offers (app/hit-request/new.tsx).
const DAYS = 15;
const FIRST_MIN = 6 * 60;
const LAST_MIN = 22 * 60;
const STEP_MIN = 15;
const TIMES = Array.from({ length: (LAST_MIN - FIRST_MIN) / STEP_MIN + 1 }, (_, i) => FIRST_MIN + i * STEP_MIN);
const LEAD_MS = 10 * 60_000;
const atMinutes = (day: Date, mins: number) => { const d = new Date(day); d.setHours(Math.floor(mins / 60), mins % 60, 0, 0); return d; };
const keyOf = (p: HitRequest['place']) => (p.flexible ? 'flexible' : p.id ?? `${p.name}|${p.lat ?? ''}|${p.lng ?? ''}`);

type LineName = 'when' | 'where' | 'level' | 'note';

/**
 * Change a hit you posted (Dec 28, owner: "Should be able to edit a hit"): Schedule a hit's own lines (HitForm1), filled
 * in with the hit as it is, until it starts. The players in it are told when the time, the court or the game changes
 * (migration 276), and the sheet says so before you save. Who it is for is not changed here; an
 * invite-first hit moved to within three hours of its start opens to everyone, and the sheet says that too.
 */
export default function EditHit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { hitRequests, currentUserId, error, actions } = useApp();
  // The hit as the sheet opened: a refresh while you edit never moves what you are changing.
  const live = hitRequests.find((h) => h.id === id);
  const opened = useRef<HitRequest | undefined>(undefined);
  // Someone else's, over or called off (an old link): nothing to change here. Before the hits are in, it waits: opened
  // straight on this sheet, the copy kept from last time may be older than a change made on another phone (with no
  // connection it is all there is).
  const coming = useStillLoading();
  if (!opened.current && live && canEditHit(live, currentUserId) && (!coming || error)) opened.current = live;
  // Loaded without it: the list is asked for once more before giving up on it.
  const [asked, setAsked] = useState<false | 'done' | 'failed'>(false);
  const refreshHits = actions.refreshHits;
  const asking = !opened.current && !coming && !!currentUserId && !live && !asked;
  useEffect(() => {
    if (!asking) return undefined;
    let on = true;
    void refreshHits().catch(() => false).then((ok) => { if (on) setAsked(ok ? 'done' : 'failed'); });
    return () => { on = false; };
  }, [asking, refreshHits]);
  // Still coming, it gives up only when loading failed (no connection), never on a saved copy that may be out of date.
  const gone = !opened.current && (coming ? !!error : !currentUserId || !!live || !!asked);
  const out = gone && !currentUserId;
  useEffect(() => { if (out) goBack('/discuss'); }, [out]);
  if (opened.current) return <EditSheet hit={opened.current} live={live} inIt={joinedCount(live ?? opened.current)} />;
  if (!gone || out) return null;
  return <NothingToEdit coming={coming} notYours={!!live && !live.cancelled && live.authorId !== currentUserId}
    again={!coming && !live && asked === 'failed' ? () => refreshHits().catch(() => false).then((ok) => { if (ok) setAsked('done'); return ok; }) : undefined} />;
}

/** No hit to change: the sheet says why, as a hit's own page does (`coming`: the account itself didn't load; `again`: the hits didn't; both with Try again). */
function NothingToEdit({ coming, notYours, again }: { coming: boolean; notYours: boolean; again?: () => Promise<boolean> }) {
  const [trying, setTrying] = useState(false);
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const tryAgain = () => { if (!again || trying) return; setTrying(true); void again().finally(() => { if (here.current) setTrying(false); }); };
  const [closeSignal, setCloseSignal] = useState(0);
  return (
    <DragSheet fitContent closeSignal={closeSignal} onDismissed={() => goBack('/discuss')} peekFraction={0.5} header={<SheetTitle title="Edit your hit" onClose={() => setCloseSignal((n) => n + 1)} />}>
      {coming ? <StillComing />
        : again ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load this" body="Check your connection and try again." action={{ label: trying ? 'Trying…' : 'Try again', onPress: tryAgain }} />
        : notYours ? <EmptyState icon="calendar-outline" title="This isn’t your hit" body="Only the player who posted it can change it." action={wayOn.seeHits} />
          : <EmptyState icon="calendar-outline" title="This hit is over" body="It has started, or it was called off." action={wayOn.seeHits} />}
    </DragSheet>
  );
}

function EditSheet({ hit, live, inIt }: { hit: HitRequest; live?: HitRequest; inIt: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, detectedCoords, users, blockedIds, blockedMeIds, actions } = useApp();
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);

  // ---- When ----
  // Counted again from the new today when the date changes with the sheet open.
  const today = useToday();
  const was = useMemo(() => {
    const at = dayMoment(hit.startsAt);
    const anytime = isAnytime(hit.startsAt);
    return { day: Math.max(0, daysAhead(at, new Date())), mins: anytime ? 18 * 60 : at.getHours() * 60 + at.getMinutes(), anytime };
  }, [hit, today]);
  const days = useMemo(() => Array.from({ length: Math.max(DAYS, was.day + 1) }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; }), [was]);
  // The day picked, kept as counted from the day the sheet opened, so past midnight it is still the same date.
  const [openedOn] = useState(() => days[0]);
  const gone = daysAhead(days[0], openedOn);
  const [dayKept, keepDay] = useState(was.day);
  const day = Math.min(days.length - 1, Math.max(0, dayKept - gone));
  const setDay = (d: number) => keepDay(d + gone);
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
  const dayItems: DayItem[] = days.slice(dayOffset).map((d, k) => {
    const i = k + dayOffset;
    const full = d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    return {
      key: d.toDateString(),
      top: i === 0 ? 'Today' : d.toLocaleDateString([], { weekday: 'short' }),
      date: String(d.getDate()),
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
  // Where the courts are listed and measured from: never a stand-in for a town that isn't known (homeIsStandIn). The page says so instead.
  const standIn = !!currentUser && homeIsStandIn(currentUser, detectedCoords, town);
  const from = standIn ? null : home;
  const lost = useNoHomeLine(currentUser, !!home && standIn);
  const [courts, setCourts] = useState<Court[]>([]);
  const [courtsState, setCourtsState] = useState<CourtsState>('loading');
  useEffect(() => {
    if (!from) { setCourts((had) => (had.length ? [] : had)); setCourtsState('loading'); return undefined; }
    let on = true;
    fetchCourts(from).then((list) => { if (on) { setCourts(list.filter((c) => !isClosedCourt(c))); setCourtsState('ready'); } }).catch(() => { if (on) { setCourts([]); setCourtsState('failed'); } });
    return () => { on = false; };
  }, [from]);
  const metaOf = (p: HitRequest['place']) => {
    if (p.flexible) return FLEXIBLE_LINE;
    if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return 'The place you typed';
    const c = p.id ? courts.find((x) => x.id === p.id) : undefined;
    return [from ? formatMiles(milesBetween(from, { lat: p.lat, lng: p.lng })) : null, c && c.count > 1 ? `${c.count} courts` : null, c?.lit ? 'lights' : null].filter(Boolean).join(' · ');
  };
  const whereRows: WhereChoice[] = [];
  const nearest: HitRequest['place'][] = courtRows(courts, from).slice(0, 3).map(({ c }) => ({ id: c.id, name: labelOf(c), lat: c.lat, lng: c.lng }));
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
  // A number picked by hand, now or as it went up, outlives a change of the game, as when scheduling one.
  const usual = (f: HitRequest['format']) => (f === 'doubles' ? 3 : 1);
  const countSet = useRef(hit.spots !== usual(hit.format));
  const pickFormat = (f: HitRequest['format']) => {
    if (f === format) return;
    haptics.untap();
    setFormat(f);
    if (!countSet.current) setSpots(Math.max(fewest, usual(f)));
  };
  // Left as it was, the hit keeps the very levels it went up with, even if your rating has moved since.
  const mineRange = hadLevel ? { levelMin: hit.levelMin, levelMax: hit.levelMax }
    : rating ? { levelMin: Math.max(1, rating - step), levelMax: Math.min(16.5, rating + step) } : null;
  const range = level === 'any' ? null : mineRange;

  // ---- Name and note ----
  const [hitTitle, setHitTitle] = useState(hit.title ?? '');
  const [note, setNote] = useState(hit.note ?? '');
  const noteRef = useRef<TextInput>(null);
  const nameRef = useRef<TextInput>(null);

  // ---- What changed, and saving it ----
  const changes: HitChanges = {
    ...(whenSame ? {} : { startsAt: start.toISOString() }),
    ...(keyOf(place) === keyOf(hit.place) ? {} : { place }),
    ...(format === hit.format ? {} : { format }),
    ...(Math.max(spots, fewest) === hit.spots ? {} : { spots: Math.max(spots, fewest) }),
    ...((level === 'mine') === hadLevel ? {} : { level: range ? { min: range.levelMin!, max: range.levelMax! } : null }),
    ...(cleanHitName(hitTitle) === (hit.title ?? '') ? {} : { title: cleanHitName(hitTitle) || null }),
    ...(note.trim() === (hit.note ?? '').trim() ? {} : { note: note.trim() || null }),
  };
  const changed = Object.keys(changes).length > 0;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const saved = useRef<HitChanges | null>(null);
  // Something changed while Save was on its way (the note typed on, on a slow connection): it stays open with it, Save
  // ready, rather than closing with the words of the tap (sweep Dec 30).
  const form = JSON.stringify([start.toISOString(), keyOf(place), format, spots, level, hitTitle.trim(), note.trim()]);
  const latest = useRef({ form, changes });
  latest.current = { form, changes };
  // The form as Save took it while that is on its way, and whether the sheet is on its way out after it.
  const going = useRef<string | null>(null);
  const over = useRef(false);
  const save = async () => {
    if (!changed || past || saving) return;
    Keyboard.dismiss();
    setSaving(true);
    setError('');
    // A phone corrects the last word as its keyboard goes, just after the tap: that goes with the rest.
    await new Promise((done) => setTimeout(done, 80));
    const sent = latest.current;
    going.current = sent.form;
    const failed = await actions.editHit(hit.id, sent.changes);
    going.current = null;
    setSaving(false);
    if (failed) { setError(failed); return; }
    // (Saved twice, stayed open in between: who gets a note goes by both.)
    saved.current = { ...saved.current, ...sent.changes };
    if (latest.current.form === sent.form) { over.current = true; close(); }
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
  const forFriends = !!currentUser && notKnownAdult(currentUser);
  const opensNow = hit.audience === 'invite_first' && !whenSame && !!hit.opensAt && Date.parse(hit.opensAt) > now.getTime()
    && Date.parse(opensAtFor(start.toISOString(), Date.parse(hit.createdAt))) <= now.getTime() + 60_000;
  const fine = !inIt ? 'Nobody’s in yet, so nobody gets a note.'
    : tellsPlayers(changes) ? `${who} ${inIt === 1 ? 'gets' : 'get'} a note, and it’s said in the chat.`
      : `${who} ${inIt === 1 ? 'gets' : 'get'} a note if the time, court or game changes.`;

  // Closing with something changed (the ×, a drag down, a tap outside, Escape, Android's Back) asks first, as a group's page does.
  const mayClose = (then: () => void = close): boolean => {
    // Saving: it closes at once (a save on a bad line can hang, and the sheet must never be stuck open), unless something was
    // changed after the tap: that is not in the save, so it asks, then and once the save is in (sweep Dec 30).
    if (over.current || (saving ? !going.current || latest.current.form === going.current : !changed)) return true;
    confirm({ title: 'Discard your changes?', message: saving || saved.current ? 'What you changed after you tapped Save won’t be saved.' : 'Your changes to this hit won’t be saved.', confirmLabel: 'Discard', cancelLabel: 'Keep editing', destructive: true, onConfirm: then });
    return false;
  };
  const guard = useRef(mayClose);
  guard.current = mayClose;
  // A click on a tab in the side menu (a computer) asks the same, and Discard goes on to that tab (useTabLeave).
  useTabLeave((go) => !guard.current(go));

  // Deleting it is calling it off, as on its card: it asks first, and whoever is in gets a note. The sheet goes with it,
  // whatever was changed and not saved.
  const remove = () => {
    if (saving || over.current) return;
    Keyboard.dismiss();
    confirmCallOff(live ?? hit, inIt, actions, { deleting: true, then: () => { over.current = true; saved.current = null; close(); } });
  };

  // ---- The lines, one open at a time ----
  const [openLine, setOpenLine] = useState<LineName | null>(null);
  const lineState = (l: LineName): LineState => (openLine === l ? 'open' : openLine ? 'small' : 'rest');
  const keyboard = useFormKeyboard();
  const toggle = (l: LineName) => {
    haptics.untap();
    Keyboard.dismiss();
    setTyped('');
    const opening = openLine !== l;
    setOpenLine(opening ? l : null);
  };
  const fold = () => { Keyboard.dismiss(); setTyped(''); setOpenLine(null); };
  // The keyboard comes up with the line, and the button waits behind Done while it is up, as on Schedule a hit.
  useEffect(() => { if (openLine === 'note') (hitTitle.trim() ? noteRef : nameRef).current?.focus(); }, [openLine]); // eslint-disable-line react-hooks/exhaustive-deps
  const keysUp = useKeysUp();
  const clockLine = otherClockLine(start.toISOString(), place);
  // What changes in one tap moves as one, and the court gives the lines their room (HitCourt's useCourtRoom).
  const together = useFoldTogether();
  const whenT = useFoldTrack(); const whereT = useFoldTrack(); const levelT = useFoldTrack(); const noteT = useFoldTrack();
  const tracks = useMemo(() => [whenT, whereT, levelT, noteT], [whenT, whereT, levelT, noteT]);
  // Under the button: one line always, up to three. The court has the room that is left.
  const room = useCourtRoom(LINES + (error || past ? 34 : 0) + (opensNow ? 24 : 0) + (clockLine ? 20 : 0) + (hit.repeats ? 44 : 0), tracks, !openLine ? 0 : openLine === 'level' ? 104 : 400, keysUp);
  // Never someone blocked either way, as in HitSeats: their spot reads as taken, without a face or a name.
  const inHit = (live ?? hit).joinedIds.filter((id) => !blockedIds.includes(id) && !blockedMeIds.includes(id)).flatMap((id) => { const u = users.find((x) => x.id === id); return u ? [u] : []; });
  const levelWords = mineRange ? levelText(mineRange, scale).replace('–', ' to ') : '';
  const pickWhere = (p: HitRequest['place'] | null) => {
    if (!p) return;
    haptics.untap();
    Keyboard.dismiss();
    setPlace(p);
    setTyped('');
    setOpenLine(null);
  };

  return (
    <DragSheet closeSignal={closeSignal} beforeClose={() => guard.current()} onDismissed={done} peekFraction={1} slideOpen coverHeader
      header={<HitCourt title="Edit your hit" place={place} me={currentUser} asked={inHit} unnamed={Math.max(0, inIt - inHit.length)} saved={savedSpots(live ?? hit)} spots={Math.max(spots, fewest)} fewest={fewest} onSpots={(n) => { haptics.untap(); countSet.current = true; setSpots(n); }} room={room} onClose={() => { if (guard.current()) close(); }} />}>
      <View style={styles.body}>
        <KeyboardScrollContext.Provider value={keyboard.reveal}>
          <ScrollView ref={keyboard.scroller} style={styles.scroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled"
            onScrollBeginDrag={keyboard.letGo} onContentSizeChange={() => keyboard.contentChanged()}>
            <Line name="When" state={lineState('when')} onToggle={() => toggle('when')} big together={together} track={whenT} hint={clockLine}
              title={anytime ? `${dayWord}, anytime` : `${dayWord}, ${clockWords(atMinutes(shown, mins))}`}>
              <WhenPanel days={dayItems} day={Math.max(0, day - dayOffset)} onDay={onDay}
                times={times.map((m) => ({ key: String(m), label: clockWords(atMinutes(days[0], m)) }))} time={Math.max(0, times.indexOf(mins))}
                onTime={(i) => setMins(times[Math.min(times.length - 1, Math.max(timeMin, i))])} timeMin={timeMin} anytime={anytime} onAnytime={onAnytime} />
            </Line>
            <Line name="Where" state={lineState('where')} onToggle={() => toggle('where')} together={together} track={whereT}
              title={place.flexible ? FLEXIBLE_TITLE : place.name} hint={openLine === 'where' && !typed.trim() ? lost : null}>
              <CourtSearch pillOnly pillOnSurface home={home} lost={lost} nearby={courts} nearbyState={courtsState} chosen={null} onChoose={pickWhere} typed={typed} onType={setTyped} />
              {typed.trim() ? null : <WhereList rows={whereRows} chosen={keyOf(place)} onPick={pickWhere} />}
            </Line>
            <View style={styles.rows}>
              <GameTabs value={format} onChange={(f) => { fold(); pickFormat(f); }} />
              {mineRange ? (
                <>
                  <Cells items={[{ key: 'level' as const, label: 'Level', value: level === 'mine' ? levelWords : 'Any level' }]} open={openLine === 'level' ? 'level' : null} onToggle={toggle} />
                  <Collapse open={openLine === 'level'} duration={LINE_MS} closeDuration={LINE_MS} together={together} track={levelT}>
                    <Options label="Level" options={levelOptions(levelWords)} value={level} onChange={(v) => { haptics.untap(); setLevel(v); }} onDone={fold} />
                  </Collapse>
                </>
              ) : null}
              <WordsRow title={hitTitle} note={note} open={openLine === 'note'} onToggle={() => (openLine === 'note' ? fold() : toggle('note'))} together={together} track={noteT}
                name={<HitNameField inputRef={nameRef} value={hitTitle} onChange={setHitTitle} />}>
                <Field inputRef={noteRef} value={note} onChangeText={(v) => setNote(cutWords(v, 280))} maxLength={280} accessibilityLabel="Note" placeholder="Pace, match play, who brings balls" multiline minHeight={76} />
              </WordsRow>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Delete this hit" disabled={saving} onPress={remove} style={({ pressed }) => [styles.remove, pressed && { opacity: PRESS_DIM }]}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.removeText}>Delete hit</Text>
            </Pressable>
          </ScrollView>
        </KeyboardScrollContext.Provider>
        <Fold open={!keysUp} duration={LINE_MS} closeDuration={LINE_MS}>
        <View style={styles.footer}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Submit radius={28} label="Save changes" onPress={() => { void save(); }} disabled={!changed || past} busy={saving} waiting={past ? 'Pick a later time' : 'Nothing changed yet'} />
          {opensNow ? <Fine>{`It starts within 3 hours, so it opens ${forFriends ? `now to ${HIT_FRIENDS}` : 'to everyone now'}.`}</Fine> : null}
          {hit.repeats ? <Fine>It repeats, and changes are for this one only. A new name or note stays for the next ones too.</Fine> : null}
          <Fine>{fine}</Fine>
        </View>
        </Fold>
      </View>
    </DragSheet>
  );
}

/** The lines at rest, the button and the line under it. */
const LINES = 388;

const styleDefinitions = StyleSheet.create({
  body: { flex: 1, minHeight: 0 },
  scroll: { flex: 1, minHeight: 0 },
  form: { ...formBody, paddingTop: 0, paddingBottom: spacing.sm, gap: 0 },
  rows: { marginTop: spacing.xs },
  // Quiet, away from Save: red words, no box. Save stays the one button.
  remove: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg, marginTop: spacing.xs },
  removeText: { ...typography.small, ...font('600'), color: colors.danger },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg },
  error: { ...typography.small, color: colors.danger, textAlign: 'center' },
});
