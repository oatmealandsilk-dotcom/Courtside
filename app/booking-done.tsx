import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Avatar, Button, Screen } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { goBack } from '@/lib/goBack';
import { goToTab } from '@/features/navigation/startTab';
import { money } from '@/lib/format';
import { dueText, turnaround } from '@/features/coaching/bookings';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, radius, spacing, typography } from '@/theme';
import { InkButton, PLAIN_CENTER_MEASURE, PlainActions, PlainPage, TextAction, plainText } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';

/** No boxes (features/noBoxes): the result in plain words at the left, no round mark, one ink button. */
const PLAIN = noBoxes(36);

/**
 * Where Stripe sends a player back after paying (and where the app goes
 * after a booking). It asks Stripe itself whether the payment went through,
 * a few times if Stripe is slow to say, then shows what happens next.
 */
export default function BookingDone() {
  const styles = useThemedStyles(styleDefinitions);
  const { request: requestId, paid, cancelled } = useLocalSearchParams<{ request?: string; paid?: string; cancelled?: string }>();
  const { coachingRequests, coaches, users, ready, actions } = useApp();
  // With no booking id to ask about, there is nothing to wait for.
  const [state, setState] = useState<'checking' | 'paid' | 'unpaid' | 'cancelled'>(cancelled === '1' ? 'cancelled' : paid === '1' ? 'paid' : requestId ? 'checking' : 'unpaid');
  const asked = useRef(false);

  useEffect(() => {
    if (!ready || asked.current || !requestId || cancelled === '1') return;
    asked.current = true;
    (async () => {
      // Stripe can take a moment to confirm; ask up to four times.
      for (let i = 0; i < 4; i++) {
        if (await actions.confirmBooking(String(requestId))) { setState('paid'); return; }
        await new Promise((r) => setTimeout(r, 1500));
      }
      setState(paid === '1' ? 'paid' : 'unpaid');
    })();
  }, [ready, requestId, cancelled, paid, actions]);

  const request = coachingRequests.find((r) => r.id === requestId);
  const coach = coaches.find((c) => c.id === request?.coachId);
  const coachUser = users.find((u) => u.id === coach?.userId);
  const service = coach?.services.find((s) => s.id === request?.serviceId);
  const first = coachUser?.name.split(' ')[0] ?? 'Your coach';
  // Back to a page already underneath, rather than stacking a second copy
  // of it (or of the whole tabs) on top.
  const toCoach = () => {
    if (!coach) return;
    if (router.canDismiss()) router.dismissTo(`/coach/${coach.id}`);
    else router.replace(`/coach/${coach.id}`);
  };
  const toCoaching = () => goToTab('/coaches');

  if (PLAIN) {
    // No boxes (owner, Nov 28: "36 new looks worse. optimzie again"): today's centred confirmation is the bar, so it
    // stays a single statement in the middle, finished in the plain look. One group at the page's optical middle
    // (PlainPage): the coach who has it (their face, with the tick) or, with no face to show, the tick alone; the
    // page's headline; what happens next; the booking's facts; then the way on in ink, the other way as words.
    const mark = state === 'paid' ? (
      coachUser ? (
        <View style={styles.plainFace}>
          {/* The coach's face opens their profile (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
          <FaceLink userId={coachUser.id} name={coachUser.name}><Avatar name={coachUser.name} seed={coachUser.avatarSeed} uri={coachUser.avatarUrl} size={64} /></FaceLink>
          <View style={styles.plainTick}><Ionicons name="checkmark" size={14} color={colors.brandInk} /></View>
        </View>
      ) : <View style={styles.mark}><Ionicons name="checkmark" size={30} color={colors.brandInk} /></View>
    ) : state === 'checking' ? <CourtSpinner size={32} /> : <View style={[styles.mark, styles.markQuiet]}><Ionicons name="close" size={28} color={colors.textMuted} /></View>;
    return (
      <Screen title="Booking" compactTitle onBack={() => (coach ? toCoach() : goBack('/coaches'))} fill>
        <PlainPage center groupStyle={styles.plainGroup}>
          {mark}
          {state === 'checking' ? (
            <>
              <Text accessibilityRole="header" style={styles.plainTitle}>Checking your payment</Text>
              <Text style={styles.plainLead}>This takes a second or two.</Text>
            </>
          ) : state === 'paid' ? (
            <>
              <Text accessibilityRole="header" style={styles.plainTitle}>Booked</Text>
              <Text style={styles.plainLead}>
                {first} has your request{request?.dueAt ? ` and will answer by ${dueText(request.dueAt)}` : service ? ` and will answer within ${turnaround(service.turnaroundHours)}` : ''}. You will get a notification when it is in.
              </Text>
              {service ? <Text style={styles.plainService}>{service.title}</Text> : null}
              {request?.priceCents ? <Text style={styles.plainFine}>Paid {money(request.priceCents)}. If {first} has not answered in time, you can have it back.</Text> : null}
              <PlainActions align="center" style={styles.plainActions}>
                {request ? <InkButton label="See your booking" onPress={() => router.replace(`/coach-request/${request.id}`)} /> : null}
                {request ? <TextAction label="Back to Coaching" onPress={toCoaching} /> : <InkButton label="Back to Coaching" onPress={toCoaching} />}
              </PlainActions>
            </>
          ) : (
            <>
              <Text accessibilityRole="header" style={styles.plainTitle}>{state === 'cancelled' ? 'Payment cancelled' : 'Not paid yet'}</Text>
              <Text style={styles.plainLead}>
                {state === 'cancelled'
                  ? 'Nothing was charged. You can book again whenever you like.'
                  : 'Stripe has not confirmed a payment for this booking. If your card was charged, the booking will show up under Coaching within a few minutes. If it doesn’t, write to support@courtsidebase.com.'}
              </Text>
              <PlainActions align="center" style={styles.plainActions}>
                {coach ? <InkButton label={`Back to ${first}`} onPress={toCoach} /> : null}
                {coach ? <TextAction label="Back to Coaching" onPress={toCoaching} /> : <InkButton label="Back to Coaching" onPress={toCoaching} />}
              </PlainActions>
            </>
          )}
        </PlainPage>
      </Screen>
    );
  }

  return (
    <Screen title="Booking" compactTitle onBack={() => (coach ? toCoach() : goBack('/coaches'))}>
      <View style={styles.body}>
        {state === 'checking' ? (
          <>
            <CourtSpinner size={32} />
            <Text style={styles.title}>Checking your payment</Text>
            <Text style={styles.lead}>This takes a second or two.</Text>
          </>
        ) : state === 'paid' ? (
          <>
            <View style={styles.mark}><Ionicons name="checkmark" size={30} color={colors.brandInk} /></View>
            <Text style={styles.title}>Booked</Text>
            <Text style={styles.lead}>
              {first} has your request{request?.dueAt ? ` and will answer by ${dueText(request.dueAt)}` : service ? ` and will answer within ${turnaround(service.turnaroundHours)}` : ''}. You will get a notification when it is in.
            </Text>
            {service ? <Text style={styles.service}>{service.title}</Text> : null}
            {request?.priceCents ? <Text style={styles.fine}>Paid {money(request.priceCents)}. If {first} has not answered in time, you can have it back.</Text> : null}
            <View style={styles.actions}>
              {request ? <Button label="See your booking" onPress={() => router.replace(`/coach-request/${request.id}`)} full /> : null}
              <Button label="Back to Coaching" variant="secondary" onPress={toCoaching} full />
            </View>
          </>
        ) : (
          <>
            <View style={[styles.mark, styles.markQuiet]}><Ionicons name="close" size={28} color={colors.textMuted} /></View>
            <Text style={styles.title}>{state === 'cancelled' ? 'Payment cancelled' : 'Not paid yet'}</Text>
            <Text style={styles.lead}>
              {state === 'cancelled'
                ? 'Nothing was charged. You can book again whenever you like.'
                : 'Stripe has not confirmed a payment for this booking. If your card was charged, the booking will show up under Coaching within a few minutes. If it doesn’t, write to support@courtsidebase.com.'}
            </Text>
            <View style={styles.actions}>
              {coach ? <Button label={`Back to ${first}`} onPress={toCoach} full /> : null}
              <Button label="Back to Coaching" variant="secondary" onPress={toCoaching} full />
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  body: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xxl, paddingHorizontal: spacing.md },
  mark: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  markQuiet: { backgroundColor: colors.surfaceAlt },
  title: { ...typography.display, color: colors.text, textAlign: 'center' },
  lead: { ...typography.body, color: colors.textMuted, textAlign: 'center', lineHeight: 22, maxWidth: 380 },
  service: { ...typography.smallStrong, color: colors.text, textAlign: 'center' },
  fine: { ...typography.small, color: colors.textFaint, textAlign: 'center', lineHeight: 19, maxWidth: 360 },
  // No boxes: one centred group. The mark, 16 to the headline, 8 to its line, 12 to the facts, 24 to the answers.
  plainGroup: { paddingHorizontal: spacing.md },
  plainFace: { width: 64, height: 64 },
  plainTick: { position: 'absolute', right: -spacing.xs, bottom: -spacing.xs, width: spacing.xl, height: spacing.xl, borderRadius: radius.pill, backgroundColor: colors.brand, borderWidth: 2, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  plainTitle: { ...plainText.titleXl, textAlign: 'center', marginTop: spacing.lg },
  plainLead: { ...plainText.bodyLg, textAlign: 'center', maxWidth: PLAIN_CENTER_MEASURE },
  plainService: { ...typography.smallStrong, color: colors.text, textAlign: 'center', marginTop: spacing.md },
  plainFine: { ...plainText.fine, textAlign: 'center', maxWidth: PLAIN_CENTER_MEASURE },
  plainActions: { marginTop: spacing.xl },
  actions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.lg, maxWidth: 420, width: '100%', marginHorizontal: 'auto' },
});
