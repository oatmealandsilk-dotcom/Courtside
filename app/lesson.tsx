import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { SheetFrame } from '@/components/hits/SheetFrame';
import { Row } from '@/components/hits/HitForm1';
import { InkButton, TextAction } from '@/components/plain/Plain';
import { Press } from '@/components/Press';
import type { Lesson } from '@/data/types';
import { askToReview } from '@/features/coaching/coachesFirst/page/reviewAsk';
import { firstOf } from '@/features/coaching/coachesFirst/words';
import { addToCalendar } from '@/features/lessons/calendar';
import { withWhom } from '@/features/lessons/LessonRow';
import { dayKey, dayLong, dayWords, priceWords, spanWords, started, zoneNote } from '@/features/lessons/times';
import { useMyLessons } from '@/features/lessons/useLessons';
import { useMessage } from '@/features/lessons/useMessage';
import { openCourt } from '@/features/players/courtLink';
import { useScopedConfirm } from '@/lib/confirm';
import { goBack, openOrReturn } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * One lesson, for its player and for its coach (migration 290): when, where, with whom, the note, and what there is to do:
 * message, calendar, cancel, and once it is over, a review. A notification about a lesson opens here.
 */
export default function LessonPage() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { currentUserId, coaches } = useApp();
  const loading = useStillLoading();
  const { lessons, failed } = useMyLessons();
  // Asked again as it opens: one booked a moment ago is not in the list held yet.
  const [waited, setWaited] = useState(false);
  useEffect(() => { const t = setTimeout(() => setWaited(true), 6000); return () => clearTimeout(t); }, []);
  const lesson = Array.isArray(lessons) ? lessons.find((l) => l.id === id) : undefined;
  // One the coach put in themselves goes when it is cancelled: it stays on the sheet while that folds away.
  const last = useRef<Lesson | undefined>(undefined);
  if (lesson) last.current = lesson;
  const gone = !last.current && !loading && (!currentUserId || failed || lessons === 'off' || (Array.isArray(lessons) && waited));
  useEffect(() => {
    if (!gone) return;
    goBack(coaches.some((c) => c.userId === currentUserId) ? '/coach-studio' : '/coaches');
    showToast(failed ? { title: 'Couldn’t load that lesson', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' } : { title: 'That lesson isn’t here anymore', icon: 'calendar-outline' });
  }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps
  return last.current ? <Sheet lesson={last.current} /> : null;
}

function Sheet({ lesson: l }: { lesson: Lesson }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, coachReviews, currentUserId: me, actions } = useApp();
  const ask = useScopedConfirm();
  const [closeSignal, setCloseSignal] = useState(0);
  const [busy, setBusy] = useState(false);
  // Where to go once the sheet is away.
  const after = useRef<(() => void) | null>(null);
  const close = (then?: () => void) => { after.current = then ?? null; setCloseSignal((n) => n + 1); };
  const { user, name } = withWhom(l, users);
  const first = user ? firstOf(user.name, name) : name;
  const { messaging, message } = useMessage(user, close);
  const held = l.yours && !l.playerId;
  const over = Date.parse(l.endsAt) <= Date.now();
  const off = !!l.cancelledBy;
  const day = dayKey(l.startsAt, l.tz);
  const { lat, lng } = l.place;
  const court = lat !== undefined && lng !== undefined ? { id: l.place.id, name: l.place.name, lat, lng } : null;
  const zone = zoneNote(l.tz);
  const canReview = over && !off && !l.yours && !coachReviews.some((r) => r.coachId === l.coachId && r.authorId === me);

  const cancel = () => ask({
    title: held ? 'Remove this lesson?' : 'Cancel this lesson?',
    message: held ? 'Players can book that time again.' : `${first} gets a notification, and the time opens up again.`,
    confirmLabel: held ? 'Remove' : 'Cancel lesson',
    cancelLabel: 'Keep it',
    destructive: true,
    onConfirm: async () => {
      setBusy(true);
      try {
        await actions.cancelLesson(l.id);
        haptics.commit();
        close(() => showToast({ title: held ? 'Lesson removed' : 'Lesson cancelled', body: held ? undefined : `${first} knows.`, icon: 'checkmark-circle-outline' }));
      } catch (e) { showToast({ title: e instanceof Error ? e.message : 'That didn’t go through.', icon: 'alert-circle-outline' }); } finally { setBusy(false); }
    },
  });
  const calendar = () => { void addToCalendar(l, held ? `Tennis lesson: ${name}` : `Tennis lesson with ${name}`).catch(() => showToast({ title: 'Couldn’t open a calendar', icon: 'alert-circle-outline' })); };
  const dismissed = () => { goBack(l.yours ? '/coach-studio' : '/coaches'); after.current?.(); };

  const actionsShown = off ? null : (
    <View style={styles.actions}>
      {canReview ? <InkButton style={styles.pill} label={`Review ${first}`} onPress={() => close(() => { askToReview(l.coachId); openOrReturn(`/coach/${l.coachId}`, (r) => r.name === 'coach/[id]' && (r.params as { id?: string } | undefined)?.id === l.coachId); })} /> : null}
      {!over ? <InkButton style={styles.pill} label="Add to calendar" onPress={calendar} /> : null}
      {held || !user ? null : <InkButton tone="quiet" style={styles.pill} label={`Message ${first}`} loading={messaging} onPress={() => { void message(); }} />}
      {over && !l.yours ? <InkButton tone="quiet" style={styles.pill} label="Book another" onPress={() => close(() => router.push(`/coach/${l.coachId}`))} /> : null}
      {started(l) && !held ? null : <TextAction tone="danger" label={held ? 'Remove lesson' : 'Cancel lesson'} loading={busy} onPress={cancel} style={styles.cancel} />}
    </View>
  );

  return (
    <SheetFrame title="Lesson" place={l.place} closeSignal={closeSignal} onClose={() => close()} onDismissed={dismissed}>
      {off ? <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.off}>{l.cancelledBy === 'courtside' ? 'This lesson is off' : (l.cancelledBy === 'coach') === l.yours ? 'You cancelled this lesson' : `${first} cancelled this lesson`}</Text> : null}
      <Text maxFontSizeMultiplier={TextScale.TITLE} accessibilityRole="header" style={[styles.when, off && styles.struck]}>{dayWords(day, l.tz)}, {spanWords(l.startsAt, l.endsAt, l.tz).replace(/ /g, '\u00a0')}</Text>
      {court ? (
        <Press accessibilityRole="link" accessibilityLabel={`${l.place.name}. See the court`} hitSlop={6} onPress={() => close(() => openCourt(court))} style={styles.placeHit}><Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.where}>{l.place.name}</Text></Press>
      ) : <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.where, styles.placeHit]}>{l.place.name}</Text>}
      {/\d/.test(dayWords(day, l.tz)) ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{dayLong(day)}</Text>}
      {zone ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{zone}</Text> : null}
      <View style={styles.rows}>
        <Row label={l.yours ? 'Player' : 'Coach'} control={user ? (
          <Press accessibilityRole="link" accessibilityLabel={`${name}. See their page`} hitSlop={10} onPress={() => close(() => router.push(l.yours ? `/user/${user.id}` : `/coach/${l.coachId}`))} style={styles.shrink}><Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={1} style={[styles.value, styles.link]}>{name}</Text></Press>
        ) : <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2} style={styles.value}>{name}</Text>} />
        {held ? <Row label="Added by" control={<Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.value}>You</Text>} />
          : <Row label="Price" control={<Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.value}>{l.price ? `${priceWords(l.price)}${l.people > 1 ? ' in all' : ''}, paid in person` : l.price === 0 ? 'Free' : l.yours ? 'None set' : 'Ask your coach'}</Text>} />}
        {l.people > 1 ? <Row label="Players" control={<Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.value}>{l.people === 2 ? 'Two, with a friend' : 'Group of 4'}</Text>} /> : null}
        {l.forChild ? <Row label="For" control={<Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.value}>{l.yours ? 'Their child' : 'My child'}</Text>} /> : null}
      </View>
      {l.note ? (
        <View style={styles.note}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.noteName}>{l.yours ? `Note from ${first}` : 'Your note'}</Text>
          <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.noteText}>{l.note}</Text>
        </View>
      ) : null}
      {actionsShown}
    </SheetFrame>
  );
}

