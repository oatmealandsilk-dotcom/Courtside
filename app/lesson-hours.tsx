import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View, type TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSearch, type CourtsState } from '@/components/CourtSearch';
import { PickRow, Row } from '@/components/hits/FormRows';
import { Line, WhereList, type LineState, type WhereChoice } from '@/components/hits/HitForm1';
import { SheetFrame } from '@/components/hits/SheetFrame';
import { WHEEL_ROW, WHEEL_ROWS, Wheel } from '@/components/hits/WhenWheel';
import { TextAction } from '@/components/plain/Plain';
import { Fine, Submit } from '@/components/sheet/SheetForm';
import { Field, Toggle } from '@/components/ui';
import { Fold, FoldList } from '@/components/ui/Fold';
import type { Coach, HitRequest, LessonHours, LessonSetup } from '@/data/types';
import { paleGreen } from '@/features/lessons/look';
import { WEEKDAYS_LONG, clockAt, here, hoursWords, lengthWords, offerWords, zoneNote } from '@/features/lessons/times';
import { useMyLessons } from '@/features/lessons/useLessons';
import { labelOf } from '@/features/places/courtName';
import { courtRows, fetchCourts, isClosedCourt, type Court } from '@/features/players/courts';
import { formatMiles, milesBetween } from '@/features/players/geo';
import { homeFor } from '@/features/players/positions';
import { useMyCity } from '@/features/players/useMyCity';
import { goBack } from '@/lib/goBack';
import { cutWords } from '@/lib/cutWords';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

const STEP = 30;
const FROMS = Array.from({ length: (22 * 60 - 5 * 60) / STEP + 1 }, (_, i) => 5 * 60 + i * STEP);
const LENGTHS = [30, 45, 60, 75, 90, 120];
/** The most lengths, and stretches a day, the server keeps (migration 290). */
const MOST_OFFERS = 4;
const MOST_A_DAY = 3;
const NOTICE = [{ value: '0', words: 'Up to the start' }, { value: '2', words: '2 hours before' }, { value: '12', words: '12 hours before' }, { value: '24', words: 'The day before' }, { value: '48', words: '2 days before' }];
const keyOf = (p: HitRequest['place']) => p.id ?? `${p.name}|${p.lat ?? ''}|${p.lng ?? ''}`;
const dollars = (price: number | null) => (price === null ? '' : String(price / 100));

/** A length as it is typed, in dollars; empty: ask me (alone), or not offered (with others). */
interface Priced { minutes: number; price: string; duo: string; group: string }
const SIZES = [{ key: 'price', words: 'Private', none: 'Ask me' }, { key: 'duo', words: 'With a friend, each', none: 'Off' }, { key: 'group', words: 'Group of 4, each', none: 'Off' }] as const;

/** A stretch of a day's hours, as the sheet holds it. */
interface Stretch extends LessonHours { id: number }

type LineName = 'where' | 'lengths' | 'notice' | 'note' | `day${number}`;

/**
 * A coach's lesson hours (migration 290), in Schedule a hit's own lines: the court, the days with their times, how long and
 * how much. A day turned on starts with the hours of the last one set, so a whole week is a few taps.
 */
