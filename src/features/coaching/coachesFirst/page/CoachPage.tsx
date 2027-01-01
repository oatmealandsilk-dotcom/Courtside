import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, type ScrollView } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LayoutAnimationConfig } from 'react-native-reanimated';

import { MenuSheet, type MenuSheetItem } from '@/components/MenuSheet';
import { Bone, Breathing } from '@/components/Skeleton';
import { Tappable } from '@/components/Tappable';
import { Button, EmptyState, Screen } from '@/components/ui';
import { GuestCoach } from '@/features/coaching/GuestCoach';
import { statusLabel, usePaidBooking } from '@/features/coaching/bookings';
import { LessonRow } from '@/features/lessons/LessonRow';
import { LessonTimes } from '@/features/lessons/LessonTimes';
import { Band } from '@/features/lessons/look';
import { isAhead } from '@/features/lessons/times';
import { useMyLessons } from '@/features/lessons/useLessons';
import { openJoinSheet } from '@/features/guest/joinAsk';
import { useMessageReady } from '@/features/messages/useMessageReady';
import { afterReport } from '@/features/moderation/reportThanks';
import { useTapFast } from '@/features/navigation/pressV2';
import { confirmBlock, confirmReport } from '@/lib/confirm';
import { relativeTime } from '@/lib/format';
import { goBack, isChatOf, openOrReturn, useStillInFront } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';
import { show as showToast } from '@/lib/toast';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, font, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { answeredYou, background, readableReviews } from '../model';
import { Head, LinkRow } from '../Parts';
import { useOpenedQuestions } from '../seen';
import { firstOf } from '../words';
import { Answered } from './Answered';
import { Booking } from './Booking';
import { Pair } from './Pair';
import { Results } from './Results';
import { takeReviewAsk } from './reviewAsk';
import { Reviews } from './Reviews';
import { Top } from './Top';
import { shownName } from '@/features/people/shownName';

/**
 * A coach's page (owner's pick, Dec 14, "coaching-C"; switch in ../switch): who they are, the two ways to reach them,
 * what they answered you, then what they have to show. A part with nothing in it is left out. The "…" menu (report,
 * block) and holding a review (report) are as they were.
 */
