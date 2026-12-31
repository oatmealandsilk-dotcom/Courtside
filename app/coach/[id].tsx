import { HoldToZoomAvatar } from '@/components/HoldToZoomAvatar';
import { Press } from '@/components/Press';
import { plainList } from '@/components/plain/settingsCard';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { PlayerName } from '@/components/PlayerName';
import React, { useRef, useState } from 'react';
import { useMessageReady } from '@/features/messages/useMessageReady';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { PickBox, PickMark } from '@/components/PickEase';
import { router, useLocalSearchParams } from 'expo-router';
import { goBack, useStillInFront } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { Easing, FadeIn, LayoutAnimationConfig } from 'react-native-reanimated';

import { Avatar, Button, Collapse, EmptyState, Field, Screen } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { Fold } from '@/components/ui/Fold';
import { MenuSheet, type MenuSheetItem } from '@/components/MenuSheet';
import { Tappable } from '@/components/Tappable';
import { CourtSpinner } from '@/components/CourtSpinner';
import { useStillLoading } from '@/lib/useStillLoading';
import { pickFromDevice, type PickedMedia } from '@/components/MediaPicker';
import type { CoachReview, User } from '@/data/types';
import { KIND_LABEL, SPECIALTY_LABEL, statusLabel, turnaround, usePaidBooking } from '@/features/coaching/bookings';
import { money, relativeTime } from '@/lib/format';
import { openLegal } from '@/lib/legal';
import { useApp } from '@/store/AppContext';
import { show as showToast } from '@/lib/toast';
import { refusedAsTyped } from '@/features/hiddenWords/refusedAsTyped';
import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { afterReport } from '@/features/moderation/reportThanks';
import { confirmBlock, confirmReport } from '@/lib/confirm';
import { colors, font, radius, spacing, typography, buttonShape, useLargeText } from '@/theme';
import { LESS_AI, corner } from '@/theme/look';
import { CoachPage } from '@/features/coaching/coachesFirst/page/CoachPage';
import { useCoachesFirst } from '@/features/coaching/coachesFirst/reach';
import { shownName } from '@/features/people/shownName';
import { GuestCoach } from '@/features/coaching/GuestCoach';
import { cutWords } from '@/lib/cutWords';

/**
 * A coach's page: who they are, what they offer, and booking one of their
 * services. Booking is a question (and a video, for a video review), then
 * Stripe's pay page; the coach answers inside CourtSide. Calm sections, no
 * boxed cards: the services are one grouped list you pick from.
 *
 * Anyone else can report the page or block the coach from the "…" in the
 * header, the same sheet a profile has, and hold someone's review to report
 * it, as with a comment (App Review 1.2). A review you reported, or by
 * someone you blocked, leaves the list.
 */