export default function LessonHoursPage() {
  const { coaches, currentUserId } = useApp();
  const loading = useStillLoading();
  const { lessons, failed } = useMyLessons();
  const coach = coaches.find((c) => c.userId === currentUserId);
  const ready = !!coach && Array.isArray(lessons);
  // Once open it stays: a refresh that fails never closes what you are writing.
  const opened = useRef(false);
  if (ready) opened.current = true;
  const gone = !opened.current && !loading && (!coach || failed || lessons === 'off');
  useEffect(() => {
    if (!gone) return;
    goBack('/coach-studio');
    if (coach) showToast({ title: failed ? 'Couldn’t load your lesson hours' : 'Lessons aren’t switched on yet', body: failed ? 'Check your connection and try again.' : 'Try again soon.', icon: 'alert-circle-outline' });
  }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps
  return coach && opened.current ? <Sheet coach={coach} /> : null;
}

function Sheet({ coach }: { coach: Coach }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, detectedCoords, lessonSetup, actions } = useApp();
  // As it was when the sheet opened.
  const [was] = useState<LessonSetup | null>(lessonSetup);
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);

  // ---- Where ----
  const [place, setPlace] = useState<HitRequest['place'] | null>(was?.place ?? null);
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
  for (const p of [...(place ? [place] : []), ...nearest]) if (!whereRows.some((r) => r.key === keyOf(p))) whereRows.push({ key: keyOf(p), name: p.name, meta: metaOf(p), place: p });

  // The hours are by the clock at the court: a coach away from home who only fixes a price keeps them. Another court, the phone's own clock.
  const tz = was && place && keyOf(place) === keyOf(was.place) ? was.tz : here();
  const zone = zoneNote(tz);

  // ---- The week ----
  // Each stretch keeps a number of its own while the sheet is open, so one taken away is the one that folds.
  const ids = useRef(0);
  const [hours, setHours] = useState<Stretch[]>(() => (was?.hours ?? []).map((h) => ({ ...h, id: ids.current++ })));
  const lastSet = useRef<{ from: number; to: number }[]>(was?.hours.length ? was.hours.filter((h) => h.day === was.hours[0].day) : [{ from: 16 * 60, to: 19 * 60 }]);
  const ofDay = (day: number) => hours.filter((h) => h.day === day).sort((a, b) => a.from - b.from);
  const putDay = (day: number, next: { from: number; to: number; id?: number }[]) => {
    if (next.length) lastSet.current = next.map(({ from, to }) => ({ from, to }));
    const kept = next.map((h) => ({ day, from: h.from, to: h.to, id: h.id ?? ids.current++ }));
    setHours((all) => [...all.filter((h) => h.day !== day), ...kept].sort((a, b) => a.day - b.day || a.from - b.from));
  };

  // ---- How long and how much: a price set on the studio's private lesson is there already ----
  const service = coach.services.find((s) => s.kind === 'live-session' && (s as { active?: boolean }).active !== false && s.priceCents > 0);
  const [offers, setOffers] = useState<Priced[]>(was ? was.offers.map((o) => ({ minutes: o.minutes, price: dollars(o.price), duo: dollars(o.duo ?? null), group: dollars(o.group ?? null) })) : [{ minutes: 60, price: service ? dollars(service.priceCents) : '', duo: '', group: '' }]);
  const cents = (words: string) => (words.trim() === '' ? null : Math.round(Number(words) * 100));
  const badPrice = offers.some((o) => [o.price, o.duo, o.group].some((v) => { const c = cents(v); return c !== null && !(c >= 0 && c <= 100_000); }));
  const toggleLength = (minutes: number) => {
    haptics.untap();
    setOffers((all) => (all.some((o) => o.minutes === minutes)
      ? (all.length > 1 ? all.filter((o) => o.minutes !== minutes) : all)
      : all.length >= MOST_OFFERS ? all : [...all, { minutes, price: '', duo: '', group: '' }].sort((a, b) => a.minutes - b.minutes)));
  };
  const shortest = Math.min(...offers.map((o) => o.minutes));
  const tooShort = hours.length > 0 && !hours.some((h) => h.to - h.from >= shortest);

  // ---- The rest ----
  const [notice, setNotice] = useState(String(was?.noticeHours ?? 12));
  const noticeOptions = NOTICE.some((n) => n.value === notice) ? NOTICE : [...NOTICE, { value: notice, words: `${notice} hours before` }];
  const [note, setNote] = useState(was?.note ?? '');
  const noteRef = useRef<TextInput>(null);
  const [open, setOpen] = useState(was?.open ?? true);

  // ---- Saving ----
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const saved = useRef(false);
  const missing = !place ? 'Pick the court' : open && !hours.length ? 'Pick a day you teach' : tooShort ? 'Those hours are shorter than a lesson' : badPrice ? 'Check the price' : null;
  const save = async () => {
    if (!place || saving || missing) return;
    Keyboard.dismiss();
    setSaving(true);
    setError('');
    try {
      await actions.saveLessonSetup({
        open, place: { id: place.id, name: place.name, lat: place.lat, lng: place.lng }, hours: hours.map(({ day, from, to }) => ({ day, from, to })), tz, noticeHours: Number(notice), daysOff: was?.daysOff ?? [],
        offers: offers.map((o) => ({ minutes: o.minutes, price: cents(o.price), duo: cents(o.duo), group: cents(o.group) })), note: note.trim() || null,
      });
      haptics.commit();
      saved.current = true;
      close();
    } catch (e) { setError(e instanceof Error ? e.message : 'That didn’t go through.'); } finally { setSaving(false); }
  };
  const done = () => {
    goBack('/coach-studio');
    if (!saved.current) return;
    showToast({
      title: open ? (coach.listed ? 'Your times are open' : 'Your hours are saved') : 'Lessons are off',
      body: !open ? 'Lessons already booked stay.' : coach.listed ? 'Players can book you now. Share your link to fill them.' : coach.headline.trim() && coach.specialties.length ? 'Players see them once you tap Turn on.' : 'Next, finish your page so players can find you.',
      icon: 'checkmark-circle-outline',
    });
  };

  // ---- The lines, one open at a time ----
  const [openLine, setOpenLine] = useState<LineName | null>(was ? null : 'where');
  const lineState = (l: LineName): LineState => (openLine === l ? 'open' : openLine ? 'small' : 'rest');
  const toggle = (l: LineName) => {
    haptics.untap();
    Keyboard.dismiss();
    setTyped('');
    const opening = openLine !== l;
    setOpenLine(opening ? l : null);
    if (opening && l === 'note') setTimeout(() => noteRef.current?.focus(), 300);
  };
  const line = (l: LineName) => ({ state: lineState(l), onToggle: () => toggle(l) });
  const pickWhere = (p: HitRequest['place'] | null) => {
    if (!p) return;
    haptics.untap();
    Keyboard.dismiss();
    setPlace(p);
    setTyped('');
    setOpenLine(null);
  };

  return (
    <SheetFrame title="Your hours" closeSignal={closeSignal} onClose={close} onDismissed={done} error={error}
      foot={(
        <>
          <Submit label={!was ? 'Open my times' : 'Save changes'} onPress={() => { void save(); }} disabled={!!missing} busy={saving} waiting={missing ?? undefined}
            onWaiting={() => { const to: LineName = !place ? 'where' : badPrice || tooShort ? 'lengths' : 'day1'; if (openLine !== to) toggle(to); }} />
          <Fine>Anyone with your link can see your open times and the court, never who booked. Players pay you in person.</Fine>
        </>
      )}>
      <Line name="Where" big {...line('where')} title={place?.name ?? 'Where do you teach?'}>
        <CourtSearch pillOnly pillOnSurface home={home} nearby={courts} nearbyState={courtsState} chosen={null} onChoose={pickWhere} typed={typed} onType={setTyped} />
        {typed.trim() ? null : <WhereList rows={whereRows} chosen={place ? keyOf(place) : null} onPick={pickWhere} />}
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.allowed}>Some parks need a permit to teach. Check with yours first.</Text>
      </Line>
      <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.section}>Your week</Text>
      {zone ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.zone}>{zone}</Text> : null}
      <View>
        {WEEKDAYS_LONG.map((name, i) => {
          const day = i + 1;
          const at = `day${day}` as const;
          const stretches = ofDay(day);
          const change = (n: number, next: { from: number; to: number }) => putDay(day, stretches.map((h) => (h.id === n ? { ...h, ...next } : h)));
          const last = stretches[stretches.length - 1];
          return (
            <Row key={name} label={name} value={openLine === at ? 'Done' : stretches.length ? stretches.map(hoursWords).join(', ') : 'Off'} state={lineState(at)}
              onToggle={() => { if (openLine !== at && !stretches.length) putDay(day, lastSet.current); toggle(at); }}>
              <View style={styles.day}>
                <FoldList items={stretches} keyOf={(h) => String(h.id)} render={(h) => {
                  const n = h.id;
                  const froms = FROMS.includes(h.from) ? FROMS : [...FROMS, h.from].sort((a, b) => a - b);
                  const tos = [...new Set([...Array.from({ length: Math.floor((24 * 60 - h.from) / STEP) }, (_, k) => h.from + (k + 1) * STEP), h.to])].filter((t) => t > h.from && t <= 24 * 60).sort((a, b) => a - b);
                  return (
                    <View>
                      <View style={styles.wheels}>
                        <View pointerEvents="none" style={[styles.band, { backgroundColor: paleGreen() }]} />
                        <Wheel items={froms.map((m) => ({ key: String(m), label: clockAt(m) }))} index={Math.max(0, froms.indexOf(h.from))} label={`${name} from`}
                          onIndex={(k) => { const from = froms[k]; change(n, { from, to: Math.min(24 * 60, Math.max(from + STEP, h.to > from ? h.to : from + (h.to - h.from))) }); }} />
                        <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.to}>to</Text>
                        <Wheel key={h.from} items={tos.map((m) => ({ key: String(m), label: clockAt(m) }))} index={Math.max(0, tos.indexOf(h.to))} onIndex={(k) => change(n, { from: h.from, to: tos[k] })} label={`${name} to`} />
                      </View>
                      <Fold open={stretches.length > 1}><TextAction small tone="muted" label="Remove these hours" onPress={() => { haptics.untap(); putDay(day, stretches.filter((s) => s.id !== n)); }} style={styles.center} /></Fold>
                    </View>
                  );
                }} />
                <View style={styles.dayActions}>
                  {last && stretches.length < MOST_A_DAY && last.to <= 21 * 60 ? <TextAction small tone="brand" label="Add more hours" onPress={() => { haptics.untap(); putDay(day, [...stretches, { from: last.to + 60, to: Math.min(24 * 60, last.to + 180) }]); }} /> : <View />}
                  <TextAction small tone="muted" label={`Not on ${name}s`} onPress={() => { haptics.untap(); putDay(day, []); setOpenLine(null); }} />
                </View>
              </View>
            </Row>
          );
        })}
      </View>
      <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.section}>Lessons</Text>
      <View>
        <Row label="Length and price" value={openLine === 'lengths' ? 'Done' : offers.map((o) => (badPrice ? lengthWords(o.minutes) : offerWords({ minutes: o.minutes, price: cents(o.price) }))).join('\n')} {...line('lengths')}>
          {LENGTHS.map((m) => {
            const offer = offers.find((o) => o.minutes === m);
            return (
              <View key={m}>
                <Pressable accessibilityRole="checkbox" accessibilityLabel={lengthWords(m)} accessibilityState={{ checked: !!offer }} aria-checked={!!offer} onPress={() => toggleLength(m)} style={({ pressed }) => [styles.offerName, pressed && styles.dim]}>
                  <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.offerText, offer && styles.offerOn]}>{lengthWords(m)}</Text>
                  {offer ? <Ionicons name="checkmark" size={20} color={colors.brand} /> : null}
                </Pressable>
                <Fold open={!!offer}>
                  {SIZES.map((z) => (
                    <View key={z.key} style={styles.price}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.priceName, styles.grow]}>{z.words}</Text>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.priceName}>$</Text>
                      <View style={styles.priceBox}>
                        <Field well value={offer?.[z.key] ?? ''} selectTextOnFocus keyboardType="decimal-pad" placeholder={z.none} accessibilityLabel={`${lengthWords(m)}, ${z.words}: price in dollars. Empty: ${z.none}`}
                          onChangeText={(v) => setOffers((all) => all.map((o) => (o.minutes === m ? { ...o, [z.key]: v.replace(/[^0-9.]/g, '').slice(0, 7) } : o)))} />
                      </View>
                    </View>
                  ))}
                </Fold>
              </View>
            );
          })}
        </Row>
        <PickRow label="Book by" value={notice} onChange={(v) => { haptics.untap(); setNotice(v); }} options={noticeOptions} {...line('notice')} />
        <Row label="Note" value={openLine === 'note' ? 'Done' : note.trim() || 'Add'} {...line('note')}>
          <Field inputRef={noteRef} value={note} onChangeText={(v) => setNote(cutWords(v, 200))} maxLength={200} accessibilityLabel="Note for players" placeholder="What to bring, which court to find you on" multiline minHeight={76} />
        </Row>
        {was ? <Row label="Taking lessons" control={<Toggle haptic value={open} onChange={setOpen} accessibilityLabel="Taking lessons" />} /> : null}
      </View>
    </SheetFrame>
  );
}

