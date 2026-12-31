import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, type ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { TAB_WORD } from '@/features/events/switch';
import { CourtSpinner } from '@/components/CourtSpinner';
import { InkButton, PlainPage } from '@/components/plain/Plain';
import { Press } from '@/components/Press';
import { Bone, Breathing } from '@/components/Skeleton';
import { Avatar, Button, EmptyState, Screen } from '@/components/ui';
import type { Coach } from '@/data/types';
import { usePaidBooking } from '@/features/coaching/bookings';
import { applyWords } from '@/features/coaching/coachesFirst/model';
import { Note } from '@/features/coaching/coachesFirst/Parts';
import { openBookingCount, studioSetup, waitingQuestionCount } from '@/features/coaching/studioSummary';
import { useNewQuestions } from '@/features/coaching/useNewQuestions';
import { useStudioReach } from '@/features/coaching/useStudio';
import { Band, BandHead, BigFigure, WayRow } from '@/features/lessons/look';
import { StudioWeek } from '@/features/lessons/StudioWeek';
import { useMyLessons } from '@/features/lessons/useLessons';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { goBack } from '@/lib/goBack';
import { show as showToast } from '@/lib/toast';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography, withAlpha } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * A coach's own studio, one page with no tabs (Dec 30, 2026, owner's pick "Your week"): the next lesson, the week and the
 * day's list (StudioWeek), and a row each for what waits and for the setup. Until the lesson hours are set it is the few
 * steps to being booked, the next one on the button. Questions, bookings and the page's own words open from here.
 */
export default function CoachStudio() {
  const styles = useThemedStyles(styleDefinitions);
  const { stripe } = useLocalSearchParams<{ stripe?: string }>();
  const { coaches, coachApplications, currentUserId, currentUser, lessonSetup, actions, error: loadError } = useApp();
  // Opened cold (a link): wait for the account before pitching the application.
  const loading = useStillLoading() && !loadError;
  const coach = coaches.find((c) => c.userId === currentUserId);
  const scrollRef = useRef<ScrollView | null>(null);
  useNewQuestions(!!coach);
  // Back from Stripe's payout setup: payouts are on the page's own form.
  useEffect(() => { if (stripe) router.replace({ pathname: '/coach-page', params: { stripe } }); }, [stripe]);
  // Pulling down brings new lessons, questions and bookings.
  const refresh = isDesktopBrowser() ? undefined : actions.refresh;

  if (!coach) {
    // Already applied: never "Apply to coach" again while someone is reading the application.
    const applied = ['Received', 'In review'].includes(applyWords(coachApplications, currentUserId).link);
    return (
      // The same scroller as the studio below: this page can draw first, before the coach has loaded, and the scroller is kept.
      <Screen title="Coach studio" compactTitle onBack={() => goBack('/coaches')} scrollRef={scrollRef} onRefresh={refresh} fill={noBoxes(45) && !loading}>
        {loading ? <View style={styles.wait}><CourtSpinner size={28} /></View> : noBoxes(45) ? (
          // No boxes (owner, Nov 28: "optimize 45 again"): one statement, centred at the page's optical
          // middle (PlainPage), the way on under the words in ink, not a slab at the foot of a half-empty page.
          <PlainPage center>
            {applied
              ? <EmptyState spot={45} page icon="ribbon-outline" title="We have your application" body="Every coach on CourtSide is checked by hand. Once you are approved your studio opens here." action={{ label: 'See your application', onPress: () => router.push('/coach-apply?from=app') }} />
              : <EmptyState spot={45} page icon="ribbon-outline" title="For approved coaches" body="Coaches on CourtSide are checked by hand. Apply, and once you are approved your studio opens here." action={!currentUser?.isCoach ? { label: 'Apply to coach', onPress: () => router.push('/coach-apply?from=app') } : undefined} />}
          </PlainPage>
        ) : (
          <>
            <EmptyState spot={45} icon="ribbon-outline" title="For approved coaches" body="Coaches on CourtSide are checked by hand. Apply, and once you are approved your studio opens here." />
            {!currentUser?.isCoach ? <Button label="Apply to coach" onPress={() => router.push('/coach-apply?from=app')} full /> : null}
          </>
        )}
      </Screen>
    );
  }

  return (
    <Screen
      title="Coach studio"
      compactTitle
      onBack={() => goBack('/coaches')}
      scrollRef={scrollRef}
      onRefresh={refresh}
      right={currentUser ? (
        // Your own face: your page, as players see it.
        <Press accessibilityRole="link" accessibilityLabel="Your page, as players see it" onPress={() => router.push(`/coach/${coach.id}`)} hitSlop={6}>
          <View aria-hidden><Avatar name={currentUser.name} seed={currentUser.avatarSeed} uri={currentUser.avatarUrl} size={36} /></View>
        </Press>
      ) : undefined}
    >
      <Studio coach={coach} />
    </Screen>
  );
}