function CoachDetail() {
  const styles = useThemedStyles(styleDefinitions);
  const largeText = useLargeText();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { coaches, users, coachingRequests, coachResults, coachReviews, currentUserId, reportedIds, blockedIds, actions, isGuest, error: loadError } = useApp();
  // Paid booking is not part of this release (owner's call, Oct 3): until it is, only admins see
  // prices and booking (to test them); everyone else gets the free ways in, a message or a question.
  const paidBooking = usePaidBooking();

  const coach = coaches.find((c) => c.id === id);
  const user = users.find((u) => u.id === coach?.userId);
  // Message's server check, asked as the page opens, so the tap is not kept waiting on it (useMessageReady).
  useMessageReady(user && user.id !== currentUserId && !blockedIds.includes(user.id) ? user.id : null);

  const [selected, setSelected] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [video, setVideo] = useState<PickedMedia | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  // Results (the coach's own) and a review (players the coach has answered).
  const [addingResult, setAddingResult] = useState(false);
  const [result, setResult] = useState({ client: '', focus: '', before: '', after: '', weeks: '', note: '' });
  const [reviewStars, setReviewStars] = useState(0);
  const [reviewBody, setReviewBody] = useState('');
  const written = useRef({ stars: reviewStars, body: reviewBody });
  written.current = { stars: reviewStars, body: reviewBody };
  const inFront = useStillInFront();
  const [menuOpen, setMenuOpen] = useState(false);
  const [posting, setPosting] = useState(false);
  // The booking form folds shut around the service it was for, not an empty box (Oct 22 sweep).
  const lastService = useRef<string | null>(null);
  // Opened cold (a link, a notification, a reload): wait for the data before saying "not found".
  const loading = useStillLoading() && !loadError;

  if (!coach || !user) {
    return (
      <Screen title="Coach" compactTitle onBack={() => goBack()}>
        {loading
          ? <View style={styles.wait}><CourtSpinner size={28} /></View>
          : isGuest ? <GuestCoach id={String(id ?? '')} />
          : <EmptyState icon="alert-circle-outline" title="Coach not found" body="They may have paused their listing." action={wayOn.toCoaching} />}
      </Screen>
    );
  }

  const first = user.name.split(' ')[0] || user.name;
  const isOwner = currentUserId === coach.userId;
  const services = coach.services.filter((s) => isOwner || (s as { active?: boolean }).active !== false);
  const service = services.find((s) => s.id === selected);
  if (service) lastService.current = service.id;
  // Mounted closed from the start, so it is measured before the first pick and glides open.
  const formService = service ?? services.find((s) => s.id === lastService.current) ?? services[0];
  const mine = coachingRequests
    .filter((r) => r.coachId === coach.id && r.userId === currentUserId && r.status !== 'awaiting-payment')
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const results = coachResults.filter((r) => r.coachId === coach.id);
  const reviews = coachReviews
    .filter((r) => r.coachId === coach.id && !reportedIds.includes(r.id) && !blockedIds.includes(r.authorId))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const myReview = reviews.find((r) => r.authorId === currentUserId);
  const canReview = !isOwner && !!currentUserId && !myReview && mine.some((r) => r.status === 'answered');
  const bookable = !isOwner && coach.listed !== false && paidBooking && coach.payoutsReady !== false;
  const message = async () => {
    // Signed out, it asks to join, naming them: the check below is about accounts (as on the coaches-first page, sweep Dec 29).
    if (isGuest) { actions.openConversationWith(user.id); return; }
    const lock = await actions.messageLock(user.id);
    // Gone on to another page meanwhile: no chat opens over it.
    if (!inFront()) return;
    if (lock) { showToast({ title: lock, icon: 'lock-closed-outline', long: true }); return; }
    router.push(`/messages/${actions.openConversationWith(user.id)}`);
  };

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
      // A booking paid, or one Stripe sent you back from but has not confirmed yet (it usually went through), clears the form, so it is never booked twice.
      if (outcome === 'paid' || outcome === 'pending') {
        setQuestion('');
        setVideo(null);
        setSelected(null);
      }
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

  const canAddResult = result.client.trim() && result.focus.trim() && result.before.trim() && result.after.trim() && Number(result.weeks) > 0;
  const saveResult = () => {
    if (!canAddResult) return;
    actions.addCoachResult({ clientName: result.client.trim(), focus: result.focus.trim(), before: result.before.trim(), after: result.after.trim(), weeks: Number(result.weeks), note: result.note.trim() || undefined });
    setResult({ client: '', focus: '', before: '', after: '', weeks: '', note: '' });
    setAddingResult(false);
  };
  const postReview = () => {
    if (!reviewStars || !reviewBody.trim() || posting) return;
    setPosting(true);
    // Words CourtSide refuses (migration 117) are said here, and your review stays to change.
    void refusedAsTyped(actions.wordsRefused, () => [written.current.body]).then((refused) => {
      if (refused) { showToast({ title: BLOCKED_WORDS_NOTE, body: 'Change them and post again.', icon: 'alert-circle-outline', long: true }); return; }
      // As it is by now: a typo put right while it was being looked at goes with it. Emptied meanwhile, it stays.
      const { stars, body: words } = written.current;
      if (!stars || !words.trim()) return;
      actions.addCoachReview(coach.id, stars, words);
      setReviewBody((now) => (now === words ? '' : now));
    }).finally(() => setPosting(false));
  };

  // The "…" menu: report the page (it names the coach), or block them; Unblock once blocked.
  const blocked = blockedIds.includes(user.id);
  const menu: MenuSheetItem[] = blocked
    ? [{ icon: 'checkmark-circle-outline', label: 'Unblock', onPress: () => actions.toggleBlock(user.id) }]
    : [
        { icon: 'flag-outline', label: 'Report', danger: true, onPress: () => confirmReport('coach', () => afterReport(actions.reportUser(user.id, `coach:${coach.id}`, coach.headline ? `Coach page “${coach.headline}”` : 'Coach page'), user, actions), true) },
        { icon: 'ban-outline', label: `Block ${shownName(user)}`, danger: true, onPress: () => confirmBlock(user, () => {
          if (!actions.isBlocked(user.id)) actions.toggleBlock(user.id);
          showToast({ title: `Blocked ${user.name}`, icon: 'ban-outline' });
        }, true) },
      ];
  const reportReview = (review: CoachReview, author: User | undefined) => confirmReport('review', () => {
    afterReport(actions.reportUser(review.authorId, `coach-review:${review.id}`, cutWords(review.body, 300)), author, actions);
  });

  return (
    <Screen
      title="Coach"
      compactTitle
      onBack={() => goBack()}
      right={!isOwner && currentUserId ? (
        <Tappable accessibilityLabel="More options" onPress={() => setMenuOpen(true)} hitSlop={10} style={styles.more}>
          <Ionicons name="ellipsis-horizontal" size={24} color={colors.text} />
        </Tappable>
      ) : undefined}
    >
      {/* What is here on arrival just shows; what is added later (a review, a result) fades in. */}
      <LayoutAnimationConfig skipEntering>
      {/* ------------------------------------------------------------ who */}
      <View style={styles.hero}>
        <HoldToZoomAvatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={72} />
        <View style={styles.heroWords}>
          <View style={styles.nameRow}>
            <PlayerName userId={user.id} style={styles.name}>{user.name}</PlayerName>
            {coach.verified ? <Ionicons name="shield-checkmark" size={16} color={colors.brand} accessibilityLabel="Verified coach" /> : null}
          </View>
          {coach.headline ? <Text style={styles.headline}>{coach.headline}</Text> : null}
          <Text style={styles.meta}>
            {coach.ratingCount ? `★ ${coach.ratingAvg.toFixed(1)} · ${coach.ratingCount} ${coach.ratingCount === 1 ? 'review' : 'reviews'} · ` : ''}
            Replies in about {turnaround(coach.responseTimeHours)}
          </Text>
        </View>
      </View>
      {isOwner ? (
        <Press accessibilityRole="link" onPress={() => router.push('/coach-studio')} style={styles.ownerNote}>
          <Ionicons name="eye-outline" size={16} color={colors.textMuted} />
          <Text style={styles.ownerText}>{coach.listed ? 'This is your page, as players see it.' : 'Only you can see this until you list it.'} Edit it in your studio.</Text>
          <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
        </Press>
      ) : null}
      {user.bio ? <Text style={styles.bio}>{user.bio}</Text> : null}
      {LESS_AI ? (() => {
        // The hand-made look (Oct 24): the credentials, what they coach and their years as one plain line, leaving out what the bio or headline already says.
        const said = `${user.bio ?? ''} ${coach.headline ?? ''}`.toLowerCase();
        const creds = coach.credentials.filter((c) => !said.includes(c.toLowerCase()));
        const years = coach.yearsCoaching && !coach.credentials.some((c) => /\byears?\b/i.test(c)) && !/\byears?\b/.test(said) ? `${coach.yearsCoaching} years coaching` : null;
        const line = [...creds, coach.specialties.map((x) => SPECIALTY_LABEL[x] ?? x).join(', ') || null, years].filter(Boolean).join(' · ');
        return line ? <Text style={[styles.factText, styles.credLine]}>{line}</Text> : null;
      })() : coach.credentials.length || coach.specialties.length ? (
        <View style={styles.facts}>
          {coach.credentials.map((c) => (
            <View key={c} style={styles.fact}><Ionicons name="checkmark" size={14} color={colors.brand} /><Text style={styles.factText}>{c}</Text></View>
          ))}
          {coach.specialties.length ? (
            <View style={styles.fact}><Ionicons name="clipboard-outline" size={14} color={colors.brand} /><Text style={styles.factText}>{coach.specialties.map((x) => SPECIALTY_LABEL[x] ?? x).join(', ')}{coach.yearsCoaching && !coach.credentials.some((c) => /\byears?\b/i.test(c)) ? ` · ${coach.yearsCoaching} years coaching` : ''}</Text></View>
          ) : null}
        </View>
      ) : null}

      {/* ----------------------------------------------------------- book */}
      {/* Players without paid booking see no prices or services at all (App Review 2.1 and 3.1.1):
          the free ways to reach the coach instead. The coach still sees their own services. */}
      {!isOwner && !paidBooking ? (
        <>
          {LESS_AI ? null : <Text accessibilityRole="header" style={styles.sectionTitle}>Ask {first}</Text>}
          <View style={styles.freeRow}>
            <View style={{ flex: 1 }}>{/* A very long first name (or a long one at large text) would not fit even a little smaller; the heading above has it. */}
              <Button label={first.length > (largeText ? 8 : 12) ? 'Message' : `Message ${first}`} accessibilityLabel={`Message ${first}`} single variant="secondary" onPress={() => { void message(); }} full /></View>
            <View style={{ flex: 1 }}><Button label="Ask for free" single variant="secondary" onPress={() => router.push('/ask-coach')} full /></View>
          </View>
          {LESS_AI ? null : <Text style={styles.muted}>Questions are public, and any coach can answer.</Text>}
        </>
      ) : null}
      {isOwner || paidBooking ? <Text accessibilityRole="header" style={styles.sectionTitle}>{isOwner ? 'Your services' : `Book ${first}`}</Text> : null}
      {!isOwner && !paidBooking ? null : services.length === 0 ? (
        <Text style={styles.muted}>{isOwner ? (LESS_AI ? 'No services yet.' : 'Add a service in your studio so players can book you.') : 'No services on offer right now.'}</Text>
      ) : (
        <View style={styles.group}>
          {services.map((s, index) => {
            const on = selected === s.id;
            return (
              <Pressable
                key={s.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: on, disabled: !bookable }}
                disabled={!bookable}
                onPress={() => { setSelected(on ? null : s.id); setError(''); setNote(''); }}
                style={({ pressed }) => [styles.service, index > 0 && styles.line, pressed && { backgroundColor: colors.surfaceAlt }]}
              >
                {bookable ? <PickBox style={[styles.radio, on && styles.radioOn]}><PickMark on={on}><View style={styles.radioDot} /></PickMark></PickBox> : null}
                <View style={styles.serviceWords}>
                  <Text style={styles.serviceTitle}>{s.title}</Text>
                  <Text style={styles.meta}>{KIND_LABEL[s.kind]} · {s.kind === 'live-session' ? 'replies' : 'answered'} within {turnaround(s.turnaroundHours)}</Text>
                  {on && s.description ? <Text style={styles.serviceDesc}>{s.description}</Text> : null}
                </View>
                <Text style={styles.price}>{money(s.priceCents)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {!isOwner && paidBooking && coach.payoutsReady === false ? <Text style={styles.muted}>{first} can’t take bookings yet. Message them, or ask a free question on the Coaching tab.</Text> : null}

      {formService && bookable && services.length ? (
        <Collapse open={!!service}>
        <View style={styles.form}>
          <Field
            label={formService.kind === 'live-session' ? 'What do you want to work on? Suggest a few times that suit you.' : 'What do you want looked at?'}
            value={question}
            onChangeText={setQuestion}
            multiline
            minHeight={110}
          />
          {formService.kind === 'video-review' || formService.kind === 'written-qa' ? (
            video ? (
              <View style={styles.attached}>
                <Ionicons name="videocam" size={18} color={colors.brand} />
                <Text style={styles.attachedText} numberOfLines={1}>{video.label || 'Video'}</Text>
                <Press accessibilityRole="button" accessibilityLabel="Remove video" hitSlop={8} onPress={() => setVideo(null)}>
                  <Ionicons name="close-circle" size={20} color={colors.textFaint} />
                </Press>
              </View>
            ) : (
              <Press accessibilityRole="button" onPress={attach} style={styles.attach}>
                <Ionicons name="videocam-outline" size={18} color={colors.text} />
                <Text style={styles.attachText}>{formService.kind === 'video-review' ? 'Add your video' : 'Add a video (optional)'}</Text>
              </Press>
            )
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {note ? <Text style={styles.muted}>{note}</Text> : null}
          <Button
            label={busy ? (video ? 'Uploading your video…' : 'Opening payment…') : `Continue to payment · ${money(formService.priceCents)}`}
            onPress={book}
            loading={busy}
            disabled={question.trim().length < 2 || (formService.kind === 'video-review' && !video)}
            full
          />
          <Text style={styles.fine}>
            You pay through Stripe; CourtSide never sees your card. If {first} has not answered within {turnaround(formService.turnaroundHours)}, you can have your money back. Once {first} answers, the booking is complete; for any problem after that, write to support@courtsidebase.com. By paying you agree to the{' '}
            <Text accessibilityRole="link" onPress={() => openLegal('terms')} style={styles.fineLink}>Terms of Use</Text>.
          </Text>
        </View>
        </Collapse>
      ) : null}

      {/* ------------------------------------------------------ your bookings */}
      {mine.length ? (
        <>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Your bookings with {first}</Text>
          <View style={styles.group}>
            {mine.map((r, index) => {
              const s = coach.services.find((x) => x.id === r.serviceId);
              return (
                <Pressable key={r.id} accessibilityRole="link" onPress={() => router.push(`/coach-request/${r.id}`)} style={({ pressed }) => [styles.row, index > 0 && styles.line, pressed && { backgroundColor: colors.surfaceAlt }]}>
                  <View style={styles.rowWords}>
                    <Text style={styles.rowTitle} numberOfLines={2}>{r.question}</Text>
                    <Text style={styles.meta}>{s?.title ?? 'Booking'} · {statusLabel(r)} · {relativeTime(r.createdAt)}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      {/* ------------------------------------------------------------ results */}
      <View style={styles.sectionHead}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Results</Text>
        {isOwner ? (
          <Press accessibilityRole="button" onPress={() => setAddingResult((v) => !v)} hitSlop={8}>
            <Text style={styles.link}>{addingResult ? 'Cancel' : 'Add a result'}</Text>
          </Press>
        ) : null}
      </View>
      {isOwner ? (
        <Collapse open={addingResult}>
        <View style={styles.form}>
          <Field label="Player (first name or username)" value={result.client} onChangeText={(v) => setResult((r) => ({ ...r, client: v }))} autoCapitalize="words" />
          <Field label="What you worked on" value={result.focus} onChangeText={(v) => setResult((r) => ({ ...r, focus: v }))} />
          <View style={styles.pair}>
            <View style={{ flex: 1 }}><Field label="Before" value={result.before} onChangeText={(v) => setResult((r) => ({ ...r, before: v }))} /></View>
            <View style={{ flex: 1 }}><Field label="After" value={result.after} onChangeText={(v) => setResult((r) => ({ ...r, after: v }))} /></View>
            <View style={{ width: 84 }}><Field label="Weeks" value={result.weeks} onChangeText={(v) => setResult((r) => ({ ...r, weeks: v }))} keyboardType="number-pad" /></View>
          </View>
          <Field label="One line on how (optional)" value={result.note} onChangeText={(v) => setResult((r) => ({ ...r, note: v }))} />
          <Button label="Add to my page" onPress={saveResult} disabled={!canAddResult} full />
        </View>
        </Collapse>
      ) : null}
      {results.length === 0 ? (
        <Text style={styles.muted}>{isOwner && !LESS_AI ? 'Show players what changed for the people you coach.' : 'None shared yet.'}</Text>
      ) : (
        <Reanimated.View entering={ARRIVE} style={styles.group}>
          {results.map((r, index) => (
            <Reanimated.View key={r.id} entering={ARRIVE} style={[styles.row, index > 0 && styles.line]}>
              <View style={styles.rowWords}>
                <Text style={styles.rowTitle}>{r.focus}</Text>
                <Text style={styles.meta}>{r.clientName} · {r.weeks} {r.weeks === 1 ? 'week' : 'weeks'}{r.note ? ` · ${r.note}` : ''}</Text>
              </View>
              <Text style={styles.change}>{r.before} <Text style={styles.changeArrow}>→</Text> <Text style={styles.changeAfter}>{r.after}</Text></Text>
            </Reanimated.View>
          ))}
        </Reanimated.View>
      )}

      {/* ------------------------------------------------------------ reviews */}
      <Text accessibilityRole="header" style={styles.sectionTitle}>Reviews</Text>
      {/* Mounted closed for anyone signed in, so it glides open when they become able to review and folds shut on posting. */}
      {!isOwner && currentUserId ? (
        <Collapse open={canReview}>
        <View style={styles.form}>
          {LESS_AI ? (
            // The hand-made look (Oct 24): "Rate Tomás" and small stars; the box and Post review come once a star is tapped.
            <View style={styles.rateRow}>
              <Text style={styles.formLead}>Rate {first}</Text>
              <View style={styles.starPick}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <Press key={i} accessibilityRole="radio" accessibilityState={{ selected: reviewStars === i }} accessibilityLabel={`${i} star${i > 1 ? 's' : ''}`} onPress={() => setReviewStars(i)} hitSlop={8}>
                    <Ionicons name={i <= reviewStars ? 'star' : 'star-outline'} size={20} color={i <= reviewStars ? colors.warning : colors.textFaint} />
                  </Press>
                ))}
              </View>
            </View>
          ) : <>
          <Text style={styles.formLead}>{first} answered you. How did it go?</Text>
          <View style={styles.starPick}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Press key={i} accessibilityRole="radio" accessibilityState={{ selected: reviewStars === i }} accessibilityLabel={`${i} star${i > 1 ? 's' : ''}`} onPress={() => setReviewStars(i)} hitSlop={4}>
                <Ionicons name={i <= reviewStars ? 'star' : 'star-outline'} size={28} color={colors.warning} />
              </Press>
            ))}
          </View>
          </>}
          {(() => {
            const box = <>
              <Field value={reviewBody} onChangeText={setReviewBody} placeholder="Your review" multiline minHeight={70} />
              <Button label="Post review" disabled={!reviewStars || !reviewBody.trim()} loading={posting} onPress={postReview} full />
            </>;
            // The hand-made look: the box and Post review glide open under the stars on the first tap,
            // so the reviews under them slide down rather than jump. The fold takes the form's gap with it,
            // so nothing extra sits under the stars before a tap.
            return LESS_AI ? (
              <Fold open={reviewStars > 0} gap={spacing.md}>
                <View style={styles.reviewBox}>{box}</View>
              </Fold>
            ) : box;
          })()}
        </View>
        </Collapse>
      ) : null}
      {reviews.length === 0 ? (
        <Text style={styles.muted}>{LESS_AI ? 'No reviews yet.' : `No reviews yet. Only players ${first} has answered can leave one.`}</Text>
      ) : (
        <Reanimated.View entering={ARRIVE} style={LESS_AI ? styles.reviewsPlain : styles.group}>
          {reviews.map((r, index) => {
            const author = users.find((u) => u.id === r.authorId);
            // Someone else's review: hold its words to report it, as with a comment.
            const report = currentUserId && r.authorId !== currentUserId ? () => reportReview(r, author) : undefined;
            return (
              <Reanimated.View key={r.id} entering={ARRIVE} style={[styles.review, LESS_AI && styles.reviewPlain, index > 0 && styles.line]}>
                <View style={styles.reviewHead}>
                  {/* A reviewer's picture opens them, as their name does (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
                  <FaceLink userId={r.authorId} name={author?.name}><Avatar name={author?.name ?? '?'} seed={author?.avatarSeed ?? r.id} uri={author?.avatarUrl} size={30} /></FaceLink>
                  <View style={{ flex: 1, gap: 1 }}>
                    <PlayerName userId={author?.id} style={styles.reviewName}>{author?.name ?? 'Player'}</PlayerName>
                    <Text style={styles.meta}>{relativeTime(r.createdAt)}{r.authorId === currentUserId ? ' · you' : ''}</Text>
                  </View>
                  <Text style={styles.stars} accessibilityLabel={`${r.rating} stars`}>{'★'.repeat(r.rating)}<Text style={styles.starsOff}>{'★'.repeat(5 - r.rating)}</Text></Text>
                </View>
                {r.body ? (
                  report ? (
                    <Pressable
                      accessibilityHint="Hold to report"
                      accessibilityActions={[{ name: 'longpress', label: 'Report review' }]}
                      onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'longpress') report(); }}
                      onLongPress={report}
                      delayLongPress={400}
                      style={({ pressed }) => pressed && styles.reviewHeld}
                    >
                      <Text style={styles.reviewBody}>{r.body}</Text>
                    </Pressable>
                  ) : <Text style={styles.reviewBody}>{r.body}</Text>
                ) : null}
              </Reanimated.View>
            );
          })}
        </Reanimated.View>
      )}
      {busy ? <ActivityIndicator style={{ marginTop: spacing.lg }} color={colors.textFaint} /> : null}
      </LayoutAnimationConfig>
      <MenuSheet visible={menuOpen} onClose={() => setMenuOpen(false)} title={user.name} items={menu} />
    </Screen>
  );
}

/** A coach's page in the new look (owner's pick, Dec 14), or the one above: coachesFirst/switch says which. */
export default function CoachRoute() {
  return useCoachesFirst() ? <CoachPage /> : <CoachDetail />;
}

/** A new review or result fades in where it lands (Oct 22 sweep); the ones there on arrival just show. */
const ARRIVE = FadeIn.duration(240).easing(Easing.bezier(0.33, 1, 0.68, 1));

const styleDefinitions = StyleSheet.create({
  wait: { paddingVertical: 60, alignItems: 'center' },
  freeRow: { flexDirection: 'row', gap: spacing.sm },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingTop: spacing.sm },
  heroWords: { flex: 1, gap: 4, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { ...typography.title, color: colors.text },
  headline: { ...typography.body, color: colors.text, lineHeight: 21 },
  meta: { ...typography.small, color: colors.textMuted, lineHeight: 18 },
  ownerNote: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg, padding: spacing.md, borderRadius: corner(16), backgroundColor: colors.surfaceAlt },
  ownerText: { flex: 1, ...typography.small, color: colors.text, lineHeight: 18 },
  bio: { ...typography.body, color: colors.text, lineHeight: 22, marginTop: spacing.lg },
  facts: { gap: 6, marginTop: spacing.lg },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  factText: { flex: 1, ...typography.small, color: colors.textMuted, lineHeight: 19 },
  sectionTitle: { ...typography.heading, color: colors.text, marginTop: spacing.xxl, marginBottom: spacing.md },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  link: { ...typography.smallStrong, color: colors.brand },
  muted: { ...typography.small, color: colors.textMuted, lineHeight: 19, marginTop: spacing.sm },
  // One grouped list: a shade off the page, hairlines between, no outline.
  group: plainList,
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  service: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  radioOn: { borderColor: colors.brand },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand },
  serviceWords: { flex: 1, gap: 3, minWidth: 0 },
  serviceTitle: { ...typography.bodyStrong, color: colors.text },
  serviceDesc: { ...typography.small, color: colors.text, lineHeight: 19, marginTop: 4 },
  price: { ...typography.bodyStrong, color: colors.text, fontVariant: ['tabular-nums'] },
  form: { gap: spacing.md, marginTop: spacing.lg },
  formLead: { ...typography.body, color: colors.text },
  attach: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, height: buttonShape.height, borderRadius: buttonShape.radius, ...buttonShape.curve, borderWidth: 1, borderColor: colors.borderStrong, borderStyle: 'dashed' },
  attachText: { ...typography.smallStrong, color: colors.text },
  attached: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, height: buttonShape.height, paddingHorizontal: spacing.lg, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.brandDim },
  attachedText: { flex: 1, ...typography.smallStrong, color: colors.text },
  error: { ...typography.small, color: colors.danger },
  fine: { ...typography.caption, color: colors.textFaint, lineHeight: 17, letterSpacing: 0 },
  fineLink: { color: colors.textMuted, textDecorationLine: 'underline' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  rowWords: { flex: 1, gap: 3, minWidth: 0 },
  rowTitle: { ...typography.body, ...font('500'), color: colors.text, lineHeight: 21 },
  change: { ...typography.small, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  changeArrow: { color: colors.textFaint },
  changeAfter: { ...typography.smallStrong, color: colors.brand },
  pair: { flexDirection: 'row', gap: spacing.sm },
  starPick: { flexDirection: 'row', gap: 6 },
  rateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  credLine: { marginTop: spacing.md, marginBottom: spacing.md },
  reviewBox: { gap: spacing.md },
  reviewsPlain: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  reviewPlain: { paddingHorizontal: 0 },
  review: { gap: spacing.sm, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  reviewName: { ...typography.smallStrong, color: colors.text },
  stars: { fontSize: 13, color: colors.warning, letterSpacing: 1 },
  starsOff: { color: colors.border },
  reviewBody: { ...typography.small, color: colors.text, lineHeight: 20 },
  reviewHeld: { opacity: 0.6 },
  more: { padding: 4 },
});