export function CoachPage() {
  const styles = useThemedStyles(styleDefinitions);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { coaches, users, coachingRequests, coachQuestions, coachReplies, coachResults, coachReviews, lessonPages, currentUserId: me, reportedIds, blockedIds, actions, error, remoteLoaded, isGuest, guestLoaded, guestPostsFailed } = useApp();
  const { lessons } = useMyLessons();
  // Paid booking is not part of this release (owner, Oct 3): until it is, only admins see prices and booking.
  const paid = usePaidBooking();
  const opened = useOpenedQuestions();
  const [menuOpen, setMenuOpen] = useState(false);
  const [retrying, setRetrying] = useState(false);
  // Message waits on a server check; a second tap meanwhile must not open the chat twice.
  const opening = useRef(false);
  const inFront = useStillInFront();
  const [openingChat, setOpeningChat] = useState(false);
  // Taps answering sooner (pressV2's TAP_FAST, admins first), as on a player's page.
  const tapFast = useTapFast();
  // Opened cold (a link, a notification, a reload): wait for the data before saying "not found".
  const loading = (useStillLoading() && !error) || (isGuest && !guestLoaded);

  const coach = coaches.find((c) => c.id === id);
  const user = users.find((u) => u.id === coach?.userId);
  // Message's server check, asked as the page opens, so the tap is not kept waiting on it (useMessageReady).
  useMessageReady(user && user.id !== me && !blockedIds.includes(user.id) ? user.id : null);
  // A booking's "Review {first}" (reviewAsk): opened, or gone back to, the page scrolls to the stars once it has settled.
  const pageScroll = useRef<ScrollView | null>(null);
  const rateRow = useRef<View>(null);
  const [reviewAsked, setReviewAsked] = useState(0);
  useFocusEffect(useCallback(() => {
    if (id && takeReviewAsk(id)) setReviewAsked((n) => n + 1);
  }, [id]));
  const shown = !!coach && !!user;
  useEffect(() => {
    if (!reviewAsked || !shown) return undefined;
    const settle = setTimeout(() => {
      const scroller = pageScroll.current as (ScrollView & { getInnerViewRef?: () => unknown }) | null;
      const inner = scroller?.getInnerViewRef?.();
      const row = rateRow.current;
      if (!scroller || !inner || !row) return;
      row.measureLayout(inner as never, (_x, y) => scroller.scrollTo({ y: Math.max(0, y - REVIEW_ROOM), animated: true }), () => undefined);
    }, REVIEW_SETTLE_MS);
    return () => clearTimeout(settle);
  }, [reviewAsked, shown]);

  if (!coach || !user) {
    const failed = isGuest ? guestPostsFailed : !!error && !!me && !remoteLoaded;
    const retry = () => { setRetrying(true); void Promise.resolve(isGuest ? actions.refresh() : actions.retryLoad()).finally(() => setRetrying(false)); };
    return (
      <Screen title="Coach" compactTitle onBack={() => goBack('/coaches')}>
        {loading ? <Place />
          : failed ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load this coach" body="Check your connection and try again." action={{ label: retrying ? 'Trying…' : 'Try again', onPress: retry }} />
          // Signed out, only coaches anyone may see are sent (guest_coaches): the others need an account.
          : isGuest ? <GuestCoach id={String(id ?? '')} />
          : <EmptyState icon="alert-circle-outline" title="Coach not found" body="They may have paused their listing." action={wayOn.toCoaching} />}
      </Screen>
    );
  }

  const first = firstOf(user.name, user.name);
  const owner = me === coach.userId;
  // Blocked: no way to reach them from here, only the profile's own line saying so and Unblock (booking them waits for that too).
  const blocked = blockedIds.includes(user.id);
  const mine = coachingRequests
    .filter((r) => r.coachId === coach.id && r.userId === me && r.status !== 'awaiting-payment')
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  // Your lessons with them (migration 290): the ones to come are listed, one that took place lets you review.
  const taught = Array.isArray(lessons) ? lessons.filter((l) => l.coachId === coach.id && !l.yours) : [];
  const coming = taught.filter((l) => isAhead(l));
  const reviews = readableReviews(coachReviews, coach.id, reportedIds, blockedIds);
  const canReview = !owner && !!me && !reviews.some((r) => r.authorId === me) && (mine.some((r) => r.status === 'answered') || taught.some((l) => !isAhead(l) && !l.cancelledBy));
  const answer = answeredYou(coach.userId, { questions: coachQuestions, replies: coachReplies, me, opened, now: Date.now() });
  const more = background(coach, user);

  // A player's profile's Message, as it is there (app/user/[id].tsx): a second tap while the server check is out does
  // nothing, the button shows it is checking, and opened from that very chat it goes back to it instead of a second copy.
  const toChat = (chatId: string) => openOrReturn(`/messages/${chatId}`, isChatOf(chatId));
  const message = async () => {
    // Signed out, it asks to join, naming them. The check below is about accounts, so with none it always answered with a
    // rule that isn't so for them (sweep Dec 29).
    if (isGuest) { actions.openConversationWith(user.id); return; }
    if (opening.current) return;
    if (tapFast && actions.canMessage(user.id)) { toChat(actions.openConversationWith(user.id)); return; }
    opening.current = true;
    setOpeningChat(true);
    try {
      const lock = await actions.messageLock(user.id);
      // Gone on to another page meanwhile: no chat opens over it.
      if (!inFront()) return;
      if (lock) { showToast({ title: lock, icon: 'lock-closed-outline', long: true }); return; }
      toChat(actions.openConversationWith(user.id));
    } finally {
      opening.current = false;
      setOpeningChat(false);
    }
  };
  // The "…" menu: report the page (it names the coach), or block them; Unblock once blocked.
  const menu: MenuSheetItem[] = blocked
    ? [{ icon: 'checkmark-circle-outline', label: 'Unblock', onPress: () => actions.toggleBlock(user.id) }]
    : [
        { icon: 'flag-outline', label: 'Report', danger: true, onPress: () => confirmReport('coach', () => afterReport(actions.reportUser(user.id, `coach:${coach.id}`, coach.headline ? `Coach page “${coach.headline}”` : 'Coach page'), user, actions), true) },
        { icon: 'ban-outline', label: `Block ${shownName(user)}`, danger: true, onPress: () => confirmBlock(user, () => {
          if (!actions.isBlocked(user.id)) actions.toggleBlock(user.id);
          showToast({ title: `Blocked ${user.name}`, icon: 'ban-outline' });
        }, true) },
      ];

  return (
    <Screen
      title={user.name}
      compactTitle
      titleLines={2}
      onBack={() => goBack('/coaches')}
      scrollRef={pageScroll}
      right={!owner && me ? (
        <Tappable accessibilityLabel="More options" onPress={() => setMenuOpen(true)} hitSlop={10} style={styles.more}>
          <Ionicons name="ellipsis-horizontal" size={24} color={colors.text} />
        </Tappable>
      ) : undefined}
    >
      <LayoutAnimationConfig skipEntering>
        <Band><Top coach={coach} user={user} /></Band>
        {owner
          ? <View style={styles.own}><LinkRow title={coach.listed ? 'This is your page, as players see it' : 'Only you can see this until you list it'} line="Edit it" href="/coach-page" onPress={() => openOrReturn('/coach-page', (r) => r.name === 'coach-page')} /></View>
          : blocked ? (
            <>
              <View style={styles.blockedBox}>
                <Ionicons name="ban-outline" size={18} color={colors.danger} />
                <Text style={styles.blockedText}>You blocked {first}. They can’t see your posts or message you.</Text>
              </View>
              {/* The way back, where the two buttons were, as on a player's profile. */}
              <Button label="Unblock" variant="secondary" onPress={() => actions.toggleBlock(user.id)} full style={styles.unblock} />
            </>
          )
          : <Pair first={first} onAsk={() => router.push('/ask-coach')} onMessage={() => { void message(); }} messaging={openingChat} quiet={lessonPages[coach.id] !== null} />}
        {coming.length ? (
          <>
            <Head title={`Your lessons with ${first}`} />
            {coming.map((l, i) => <LessonRow key={l.id} here lesson={l} last={i === coming.length - 1} />)}
          </>
        ) : null}
        {blocked ? null : <LessonTimes key={coach.id} coach={coach} first={first} owner={owner} />}
        {answer ? <Answered first={first} answer={answer} /> : null}
        {mine.length ? (
          <>
            <Head title={`Your bookings with ${first}`} />
            {mine.map((r) => (
              <LinkRow
                key={r.id}
                title={r.question}
                lines={2}
                line={`${coach.services.find((s) => s.id === r.serviceId)?.title ?? 'Booking'} · ${statusLabel(r)} · ${relativeTime(r.createdAt)}`}
                href={`/coach-request/${r.id}`}
              />
            ))}
          </>
        ) : null}
        {paid && !blocked ? <Booking coach={coach} first={first} owner={owner} paid={paid} /> : null}
        <Results results={coachResults.filter((r) => r.coachId === coach.id)} owner={owner} />
        <Reviews coachId={coach.id} first={first} reviews={reviews} canReview={canReview} rateRef={canReview ? rateRow : undefined} />
        {more.length ? (
          <>
            <Head title="Background" />
            <View style={styles.background}>
              {more.map((line) => <Text key={line} maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{line}</Text>)}
            </View>
          </>
        ) : null}
      </LayoutAnimationConfig>
      <MenuSheet visible={menuOpen} onClose={() => setMenuOpen(false)} title={user.name} items={menu} />
    </Screen>
  );
}