const styleDefinitions = StyleSheet.create({
  off: { ...font('600'), fontSize: 16, lineHeight: 21, color: colors.danger, paddingTop: spacing.sm },
  when: { ...font('700'), fontSize: 28, lineHeight: 34, letterSpacing: -1.1, color: colors.text, paddingTop: spacing.sm },
  struck: { color: colors.textMuted, textDecorationLine: 'line-through' },
  placeHit: { alignSelf: 'flex-start', paddingTop: 4 },
  where: { ...typography.body, fontSize: 17, lineHeight: 23, letterSpacing: -0.3, color: colors.text },
  small: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted, paddingTop: 2 },
  rows: { marginTop: spacing.lg },
  shrink: { flexShrink: 1 },
  value: { ...typography.body, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.textMuted, flexShrink: 1, textAlign: 'right' },
  link: { color: colors.text },
  note: { gap: 2, paddingVertical: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  // As a row's own name and answer (HitForm1), one over the other: a note can be long.
  noteName: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text },
  noteText: { ...typography.body, fontSize: 17, lineHeight: 24, letterSpacing: -0.3, color: colors.textMuted },
  actions: { gap: spacing.sm, paddingTop: spacing.lg },
  // The court photo's sheets all end in the same round button.
  pill: { borderRadius: 28 },
  cancel: { alignSelf: 'center' },
});
