import React, { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { FadeInDown } from 'react-native-reanimated';
import { EASE_OUT } from '@/theme/motion';

import { Press } from '@/components/Press';
import { CourtSpinner } from '@/components/CourtSpinner';
import { LiveDot } from '@/components/LiveDot';
import { Avatar, Button, Screen } from '@/components/ui';
import { InkButton } from '@/components/plain/Plain';
import type { CoachApplication, User } from '@/data/types';
import { usePaidBooking } from '@/features/coaching/bookings';
import { goToTab } from '@/features/navigation/startTab';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { goBack } from '@/lib/goBack';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { corner } from '@/theme/look';

type Status = CoachApplication['status'];

/** The longest the page waits for the newest answer before showing the one it has. */
const ASK_MS = 3000;

/**
 * What the page says, in the voice of someone at the club who is on it.
 * `paid`: paid booking is open to this person (usePaidBooking). Until then
 * coaching is free, so nothing here speaks of payouts or booking (App Review, Oct 6).
 */
const WORDS: Record<Status, { title: string; lead: (first: string, paid: boolean) => string; pill: string }> = {
  submitted: { title: 'It’s in.', lead: (f) => `Thanks, ${f}. Every coach on CourtSide is checked by a person, so this takes a couple of days. We’ll tell you here the moment anything moves.`, pill: 'Received' },
  'in-review': { title: 'We’re on it.', lead: (f) => `${f}, someone is going through your application right now. If we need anything, we’ll call or email.`, pill: 'In review' },
  approved: { title: 'You’re in.', lead: (f, paid) => (paid
    ? `Welcome to CourtSide coaching, ${f}. Your studio is open: write your page, set your lesson hours, services and payouts, and players can book you.`
    : `Welcome to CourtSide coaching, ${f}. Your studio is open: write your page, set your lesson hours, and players can find you.`), pill: 'Approved' },
  rejected: { title: 'Not this time.', lead: (f) => `Thanks for applying, ${f}. Most people who reapply do it with a rating link or one more reference.`, pill: 'Not approved' },
};

const stepsFor = (paid: boolean) => [
  { title: 'Application filed', note: 'Your details, ratings and references' },
  { title: 'Credentials and rating checked', note: 'We open your UTR or USTA page ourselves' },
  { title: 'A quick reference call', note: 'Ten minutes with someone you coach' },
  { title: 'Listed on CourtSide', note: paid ? 'Your studio opens and players can book you' : 'Your studio opens and players can find you' },
];

/** Approved, but the page isn't turned on: it said "Listed on CourtSide" with a tick while no player could see them (Dec 31). */
const NOT_SHOWN = {
  lead: (first: string) => `Welcome to CourtSide coaching, ${first}. One thing is left: players can’t see you yet. Check your page in your studio, then let players find you.`,
  step: { title: 'Let players find you', note: 'You turn this on in your studio' },
};

const enter = (i: number) => FadeInDown.delay(60 + i * 70).duration(420).easing(EASE_OUT);

/**
 * Where a coach application stands, after it is sent. A tracker rather than
 * a notice: the steps it goes through, done ones ticked, the current one
 * pulsing, with what was sent beside it and something useful to do while
 * waiting. The one button is whatever the next step really is.
 *
 * The "you're approved" and "not approved" alerts open it, and an answer only
 * comes with a fresh load: one still waiting asks for it. Opened by an alert it
 * asks first, and draws what it has if that is slow; opened from a page of the
 * app (`fromApp`) it shows at once and changes if the answer has. `justSent`:
 * sent this moment, so there is nothing to ask.
 */
export function ApplicationStatus({ application, me, justSent = false, fromApp = false, onApplyAgain }: { application?: CoachApplication; me?: User | null; justSent?: boolean; fromApp?: boolean; onApplyAgain: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const status: Status = application?.status ?? 'submitted';
  const { actions, notifications, coaches } = useApp();
  const refresh = actions.refresh;
  const undecided = status === 'submitted' || status === 'in-review';
  const [asking, setAsking] = useState(undecided && !justSent && !fromApp);
  // Opened with the app itself, the account's own load is on its way and is the newest there is: that is waited for.
  const still = useStillLoading();
  const wasLoading = useRef(still);
  const asked = useRef(!undecided || justSent);
  useEffect(() => {
    if (asked.current || still) return;
    asked.current = true;
    const drawn = () => setAsking(false);
    if (wasLoading.current) drawn();
    else void refresh({ quiet: true }).catch(() => false).then(drawn);
  }, [still, refresh]);
  useEffect(() => {
    if (!asking) return undefined;
    const slow = setTimeout(() => setAsking(false), ASK_MS);
    return () => clearTimeout(slow);
  }, [asking]);
  // Back in the app with the page still open (the alert tapped on the lock screen): asked again.
  useEffect(() => {
    if (!undecided) return undefined;
    const sub = AppState.addEventListener('change', (next) => { if (next === 'active') void refresh({ quiet: true }).catch(() => false); });
    return () => sub.remove();
  }, [undecided, refresh]);
  // And as the notification about it comes in with the page open: "We'll tell you here" went on being said after the answer.
  const told = notifications.reduce((newest, n) => (n.kind === 'coach-application' && n.createdAt > newest ? n.createdAt : newest), '');
  const toldBefore = useRef(told);
  useEffect(() => {
    if (told === toldBefore.current) return;
    toldBefore.current = told;
    if (undecided) void refresh({ quiet: true }).catch(() => false);
  }, [told, undecided, refresh]);
  const words = WORDS[status];
  const why = status === 'rejected' ? application?.reviewNote?.trim() : undefined;
  const paid = usePaidBooking();
  // Only when their coach page has come and says so: until then, the words that are true either way.
  const notShown = status === 'approved' && !!me && coaches.some((c) => c.userId === me.id && c.listed === false);
  const STEPS = notShown ? [...stepsFor(paid).slice(0, 3), NOT_SHOWN.step] : stepsFor(paid);
  const first = (me?.name ?? application?.fullName ?? 'there').split(' ')[0];
  // Steps ticked off, and the one happening now (none once it is decided).
  const doneUpTo = notShown ? 3 : ({ submitted: 1, 'in-review': 2, approved: 4, rejected: 1 } as const)[status];
  const nowAt = status === 'submitted' ? 2 : status === 'in-review' ? 3 : notShown ? 4 : 0;
  const filed = application?.createdAt ? new Date(application.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Today';
  const facts = [application?.utr ? `UTR ${application.utr}` : null, application?.ntrp ? `NTRP ${application.ntrp}` : null, application?.yearsCoaching ? `${application.yearsCoaching} ${application.yearsCoaching === 1 ? 'yr' : 'yrs'} coaching` : null].filter(Boolean).join(' · ');

  if (asking) return <Screen title="Coach application" compactTitle onBack={() => goBack('/coaches')}><View style={styles.wait}><CourtSpinner size={28} /></View></Screen>;

  return (
    <Screen title="Coach application" compactTitle onBack={() => goBack('/coaches')} onRefresh={isDesktopBrowser() ? undefined : refresh}>
      <View style={styles.page}>
        <Reanimated.View entering={enter(0)} style={styles.head}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{words.title}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{notShown ? NOT_SHOWN.lead(first) : words.lead(first, paid)}</Text>
          {/* Why, said here, and only when a reason was given: it used to send everyone to the notification for one (sweep Dec 29). */}
          {why ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.why}>Why: {why}</Text> : null}
        </Reanimated.View>

        <Reanimated.View entering={enter(1)} style={styles.card}>
          <View style={styles.who}>
            <Avatar name={me?.name ?? application?.fullName ?? '?'} seed={me?.avatarSeed ?? 'me'} uri={me?.avatarUrl} size={44} />
            <View style={styles.whoWords}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.whoName} numberOfLines={1}>{application?.fullName ?? me?.name ?? 'Your application'}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta} numberOfLines={2}>Filed {filed}{facts ? ` · ${facts}` : ''}</Text>
            </View>
            <View style={[styles.pill, status === 'approved' && styles.pillGood, status === 'rejected' && styles.pillQuiet]}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.pillText, status === 'approved' && styles.pillTextGood]}>{words.pill}</Text>
            </View>
          </View>

          <View style={styles.track}>
            {STEPS.map((step, index) => {
              const n = index + 1;
              const done = n <= doneUpTo;
              const now = n === nowAt;
              const stopped = status === 'rejected' && n > 1;
              return (
                <View key={step.title} style={styles.step}>
                  <View style={styles.rail}>
                    <View style={[styles.node, done && styles.nodeDone, now && styles.nodeNow, stopped && styles.nodeStopped]}>
                      {done ? <Ionicons name="checkmark" size={14} color={colors.bg} /> : now ? <LiveDot size={8} /> : null}
                    </View>
                    {index < STEPS.length - 1 ? <View style={[styles.line, done && styles.lineDone]} /> : null}
                  </View>
                  <View style={[styles.stepWords, index === STEPS.length - 1 && styles.stepWordsLast]}>
                    <View style={styles.stepTop}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.stepTitle, !done && !now && styles.stepTitleLater]}>{step.title}</Text>
                      {now ? <Text style={styles.nowTag}>Now</Text> : null}
                    </View>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.stepNote}>{step.note}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </Reanimated.View>

        {undecided ? (
          <Reanimated.View entering={enter(2)}>
            <Press accessibilityRole="link" onPress={() => goToTab('/coaches')} style={styles.meanwhile}>
              <View style={styles.meanwhileMark}><Ionicons name="chatbubbles-outline" size={18} color={colors.text} /></View>
              <View style={styles.whoWords}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meanwhileTitle}>While you wait</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>Players are asking questions on the Coaching tab. Once you’re approved, coaches who answer early are the ones players find first.</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
            </Press>
          </Reanimated.View>
        ) : null}

        <Reanimated.View entering={enter(3)} style={styles.actions}>
          {status === 'approved' ? (
            <Button label="Open your studio" onPress={() => router.replace('/coach-studio')} full />
          ) : status === 'rejected' ? (
            <Button label="Apply again" onPress={onApplyAgain} full />
          ) : (
            <InkButton tone="quiet" label="Back to Coaching" onPress={() => goToTab('/coaches')} />
          )}
        </Reanimated.View>
      </View>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  wait: { paddingVertical: 60, alignItems: 'center' },
  page: { gap: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxl, maxWidth: 560, width: '100%', alignSelf: 'center' },
  head: { gap: spacing.sm },
  title: { ...typography.display, color: colors.text },
  lead: { ...typography.body, color: colors.textMuted, lineHeight: 23 },
  why: { ...typography.body, color: colors.text, lineHeight: 23 },
  card: { borderRadius: corner(20), borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.lg, gap: spacing.lg },
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingBottom: spacing.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  whoWords: { flex: 1, minWidth: 0, gap: 2 },
  whoName: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.small, color: colors.textMuted, lineHeight: 18 },
  // Dec 22 polish: the stamp on surfaceAlt, a real step off the card (bgElevated all but matched the card's surface, so
  // "In review" read as loose words); "Not approved" as an empty tag on a Strong Tan hairline, DESIGN's "Full".
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt },
  pillGood: { backgroundColor: colors.brand },
  pillQuiet: { backgroundColor: 'transparent', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  pillText: { ...typography.caption, ...font('600'), letterSpacing: 0, color: colors.textMuted },
  pillTextGood: { color: colors.brandInk },
  track: { gap: 0 },
  step: { flexDirection: 'row', gap: spacing.md },
  rail: { width: 24, alignItems: 'center' },
  node: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  // In ink, like the studio's checklist; the live dot is the one spot of green, on the step a person is doing now.
  nodeDone: { backgroundColor: colors.text, borderColor: colors.text },
  nodeNow: { borderColor: colors.text },
  nodeStopped: { opacity: 0.4 },
  line: { flex: 1, width: 2, minHeight: 22, marginVertical: 3, borderRadius: 1, backgroundColor: colors.border },
  lineDone: { backgroundColor: colors.text },
  stepWords: { flex: 1, gap: 2, paddingBottom: spacing.lg },
  // Dec 22 polish: the card's own padding closes it; with the step's as well the foot had twice the air of the head.
  stepWordsLast: { paddingBottom: 0 },
  stepTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepTitle: { ...typography.body, ...font('600'), color: colors.text },
  stepTitleLater: { color: colors.textMuted, ...font('500') },
  nowTag: { ...typography.caption, ...font('600'), letterSpacing: 0.3, color: colors.brand },
  stepNote: { ...typography.small, color: colors.textFaint, lineHeight: 18 },
  meanwhile: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, borderRadius: radius.md },
  // The studio's own grey disc and ink icon.
  meanwhileMark: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  meanwhileTitle: { ...typography.bodyStrong, color: colors.text },
  actions: { marginTop: spacing.sm },
});
