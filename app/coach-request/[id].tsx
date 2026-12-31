import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { CourtSpinner } from '@/components/CourtSpinner';
import { StillComing } from '@/components/StillComing';
import { TipComposer } from '@/components/TipComposer';
import { Avatar, Button, EmptyState, Screen } from '@/components/ui';
import { confirm } from '@/lib/confirm';
import { goBack, openOrReturn } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';
import { useStillLoading } from '@/lib/useStillLoading';
import { askToReview } from '@/features/coaching/coachesFirst/page/reviewAsk';
import { money, relativeAgo, relativeTime } from '@/lib/format';
import { dueText, isOpen, isOverdue, KIND_LABEL, statusLabel } from '@/features/coaching/bookings';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography, buttonShape } from '@/theme';
import { corner } from '@/theme/look';
import { withWebReach } from '@/components/WebHitSlop';

/**
 * One booking, seen by both sides. The player sees their question, where it
 * stands, and the answer when it comes (or a refund, if it comes too late).
 * The coach sees the same question, the video, and writes the answer here.
 */
export default function Booking() {
  const styles = useThemedStyles(styleDefinitions);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { coachingRequests, coaches, users, coachReviews, currentUserId, currentUser, actions } = useApp();
  // 'gone' only when the bookings were read without it; 'failed' when they could not be, with Try again.
  const [looked, setLooked] = useState<'gone' | 'failed' | null>(null);
  const coming = useStillLoading();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const request = coachingRequests.find((r) => r.id === id);
  // Opened from a notification before the app had it: fetch once.
  useEffect(() => {
    if (coming || request || looked) return;
    void actions.refreshCoaching().catch(() => false).then((read) => setLooked(read ? 'gone' : 'failed'));
  }, [coming, request, looked, actions]);

  const coach = coaches.find((c) => c.id === request?.coachId);
  const asCoach = !!request && (request.coachUserId === currentUserId || coach?.userId === currentUserId);
  // The coach opening a new booking marks it as being looked at.
  const started = useRef(false);
  useEffect(() => {
    if (!request || !asCoach || started.current || request.status !== 'submitted') return;
    started.current = true;
    actions.startBooking(request.id);
  }, [request, asCoach, actions]);

  if (!request) {
    return (
      <Screen title="Booking" compactTitle onBack={() => goBack('/coaches')}>
        {coming ? <StillComing />
          : looked === 'failed' ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load this" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => setLooked(null) }} />
          : !looked ? <View style={styles.wait}><CourtSpinner size={28} /></View> : <EmptyState icon="alert-circle-outline" title="Booking not found" body="It may have been cancelled before it was paid for." action={wayOn.toCoaching} />}
      </Screen>
    );
  }

  const service = coach?.services.find((s) => s.id === request.serviceId);
  const other = users.find((u) => u.id === (asCoach ? request.userId : coach?.userId));
  const otherFirst = other?.name.split(' ')[0] ?? (asCoach ? 'The player' : 'Your coach');
  const overdue = isOverdue(request);
  const open = isOpen(request);
  // Support: an admin (not the coach or the player) can refund any paid booking, answered ones included.
  const asSupport = !!currentUser?.isAdmin && !asCoach && request.userId !== currentUserId && !!request.paidAt && !request.refundedAt;

  const refund = () => {
    confirm({
      title: asSupport ? 'Refund this booking?' : asCoach ? 'Decline and refund?' : 'Get your money back?',
      message: asSupport ? 'The player gets the full price back, the coach’s share is taken back from them, and the booking closes. This can’t be undone.'
        : asCoach ? `${otherFirst} gets the full price back and the booking closes.` : 'The full price goes back to your card and the booking closes.',
      confirmLabel: asCoach ? 'Decline' : 'Refund',
      // The coach turning a booking down is red; a player getting their money back is not.
      destructive: asCoach || asSupport,
      onConfirm: async () => {
        setBusy(true);
        setError('');
        try { await actions.refundBooking(request.id); } catch (e) { setError(e instanceof Error ? e.message : 'That did not go through.'); } finally { setBusy(false); }
      },
    });
  };
  const watch = () => {
    if (!request.videoUrl) return;
    if (Platform.OS === 'web') window.open(request.videoUrl, '_blank', 'noopener');
    else void WebBrowser.openBrowserAsync(request.videoUrl);
  };

  return (
    <Screen title={service?.title ?? 'Booking'} compactTitle onBack={() => goBack(asCoach ? '/coach-bookings' : '/coaches')}>
      <Press accessibilityRole="link" disabled={!other} onPress={() => other && router.push(asCoach ? `/user/${other.id}` : `/coach/${coach?.id}`)} style={styles.who}>
        <Avatar name={other?.name ?? '?'} seed={other?.avatarSeed ?? request.id} uri={other?.avatarUrl} size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.whoName}>{asCoach ? `From ${other?.name ?? 'a player'}` : `With ${other?.name ?? 'your coach'}`}</Text>
          <Text style={styles.meta}>
            {service ? `${KIND_LABEL[service.kind]} · ` : ''}{request.priceCents ? `${money(request.priceCents)} · ` : ''}booked {relativeAgo(request.paidAt ?? request.createdAt)}
          </Text>
        </View>
        <View style={[styles.pill, request.status === 'answered' && styles.pillDone, overdue && styles.pillLate]}>
          <Text style={[styles.pillText, request.status === 'answered' && styles.pillTextDone]}>{overdue ? 'Late' : statusLabel(request, asCoach)}</Text>
        </View>
      </Press>
      {open && request.dueAt ? <Text style={[styles.due, overdue && { color: colors.danger }]}>{overdue ? `Was due ${dueText(request.dueAt)}` : `Answer due ${dueText(request.dueAt)}`}</Text> : null}

      <Text style={styles.label}>{asCoach ? 'Their question' : 'Your question'}</Text>
      <View style={styles.card}>
        <Text style={styles.body}>{request.question}</Text>
        {request.videoUrl ? (
          <Press accessibilityRole="button" onPress={watch} style={styles.video}>
            <Ionicons name="play-circle" size={22} color={colors.brand} />
            <Text style={styles.videoText}>Watch the video</Text>
          </Press>
        ) : request.videoLabel ? <Text style={styles.meta}>{request.videoLabel}</Text> : null}
      </View>

      <Text style={styles.label}>{asCoach ? 'Your answer' : 'The answer'}</Text>
      {request.response ? (
        <View style={[styles.card, styles.answer]}>
          <Text style={styles.body}>{request.response}</Text>
          {request.respondedAt ? <Text style={styles.meta}>{relativeTime(request.respondedAt)}</Text> : null}
        </View>
      ) : request.status === 'declined' || request.status === 'refunded' ? (
        <>
          <Text style={styles.note}>{request.status === 'declined' ? `${asCoach ? 'You' : otherFirst} declined this one. ` : 'This one was not answered in time. '}The full price went back{asCoach ? ' to the player' : ' to your card'}.</Text>
          {/* Closed: a way on to another coach, not only the news. */}
          {asCoach || request.userId !== currentUserId ? null : <Button {...wayOn.toCoaching} variant="secondary" full style={styles.next} />}
        </>
      ) : asCoach ? (
        <View style={{ gap: spacing.md }}>
          {/* "Your answer" sits right above, so the box starts empty (an empty string, not left out, which would bring back the tips wording). */}
          <TipComposer
            placeholder=""
            accessibilityLabel="Your answer"
            maxLength={8000}
            onSubmit={(text) => actions.answerBooking(request.id, text)}
          />
          <Press reach={false} accessibilityRole="button" onPress={refund} disabled={busy} hitSlop={6} style={styles.quiet}>
            {withWebReach(<Text style={styles.quietText}>Cannot take this one? Decline and refund</Text>, 6)}
          </Press>
        </View>
      ) : request.status === 'awaiting-payment' ? (
        <>
          <Text style={styles.note}>This booking was never paid for, so it has not gone to {otherFirst}.</Text>
          {coach && request.userId === currentUserId ? <Button label={`Go to ${otherFirst}’s page`} variant="secondary" onPress={() => toCoach(coach.id)} full style={styles.next} /> : null}
        </>
      ) : (
        <View style={{ gap: spacing.md }}>
          <Text style={styles.note}>
            {request.status === 'in-review' ? `${otherFirst} has opened it and is working on it.` : `Waiting for ${otherFirst} to open it.`} You will get a notification when the answer is in.
          </Text>
          {overdue ? <Button label="Get your money back" variant="secondary" onPress={refund} loading={busy} full /> : null}
        </View>
      )}
      {asSupport ? (
        <Press reach={false} accessibilityRole="button" onPress={refund} disabled={busy} hitSlop={6} style={styles.quiet}>
          {withWebReach(<Text style={styles.quietText}>Admin: refund this booking</Text>, 6)}
        </Press>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {/* Once you have reviewed this coach there is nothing left to do on their page. */}
      {!asCoach && request.status === 'answered' && coach && !coachReviews.some((r) => r.coachId === coach.id && r.authorId === currentUserId) ? (
        <Button label={`Review ${otherFirst}`} variant="secondary" onPress={() => reviewCoach(coach.id)} full style={styles.next} />
      ) : null}
    </Screen>
  );
}

/**
 * To the coach's page, at his stars: back to it when it is the page under this booking, as it usually is, rather than a
 * second copy of it opened at its top (Dec 15 sweep).
 */
function reviewCoach(coachId: string) {
  askToReview(coachId);
  toCoach(coachId);
}

function toCoach(coachId: string) {
  openOrReturn(`/coach/${coachId}`, (r) => r.name === 'coach/[id]' && (r.params as { id?: string } | undefined)?.id === coachId);
}

const styleDefinitions = StyleSheet.create({
  wait: { paddingVertical: 60, alignItems: 'center' },
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm },
  whoName: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.small, color: colors.textMuted, lineHeight: 18 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt },
  pillDone: { backgroundColor: colors.brandDim },
  pillLate: { backgroundColor: `${colors.danger}22` },
  pillText: { ...typography.caption, ...font('600'), color: colors.textMuted, letterSpacing: 0 },
  pillTextDone: { color: colors.brand },
  due: { ...typography.small, color: colors.textMuted, marginTop: spacing.md },
  label: { ...typography.smallStrong, color: colors.textMuted, marginTop: spacing.xl, marginBottom: spacing.sm },
  // Dec 22 polish: a card carries a 1px hairline (DESIGN: without it the warm surfaces collapse into one another; on
  // Clean the surface is a step off white and the question's card all but vanished).
  card: { gap: spacing.md, padding: spacing.lg, borderRadius: corner(20), borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  // The answer reads as the answer by its edge in the court's colour, not a tinted box (which went olive on dark courts).
  // Dec 22 polish: the whole edge, not a stripe down the left side of a rounded box (craft floor: no side bars).
  answer: { borderColor: colors.brand },
  body: { ...typography.body, color: colors.text, lineHeight: 23 },
  video: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.bg },
  videoText: { ...typography.smallStrong, color: colors.text },
  note: { ...typography.body, color: colors.textMuted, lineHeight: 22 },
  quiet: { alignSelf: 'center', paddingVertical: spacing.sm },
  quietText: { ...typography.small, color: colors.textMuted, textDecorationLine: 'underline' },
  error: { ...typography.small, color: colors.danger, marginTop: spacing.md },
  // Dec 22 polish: "Review {coach}" sat flush against the answer's edge; a section's worth of air above it.
  next: { marginTop: spacing.xl },
});