function Studio({ coach }: { coach: Coach }) {
  const styles = useThemedStyles(styleDefinitions);
  const { lessonSetup, coachingRequests, coachQuestions, currentUserId } = useApp();
  const paid = usePaidBooking();
  const reach = useStudioReach(coach);
  const { lessons, failed, again } = useMyLessons(true);
  const setup = studioSetup(coach, reach);

  const questions = waitingQuestionCount(coachQuestions, currentUserId);
  const bookings = openBookingCount(coach, coachingRequests, currentUserId);
  // Paid bookings aren't open yet (Oct 3): their row shows only once there is one.
  const booked = paid || coachingRequests.some((r) => r.coachId === coach.id);
  const waiting = (
    <View style={styles.waiting}>
      {booked ? <WayRow title="Bookings" line={bookings ? `${bookings} ${bookings === 1 ? 'player is' : 'players are'} waiting` : 'Nobody is waiting'} onPress={() => router.push('/coach-bookings')} /> : null}
      <WayRow last title="Questions" line={questions ? `${questions} ${questions === 1 ? 'player is' : 'players are'} waiting for an answer` : 'Nobody is waiting'} onPress={() => router.push('/coach-inbox')} />
    </View>
  );

  // What isn't about lessons is still there.
  if (failed) {
    return (
      <View>
        <Note title="Couldn’t load your lessons" line="Check your connection and try again." action={{ label: 'Try again', onPress: again }} />
        {waiting}
        <WayRow last title="Your page" line="What players read before they book you" onPress={() => router.push('/coach-page')} />
      </View>
    );
  }
  if (!lessons) return <Waiting />;
  if (lessons !== 'off' && lessonSetup) return <StudioWeek key={coach.id} coach={coach} setup={lessonSetup} lessons={lessons} canList={setup.page} waiting={waiting} />;
  return <Start coach={coach} setup={setup} lessonsOn={lessons !== 'off'} questions={questions} waiting={waiting} />;
}

