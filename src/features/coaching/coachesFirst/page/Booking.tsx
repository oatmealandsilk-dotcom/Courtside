import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useStillInFront } from '@/lib/goBack';
import { show as showToast } from '@/lib/toast';
import Ionicons from '@expo/vector-icons/Ionicons';

import { pickFromDevice, type PickedMedia } from '@/components/MediaPicker';
import { PickGlyph } from '@/components/PickEase';
import { Button, Collapse, Field } from '@/components/ui';
import { Fold } from '@/components/ui/Fold';
import type { Coach } from '@/data/types';
import { KIND_LABEL, turnaround } from '@/features/coaching/bookings';
import { money } from '@/lib/format';
import { openLegal } from '@/lib/legal';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { Head } from '../Parts';
import { withWebReach } from '@/components/WebHitSlop';

/**
 * Paid lessons, shown only where they already show today: to admins until they are released (usePaidBooking), and to a
 * coach on their own page, to look at. Booking one is a question (and a video for a video review), then Stripe's page.
 */
export function Booking({ coach, first, owner, paid }: { coach: Coach; first: string; owner: boolean; paid: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  const [selected, setSelected] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [video, setVideo] = useState<PickedMedia | null>(null);
  const [busy, setBusy] = useState(false);
  const inFront = useStillInFront();
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  // The form folds shut around the service it was for, not an empty box.
  const last = useRef<string | null>(null);

  const services = coach.services.filter((s) => owner || (s as { active?: boolean }).active !== false);
  const service = services.find((s) => s.id === selected);
  if (service) last.current = service.id;
  const shown = service ?? services.find((s) => s.id === last.current) ?? services[0];
  const bookable = !owner && coach.listed !== false && paid && coach.payoutsReady !== false;

  const book = async () => {
    if (!service || question.trim().length < 2 || busy) return;
    setBusy(true);
    setError('');
    setNote('');
    try {
      const { outcome, requestId } = await actions.bookCoach(service.id, question.trim(), video);
      if (outcome === 'left') return; // The page went to Stripe.
      if (outcome === 'cancelled') { setNote('Payment cancelled. Nothing was charged.'); return; }
      // The pay sheet was closed before Stripe took a payment: what they wrote stays, to try again.
      if (outcome === 'closed') { setNote('Payment not finished, so nothing is booked yet. If you did pay, the booking will show under Coaching shortly, so check there before paying again.'); return; }
      // Paid, or sent back from Stripe before it was confirmed (it usually went through): the form clears, so it is never booked twice.
      if (outcome === 'paid' || outcome === 'pending') { setQuestion(''); setVideo(null); setSelected(null); }
      // (Gone on to another page meanwhile: it is said there, and doesn’t open over it.)
      if (requestId && inFront()) router.push({ pathname: '/booking-done', params: { request: requestId, paid: outcome === 'paid' ? '1' : '0' } });
      else if (requestId) showToast({ title: outcome === 'paid' ? 'You’re booked' : 'Your booking is going through', body: 'Tap to see it.', icon: 'checkmark-circle-outline', href: `/coach-request/${requestId}` });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not go through. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const attach = async () => {
    try {
      const picked = await pickFromDevice('video');
      if (picked) setVideo(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t open your videos.');
    }
  };

  return (
    <>
      <Head title={owner ? 'Your services' : `Book ${first}`} />
      <View style={styles.list}>
        {services.length ? services.map((s, i) => {
          const on = selected === s.id;
          return (
            <Pressable
              key={s.id}
              accessibilityRole={bookable ? 'radio' : undefined}
              accessibilityState={bookable ? { selected: on } : undefined}
              disabled={!bookable}
              onPress={() => { setSelected(on ? null : s.id); setError(''); setNote(''); }}
              style={({ pressed }) => [styles.row, i > 0 && styles.line, pressed && styles.pressed]}
            >
              <View style={styles.words}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>{s.title}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{KIND_LABEL[s.kind]} · {s.kind === 'live-session' ? 'replies' : 'answered'} within {turnaround(s.turnaroundHours)}</Text>
                {s.description ? <Fold open={on} gap={1}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{s.description}</Text></Fold> : null}
              </View>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.price}>{money(s.priceCents)}</Text>
              {bookable ? <PickGlyph on={on} kind="round" off={colors.borderStrong} /> : null}
            </Pressable>
          );
        }) : <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.none]}>{owner ? 'Add a service in your studio so players can book you.' : 'No services on offer right now.'}</Text>}
      </View>
      {!owner && coach.payoutsReady === false ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.none]}>{first} can’t take bookings yet. Message them, or ask a free question.</Text> : null}
      {shown && bookable ? (
        <Collapse open={!!service}>
          <View style={styles.form}>
            <Field
              label={shown.kind === 'live-session' ? 'What do you want to work on? Suggest a few times that suit you.' : 'What do you want looked at?'}
              value={question}
              onChangeText={setQuestion}
              multiline
              minHeight={110}
            />
            {shown.kind === 'video-review' || shown.kind === 'written-qa' ? (
              <View style={styles.clip}>
                <Pressable accessibilityRole="button" onPress={attach} style={({ pressed }) => [styles.clipWords, pressed && styles.pressed]}>
                  <Ionicons name="videocam-outline" size={20} color={colors.text} />
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, styles.clipName]} numberOfLines={1}>{video ? video.label || 'Video' : shown.kind === 'video-review' ? 'Add your video' : 'Add a video (optional)'}</Text>
                </Pressable>
                {video ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Remove video" hitSlop={11} onPress={() => setVideo(null)} style={({ pressed }) => pressed && styles.pressed}>
                    {withWebReach(<Ionicons name="close" size={22} color={colors.textMuted} />, 11)}
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <Fold open={!!error} gap={spacing.md}><Text maxFontSizeMultiplier={TextScale.CARD} accessibilityLiveRegion="polite" style={[styles.small, styles.error]}>{error}</Text></Fold>
            <Fold open={!!note} gap={spacing.md}><Text maxFontSizeMultiplier={TextScale.CARD} accessibilityLiveRegion="polite" style={styles.small}>{note}</Text></Fold>
            <Button
              label={busy ? (video ? 'Uploading your video…' : 'Opening payment…') : `Continue to payment · ${money(shown.priceCents)}`}
              onPress={book}
              loading={busy}
              disabled={question.trim().length < 2 || (shown.kind === 'video-review' && !video)}
              full
            />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.fine}>
              You pay through Stripe; CourtSide never sees your card. If {first} has not answered within {turnaround(shown.turnaroundHours)}, you can have your money back. Once {first} answers, the booking is complete; for any problem after that, write to support@courtsidebase.com. By paying you agree to the{' '}
              <Text accessibilityRole="link" onPress={() => openLegal('terms')} style={styles.fineLink}>Terms of Use</Text>.
            </Text>
          </View>
        </Collapse>
      ) : null}
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  list: { marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10, minHeight: 60 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { opacity: PRESS_DIM },
  words: { flex: 1, gap: 1, minWidth: 0 },
  name: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text },
  price: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text, fontVariant: ['tabular-nums'] },
  small: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  none: { paddingTop: spacing.sm },
  error: { color: colors.danger },
  form: { gap: spacing.md, paddingTop: spacing.md },
  clip: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  clipWords: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  clipName: { flex: 1 },
  fine: { ...font('400'), fontSize: 12, lineHeight: 17, color: colors.textMuted },
  fineLink: { color: colors.text, textDecorationLine: 'underline' },
});