/** How long the page has to slide in and settle before it scrolls to the stars, and how much of the part above them stays in sight. */
const REVIEW_SETTLE_MS = 420;
const REVIEW_ROOM = 64;

/** The page's places while a coach opened from a link is on their way. */
function Place() {
  // Breathing, as every other page's grey outlines do while they load (Dec 15 sweep: these stood still).
  return (
    <Breathing>
      <View accessibilityLabel="Loading" accessibilityRole="progressbar">
        <View style={place.top}>
          <Bone w={88} h={88} r={44} />
          {[0, 1, 2].map((i) => <View key={i} style={place.fact}><Bone w={44} h={10} /><Bone w={34} h={18} /></View>)}
        </View>
        <View style={place.words}><Bone w="62%" h={13} /><Bone w="88%" h={12} /><Bone w="46%" h={12} /></View>
        <View style={place.pair}><View style={place.half}><Bone h={44} r={22} /></View><View style={place.half}><Bone h={44} r={22} /></View></View>
      </View>
    </Breathing>
  );
}

const place = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingTop: 6 },
  fact: { flex: 1, gap: spacing.sm },
  words: { paddingTop: 18, gap: 10 },
  pair: { flexDirection: 'row', gap: spacing.sm, paddingTop: 20 },
  half: { flex: 1 },
});

const styleDefinitions = StyleSheet.create({
  more: { padding: 4 },
  own: { marginTop: spacing.sm },
  // The profile's own blocked line (app/user/[id].tsx), where the two buttons were.
  blockedBox: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'stretch', marginTop: spacing.lg,
    padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.bgElevated,
  },
  unblock: { marginTop: spacing.md },
  blockedText: { ...typography.small, color: colors.textMuted, flex: 1, lineHeight: 19 },
  background: { gap: spacing.xs, marginTop: spacing.sm },
  line: { ...font('400'), fontSize: 15, lineHeight: 21, color: colors.text },
});