/** Before the hours are set: how far along it is, the steps, and the next one on the button. */
function Start({ coach, setup, lessonsOn, questions, waiting }: { coach: Coach; setup: ReturnType<typeof studioSetup>; lessonsOn: boolean; questions: number; waiting: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  const [listing, setListing] = useState(false);
  const list = async () => {
    setListing(true);
    try { await actions.saveCoachListing({ listed: true }); showToast({ title: 'Players can find you', icon: 'checkmark-circle-outline' }); }
    catch (e) { showToast({ title: e instanceof Error ? e.message : 'That didn’t go through.', icon: 'alert-circle-outline' }); } finally { setListing(false); }
  };
  const steps: { key: string; done: boolean; title: string; line: string; button: string; go: () => void }[] = [
    { key: 'page', done: setup.page, title: 'Your page', line: 'A headline and what you coach', button: 'Write your page', go: () => router.push('/coach-page') },
    ...(lessonsOn ? [{ key: 'hours', done: setup.lessons, title: 'Your hours', line: 'Where, when and how much', button: 'Set your hours', go: () => router.push('/lesson-hours') }] : []),
    { key: 'listed', done: setup.listed, title: 'Let players find you', line: setup.page ? `Shows you on the ${TAB_WORD} tab` : 'After your page is written', button: 'Let players find you', go: () => { if (setup.page) void list(); else router.push('/coach-page'); } },
  ];
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  return (
    <View>
      <Band>
        <BandHead title={next ? 'Get ready for players' : 'Questions'} />
        {next ? <BigFigure figure={`${done} of ${steps.length}`} after="done" /> : <BigFigure figure={questions ? String(questions) : 'All answered'} after={questions ? 'waiting for an answer' : undefined} />}
        {next ? <View style={styles.bits}>{steps.map((s, i) => <View key={s.key} style={[styles.bit, { backgroundColor: i < done ? colors.brand : withAlpha(colors.brand, 0.18) }]} />)}</View> : null}
      </Band>
      {next ? steps.map((s, i) => (
        <Press key={s.key} accessibilityRole="button" accessibilityLabel={`${s.title}: ${s.done ? 'done' : 'to do'}. ${s.line}`} onPress={s.go} disabled={s.key === 'listed' && s.done} style={[styles.step, i === steps.length - 1 && styles.stepLast]}>
          <View style={[styles.mark, s.done ? styles.markDone : s === next && styles.markNext]}>
            {s.done ? <Ionicons name="checkmark" size={16} color={colors.brandInk} /> : <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.markNumber, s === next && styles.markNumberNext]}>{i + 1}</Text>}
          </View>
          <View style={styles.words}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>{s.title}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{s.line}</Text>
          </View>
          {s.key === 'listed' ? null : <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />}
        </Press>
      )) : null}
      {next ? <InkButton tone="brand" label={next.button} loading={listing} onPress={next.go} style={styles.go} /> : null}
      {waiting}
      {next ? null : <WayRow last title="Your page" line="What players read about you" onPress={() => router.push('/coach-page')} />}
    </View>
  );
}

/** The studio's places while the lessons are on their way. */
function Waiting() {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Breathing>
      <View accessibilityRole="progressbar" accessibilityLabel="Loading" style={styles.places}>
        <Bone w={96} h={14} /><Bone w={150} h={34} /><Bone w="62%" h={13} />
        <View style={styles.placeRow}>{[0, 1, 2].map((i) => <View key={i} style={styles.placeThird}><Bone w={40} h={18} /><Bone w={56} h={10} /></View>)}</View>
        <View style={styles.placeRow}>{[52, 0, 84, 30, 52, 30, 0].map((h, i) => <View key={i} style={styles.placeBar}><Bone h={Math.max(3, h)} r={6} /></View>)}</View>
        {[0, 1].map((i) => <View key={i} style={styles.placeLine}><Bone w={42} h={42} r={21} /><View style={styles.placeWords}><Bone w="50%" h={13} /><Bone w="34%" h={11} /></View></View>)}
      </View>
    </Breathing>
  );
}

const styleDefinitions = StyleSheet.create({
  wait: { paddingVertical: 60, alignItems: 'center' },
  waiting: { marginTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  bits: { flexDirection: 'row', gap: 4, marginTop: 12 },
  bit: { flex: 1, height: 4, borderRadius: 2 },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 66, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  stepLast: { borderBottomWidth: 0 },
  mark: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  markDone: { backgroundColor: colors.brand, borderColor: colors.brand },
  markNext: { borderColor: colors.brand },
  markNumber: { ...font('600'), fontSize: 14, lineHeight: 18, color: colors.textMuted },
  markNumberNext: { color: colors.brand },
  words: { flex: 1, minWidth: 0, gap: 1 },
  name: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  small: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  go: { alignSelf: 'stretch', marginTop: spacing.md, marginBottom: spacing.sm },
  places: { gap: spacing.md, paddingTop: spacing.sm },
  placeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
  placeThird: { flex: 1, gap: 6 },
  placeBar: { flex: 1 },
  placeLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  placeWords: { flex: 1, gap: 8 },
});
