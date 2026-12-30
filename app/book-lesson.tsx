import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, StyleSheet, Text, View, type TextInput } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import Reanimated, { FadeIn } from 'react-native-reanimated';

import { PickRow, Row, type LineState } from '@/components/hits/HitForm1';
import { SheetFrame } from '@/components/hits/SheetFrame';
import { TextAction } from '@/components/plain/Plain';
import { Fine, Submit } from '@/components/sheet/SheetForm';
import { Field, Toggle } from '@/components/ui';
import { Fold } from '@/components/ui/Fold';
import type { Coach, Lesson, LessonOffer, LessonPage, LessonPeople } from '@/data/types';
import { firstOf } from '@/features/coaching/coachesFirst/words';
import { addToCalendar } from '@/features/lessons/calendar';
import { LessonBooked } from '@/features/lessons/LessonBooked';
import { PEOPLE_WORDS, dayKey, dayLong, dayWords, priceEach, priceWords, sizesOf, spanWords, totalFor, zoneNote } from '@/features/lessons/times';
import { useLessonPage } from '@/features/lessons/useLessons';
import { useMessage } from '@/features/lessons/useMessage';
import { goBack } from '@/lib/goBack';
import { cutWords } from '@/lib/cutWords';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * A free time, said back before it is booked (migration 290): when, where, how much and to whom it is paid. Booked at
 * once; the coach hears of it. A parent books for their child here, with no name or age asked.
 */