const styleDefinitions = StyleSheet.create({
  section: { ...typography.heading, lineHeight: 20, color: colors.text, paddingTop: 24, paddingBottom: spacing.sm },
  allowed: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted, paddingTop: spacing.sm, paddingBottom: spacing.sm },
  zone: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted, paddingBottom: spacing.sm },
  day: { gap: spacing.sm },
  wheels: { flexDirection: 'row', alignItems: 'center', height: WHEEL_ROW * WHEEL_ROWS },
  band: { position: 'absolute', left: 0, right: 0, top: WHEEL_ROW * Math.floor(WHEEL_ROWS / 2), height: WHEEL_ROW, borderRadius: corner(12), backgroundColor: colors.surfaceAlt },
  to: { ...typography.body, color: colors.textMuted },
  center: { alignSelf: 'center' },
  // Their words start and end on the wheels' own edges.
  dayActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: spacing.md, marginHorizontal: -spacing.sm },
  offerName: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, minHeight: 48 },
  offerText: { ...typography.body, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.textMuted },
  offerOn: { ...font('500'), color: colors.text },
  price: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.sm },
  priceName: { ...typography.body, fontSize: 15, lineHeight: 20, color: colors.textMuted },
  grow: { flex: 1 },
  priceBox: { width: 104 },
  dim: { opacity: PRESS_DIM },
});
