import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LayoutAnimationConfig } from 'react-native-reanimated';

import { MenuSheet, type MenuSheetItem } from '@/components/MenuSheet';
import { Bone } from '@/components/Skeleton';
import { Tappable } from '@/components/Tappable';
import { EmptyState, Screen } from '@/components/ui';
import { statusLabel, usePaidBooking } from '@/features/coaching/bookings';
import { useMessageReady } from '@/features/messages/useMessageReady';
import { afterReport } from '@/features/moderation/reportThanks';
import { confirmBlock, confirmReport } from '@/lib/confirm';
import { relativeTime } from '@/lib/format';
import { goBack } from '@/lib/goBack';
import { show as showToast } from '@/lib/toast';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing } from '@/theme';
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
  const { coaches, users, coachingRequests, coachQuestions, coachReplies, coachResults, coachReviews, currentUserId: me, reportedIds, blockedIds, actions, error, remoteLoaded } = useApp();
  // Paid booking is not part of this release (owner, Oct 3): until it is, only admins see prices and booking.
  const paid = usePaidBooking();
  const opened = useOpenedQuestions();
  const [menuOpen, setMenuOpen] = useState(false);
  const [retrying, setRetrying] = useState(false);
  // Opened cold (a link, a notification, a reload): wait for the data before saying "not found".
  const loading = useStillLoading() && !error;

  const coach = coaches.find((c) => c.id === id);
  const user = users.find((u) => u.id === coach?.userId);
  // Message's server check, asked as the page opens, so the tap is not kept waiting on it (useMessageReady).
  useMessageReady(user && user.id !== me && !blockedIds.includes(user.id) ? user.id : null);

  if (!coach || !user) {
    const failed = !!error && !!me && !remoteLoaded;
    const retry = () => { setRetrying(true); void Promise.resolve(actions.retryLoad()).finally(() => setRetrying(false)); };
    return (
      <Screen title="Coach" compactTitle onBack={() => goBack()}>
        {loading ? <Place />
          : failed ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load this coach" body="Check your connection and try again." action={{ label: retrying ? 'Trying…' : 'Try again', onPress: retry }} />
          : <EmptyState icon="alert-circle-outline" title="Coach not found" body="They may have paused their listing." />}
      </Screen>
    );
  }

  const first = firstOf(user.name, user.name);
  const owner = me === coach.userId;
  const mine = coachingRequests
    .filter((r) => r.coachId === coach.id && r.userId === me && r.status !== 'awaiting-payment')
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const reviews = readableReviews(coachReviews, coach.id, reportedIds, blockedIds);
  const canReview = !owner && !!me && !reviews.some((r) => r.authorId === me) && mine.some((r) => r.status === 'answered');
  const answer = answeredYou(coach.userId, { questions: coachQuestions, replies: coachReplies, me, opened, now: Date.now() });
  const more = background(coach, user);

  const message = async () => {
    const lock = await actions.messageLock(user.id);
    if (lock) { showToast({ title: lock, icon: 'lock-closed-outline', long: true }); return; }
    router.push(`/messages/${actions.openConversationWith(user.id)}`);
  };
  // The "…" menu: report the page (it names the coach), or block them; Unblock once blocked.
  const menu: MenuSheetItem[] = blockedIds.includes(user.id)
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
      onBack={() => goBack()}
      right={!owner && me ? (
        <Tappable accessibilityLabel="More options" onPress={() => setMenuOpen(true)} hitSlop={10} style={styles.more}>
          <Ionicons name="ellipsis-horizontal" size={24} color={colors.text} />
        </Tappable>
      ) : undefined}
    >
      <LayoutAnimationConfig skipEntering>
        <Top coach={coach} user={user} />
        {owner
          ? <View style={styles.own}><LinkRow title={coach.listed ? 'This is your page, as players see it' : 'Only you can see this until you list it'} line="Edit it in your studio" href="/coach-studio" /></View>
          : <Pair first={first} onAsk={() => router.push('/ask-coach')} onMessage={() => { void message(); }} />}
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
        {owner || paid ? <Booking coach={coach} first={first} owner={owner} paid={paid} /> : null}
        <Results results={coachResults.filter((r) => r.coachId === coach.id)} owner={owner} />
        <Reviews coachId={coach.id} first={first} reviews={reviews} canReview={canReview} />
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

/** The page's places while a coach opened from a link is on their way. */
function Place() {
  return (
    <View accessibilityLabel="Loading" accessibilityRole="progressbar">
      <View style={place.top}>
        <Bone w={88} h={88} r={44} />
        {[0, 1, 2].map((i) => <View key={i} style={place.fact}><Bone w={44} h={10} /><Bone w={34} h={18} /></View>)}
      </View>
      <View style={place.words}><Bone w="62%" h={13} /><Bone w="88%" h={12} /><Bone w="46%" h={12} /></View>
      <View style={place.pair}><View style={place.half}><Bone h={44} r={22} /></View><View style={place.half}><Bone h={44} r={22} /></View></View>
    </View>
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
  background: { gap: spacing.xs, marginTop: spacing.sm },
  line: { ...font('400'), fontSize: 15, lineHeight: 21, color: colors.text },
});