export default function BookLesson() {
  const { coach: coachId, start, minutes } = useLocalSearchParams<{ coach?: string; start?: string; minutes?: string }>();
  const { coaches, currentUserId } = useApp();
  const loading = useStillLoading();
  const coach = coaches.find((c) => c.id === coachId);
  const { page, failed } = useLessonPage(coachId);
  // As it was when the sheet opened: a refresh never takes the time out from under the words.
  const opened = useRef<LessonPage | null>(null);
  if (page && !opened.current) opened.current = page;
  const offer = opened.current?.offers.find((o) => String(o.minutes) === minutes);
  const ok = !!coach && !!offer && !!start && Number.isFinite(Date.parse(start)) && coach.userId !== currentUserId;
  const gone = !ok && !loading && (!currentUserId || !coach || failed || page !== undefined);
  useEffect(() => { if (gone) goBack(coachId ? `/coach/${coachId}` : '/coaches'); }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps
  return ok ? <Sheet coach={coach} page={opened.current!} start={start} offer={offer} /> : null;
}

function Sheet({ coach, page, start, offer }: { coach: Coach; page: LessonPage; start: string; offer: LessonOffer }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, currentUser, actions } = useApp();
  const { minutes } = offer;
  const sizes = sizesOf(offer);
  const [people, setPeople] = useState<LessonPeople>(1);
  const price = totalFor(offer, people);
  const user = users.find((u) => u.id === coach.userId);
  const first = firstOf(user?.name, 'your coach');
  const [closeSignal, setCloseSignal] = useState(0);
  // Where to go once the sheet is away.
  const after = useRef<(() => void) | null>(null);
  const close = (then?: () => void) => { after.current = then ?? null; setCloseSignal((n) => n + 1); };
  const { messaging, message } = useMessage(user, close);
  const [child, setChild] = useState(false);
  const [note, setNote] = useState('');
  const [openLine, setOpenLine] = useState<'who' | 'note' | null>(null);
  const noteOpen = openLine === 'note';
  const toggle = (l: 'who' | 'note') => { haptics.untap(); Keyboard.dismiss(); setOpenLine((o) => (o === l ? null : l)); };
  const noteRef = useRef<TextInput>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // It went through: the sheet says so in place, with what to do next.
  const [booked, setBooked] = useState<Lesson | null>(null);
  const end = new Date(Date.parse(start) + minutes * 60_000).toISOString();
  const day = dayKey(start, page.tz);
  const words = dayWords(day, page.tz);
  const zone = zoneNote(page.tz);
  const state = (l: 'who' | 'note'): LineState => (openLine === l ? 'open' : openLine ? 'small' : 'rest');

  const book = async () => {
    if (busy || booked) return;
    Keyboard.dismiss();
    setBusy(true);
    setError('');
    try {
      const id = await actions.bookLesson(coach.id, start, minutes, people, price, page.place.name, child, note.trim());
      haptics.commit();
      setOpenLine(null);
      setBooked({ id, coachId: coach.id, coachUserId: coach.userId, playerId: currentUser?.id ?? null, heldFor: null, startsAt: start, endsAt: end, tz: page.tz, people, price, place: page.place, forChild: child, note: note.trim() || null, cancelledBy: null, yours: false });
    } catch (e) { setError(e instanceof Error ? e.message : 'That didn’t go through.'); } finally { setBusy(false); }
  };
  const done = () => { goBack(`/coach/${coach.id}`); after.current?.(); };
  // Reminders are phone alerts (remind_lessons), so none on the website, nor for a lesson about to come round.
  const reminded = Platform.OS !== 'web' && Date.parse(start) - Date.now() > 26 * 3_600_000;
  const calendar = () => { if (booked) void addToCalendar(booked, `Tennis lesson with ${user?.name ?? 'your coach'}`).catch(() => showToast({ title: 'Couldn’t open a calendar', icon: 'alert-circle-outline' })); };

  return (
    <SheetFrame title={`Book a lesson with ${first}`} place={page.place} closeSignal={closeSignal} onClose={() => close()} onDismissed={done} error={error}
      foot={(
        <>
          <Submit radius={28} label={booked ? 'Add to calendar' : 'Book lesson'} busyLabel="Booking…" onPress={() => { if (booked) calendar(); else void book(); }} busy={busy} />
          {/* The line under it gives its place to Message, so the button never moves under the finger that just pressed it. */}
          <View>
            <Reanimated.View accessibilityElementsHidden={!!booked} importantForAccessibility={booked ? 'no-hide-descendants' : 'auto'} aria-hidden={!!booked} style={[{ opacity: booked ? 0 : 1 }, FADE]}><Fine>{first} sees your name and note. You can cancel until it starts.</Fine></Reanimated.View>
            {booked && user ? <Reanimated.View entering={FadeIn.duration(240)} style={styles.message}><TextAction label={`Message ${first}`} loading={messaging} onPress={() => { void message(); }} /></Reanimated.View> : null}
          </View>
        </>
      )}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} accessibilityRole="header" style={styles.when}>{words}, {spanWords(start, end, page.tz).replace(/ /g, '\u00a0')}</Text>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.where}>{page.place.name}</Text>
      {words === 'Today' || words === 'Tomorrow' || !/\d/.test(words) ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{dayLong(day)}</Text> : null}
      {zone ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{zone}</Text> : null}
      <Fold open={!booked} closeDuration={180}>
        <View style={styles.rows}>
          <Row label="Coach" control={<Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={1} style={styles.value}>{user?.name ?? 'Coach'}</Text>} />
          {sizes.length > 1 ? (
            <PickRow label="Players" value={String(people)} onChange={(v) => { haptics.untap(); setPeople(Number(v) as LessonPeople); }} state={state('who')} onToggle={() => toggle('who')}
              options={sizes.map((n) => ({ value: String(n), words: n === 1 ? PEOPLE_WORDS[1] : `${PEOPLE_WORDS[n]}, ${priceEach(n === 2 ? offer.duo! : offer.group!)}` }))} />
          ) : null}
          <Row label="Price" control={<Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.value}>{price ? `${priceWords(price)}${people > 1 ? ' in all' : ''}, paid in person` : priceWords(price)}</Text>} />
          <Row label="For my child" control={<Toggle tint={colors.text} haptic value={child} onChange={setChild} accessibilityLabel="For my child" />} />
          <Row label="Note" value={noteOpen ? 'Done' : note.trim() || 'Add'} state={state('note')} onToggle={() => { toggle('note'); if (!noteOpen) setTimeout(() => noteRef.current?.focus(), 300); }}>
            <Field inputRef={noteRef} value={note} onChangeText={(v) => setNote(cutWords(v, 280))} maxLength={280} accessibilityLabel={`Note for ${first}`} placeholder="Your level, what you want to work on" multiline minHeight={76} />
          </Row>
        </View>
      </Fold>
      <Fold open={!!booked}><LessonBooked line={reminded ? `${first} knows. You’ll get a reminder before it.` : `${first} knows. Add it to your calendar so you don’t forget.`} me={currentUser} coach={user} /></Fold>
    </SheetFrame>
  );
}

const FADE = { transitionProperty: 'opacity' as const, transitionDuration: 140, transitionTimingFunction: 'ease-out' as const };

const styleDefinitions = StyleSheet.create({
  when: { ...font('700'), fontSize: 28, lineHeight: 34, letterSpacing: -1.1, color: colors.text, paddingTop: spacing.sm },
  where: { ...typography.body, fontSize: 17, lineHeight: 23, letterSpacing: -0.3, color: colors.text, paddingTop: 4 },
  small: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted, paddingTop: 2 },
  rows: { marginTop: spacing.lg },
  message: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  value: { ...typography.body, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.textMuted, flexShrink: 1, textAlign: 'right' },
});
