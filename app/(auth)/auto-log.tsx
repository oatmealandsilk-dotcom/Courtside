import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Redirect, router } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { EASE_OUT } from '@/theme/motion';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SetupFooter, SetupProgress, setupLook, useFootEdge } from '@/components/setup/SetupBits';
import { useSetupCount } from '@/features/onboarding/setupCount';
import { useStaysPut } from '@/components/setup/StepSwipe';
import { useBrowserBack } from '@/lib/goBack';
import { ONBOARDING_V2 } from '@/features/onboarding/onboardingV2';
import { catchSecondTap } from '@/components/ConfirmHost';
import { StatusShade } from '@/components/StatusShade';
import { Wash } from '@/components/Wash';
import { SessionCard } from '@/components/session/SessionCard';
import { Avatar } from '@/components/ui';
import { SAMPLE_SESSION } from '@/features/welcome/sampleSession';
import type { User } from '@/data/types';
import { useAutoLog, type AutoLogSource } from '@/features/activity/autoLog';
import { consentLine } from '@/features/activity/autoLogSharing';
import { useApp } from '@/store/AppContext';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useGateSpace } from '@/lib/useGateSpace';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, lift, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { AskPage } from '@/features/onboarding/ask/AskPage';
import { ASK_PAGES } from '@/features/onboarding/ask/switch';
import { corner } from '@/theme/look';
// The iPhone has no Activities page with Discover in the Feed's place: its watch card is on Profile (sweep, Nov 30).
import { DISCOVER } from '@/features/community/communityMapLook';

const enter = (i: number) => FadeInDown.delay(80 + i * 80).duration(420).easing(EASE_OUT);
/** When the sample card's count starts, from the page's first frame: once its entry (enter(1), 160 + 420ms) has settled. */
const COUNT_AFTER = 80 + 80 + 420;

/** How long the page waits to hear the server's switches before moving on without them. */
const WAIT_MS = 3000;

/**
 * Setup's last step, before the first-move page (owner, Oct 6: a friend who
 * had worked out that day joined and got no "log activity" row, because
 * nothing ever asked him to connect Apple Health). One card: connect Apple
 * Health (an iPhone) or WHOOP (where it is switched on), or Not now. Once,
 * never again: after Not now it waits as a slim row at the top of
 * Activities, and on the Health page (features/activity/autoLog).
 *
 * Nothing to offer here (Android, a browser, or already connected): the
 * page steps straight on to the first-move page.
 */
export default function AutoLog() {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const foot = useFootEdge();
  const auto = useAutoLog();
  const { currentUser, currentUserId, autoLogSharing, posts, users, blockedIds, blockedMeIds } = useApp();
  const win = useWindowDimensions();
  // The sample card counts up once (owner, Oct 29: "5 should have the counting up animation"), as a Feed card does:
  // on from its first frame, so its numbers wait at zero while the card rises (never shown in full first, then
  // falling back to 0), and the count starts as the card's own entry settles (COUNT_AFTER). Nothing on this page
  // ever turns it off and on again, so a redraw (the card's measured height, the consent line arriving) never re-counts.
  // Who already logs this way (round 2): the people behind the tennis that logged itself in posts this player can
  // already see (the server's audience rules, teen rules included, already applied to what was loaded), newest
  // first, never anyone blocked either way. Fewer than two: no row (never a count, never stand-in faces).
  const loggers = useMemo(() => {
    if (!ONBOARDING_V2) return [] as User[];
    const byId = new Map(users.map((u) => [u.id, u]));
    const seen = new Set<string>();
    const out: User[] = [];
    [...posts].filter((p) => p.autoLogged && !!p.session && p.authorId !== currentUserId && !blockedIds.includes(p.authorId) && !blockedMeIds.includes(p.authorId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .forEach((p) => {
        const u = byId.get(p.authorId);
        if (!u || seen.has(u.id) || out.length >= 3) return;
        seen.add(u.id);
        out.push(u);
      });
    return out.length >= 2 ? out : [];
  }, [posts, users, currentUserId, blockedIds, blockedMeIds]);
  const [busy, setBusy] = useState<AutoLogSource | null>(null);
  // Round 2 review: the sample card takes the page's spare height (no empty middle above the buttons), from 170 on an
  // SE up to the feed's own tall card (4:5). Its slot grows into the room left and is measured; a guess from the window until then.
  const contentW = Math.min(win.width, 460) - spacing.xl * 2;
  const cardMax = Math.round(contentW * 1.25);
  const [room, setRoom] = useState(0);
  const cardH = Math.round(Math.max(170, Math.min(cardMax, room || win.height - 500)));
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGaveUp(true), WAIT_MS); return () => clearTimeout(t); }, []);

  // The next page's own button stands right where this one's did: a double tap's second is let go (catchSecondTap).
  const onward = () => { router.replace('/first-move'); catchSecondTap(); };
  // Apple's 5.1.1(iv) (build 22 review, Nov 12): on an iPhone or iPad offering Apple Health, this page comes right
  // before Apple's Health sheet, so it may not let anyone close it or put the sheet off. Its one button, Continue,
  // always goes on to Apple's sheet (where a no is given), and the page moves on whatever the answer: no Not now and
  // no WHOOP beside it here (WHOOP stays on the Health page). Android, a browser and WHOOP alone are as they were.
  const askFirst = Platform.OS === 'ios' && auto.apple;
  // Until the switches are known (auto.known), an iPhone shows no Not now either: Apple Health may yet be on offer,
  // and a Not now there would skip Apple's sheet (5.1.1(iv)) or show and then vanish.
  // Decided once: a card on screen stays (connecting from it must not bounce the page away mid-tap).
  const offering = auto.ready && !auto.connected && (auto.apple || auto.whoop);
  const [shown, setShown] = useState(false);
  useEffect(() => { if (offering) setShown(true); }, [offering]);
  // Setup's one step count (Oct 20 sweep). Not counted where it steps straight past itself (most browsers).
  const setupCount = useSetupCount('auto-log', true, shown || offering);
  // The browser's Back stays here: the page under this one is setup's start, which would skip the rest of setup.
  useBrowserBack(() => true, shown || offering);
  useStaysPut();
  // Nothing this phone could connect (Android or a browser, WHOOP not switched on): straight on, with no page flashing first.
  if (!shown && !offering && (auto.ready || gaveUp || (auto.known && !auto.apple && !auto.whoop))) return <Redirect href="/first-move" />;

  const connect = async (source: AutoLogSource) => {
    if (busy) return;
    haptics.tap();
    setBusy(source);
    try {
      // The card said who sees the tennis that logs itself (migration 193): connecting WHOOP when it said friends is the
      // yes to it. With Apple Health on the card too, it said Apple Health's words, so nothing is chosen here.
      await auto.connect(source, { told: !auto.apple });
      // The week's workouts are being read now; each one found lands in Notifications, ready to log.
      showToast({ title: source === 'whoop' ? 'WHOOP connected' : 'Apple Health connected', body: 'Your past week’s workouts show up in Notifications, ready to log.', icon: 'checkmark-circle-outline' });
      onward();
    } catch (err) {
      showToast({ title: 'Couldn’t connect', body: err instanceof Error ? err.message : 'Try again in a moment.', icon: 'alert-circle-outline' });
      // With Continue the only way on, a failure still moves on (Apple Health can be connected later from the Health page).
      if (askFirst) { onward(); return; }
      setBusy(null);
    }
  };

  if (ONBOARDING_V2) {
    // Round 2 (Oct 29, owner: "3 and 5 specifically need to push more for ppl to put in information and connect"):
    // what they get, shown, not said. The feed's own sideways session card with sample numbers on their own name,
    // marked EXAMPLE; the real people already logging this way, when there are any; then who sees it, as before.
    const firstName = currentUser?.name?.split(' ')[0] || undefined;
    const sample = { ...SAMPLE_SESSION, source: auto.apple || !auto.whoop ? 'apple-health' as const : 'whoop' as const };
    const first = (u: User) => u.name.split(' ')[0];
    const facesLine = loggers.length === 3 ? `${first(loggers[0])}, ${first(loggers[1])} and ${first(loggers[2])} log this way.` : loggers.length === 2 ? `${first(loggers[0])} and ${first(loggers[1])} log this way.` : '';
    const ready = shown || offering;
    const said = (
      <>
        {loggers.length ? (
          <Animated.View entering={enter(2)} style={styles.v2Faces} accessible accessibilityLabel={facesLine}>
            <View style={styles.v2Stack}>
              {loggers.map((u, i) => (
                <View key={u.id} style={[styles.v2Face, i > 0 && styles.v2FaceOver]}>
                  <Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={28} />
                </View>
              ))}
            </View>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2FacesText} numberOfLines={1}>{facesLine}</Text>
          </Animated.View>
        ) : null}
        {ready ? (
          <Animated.Text entering={enter(2)} style={styles.v2Who}>
            {consentLine(auto.seenBy(auto.apple ? 'apple-health' : 'whoop'), currentUser, autoLogSharing)} Other workouts only you see until you post one.{auto.apple ? ' Also adds sleep, steps and food to your Health page.' : ''}
          </Animated.Text>
        ) : <View style={styles.v2WhoWaiting}><ActivityIndicator color={colors.textFaint} /></View>}
      </>
    );
    const footer = (under: boolean) => (
      <SetupFooter
        edge={under}
        primary={askFirst
          ? { label: busy === 'apple-health' ? 'Connecting…' : 'Continue', loading: busy === 'apple-health' || !ready, disabled: !!busy, onPress: () => { void connect('apple-health'); } }
          : auto.apple || !auto.whoop
          ? { label: busy === 'apple-health' ? 'Connecting…' : 'Connect Apple Health', loading: busy === 'apple-health' || !ready, disabled: !!busy || !auto.apple, onPress: () => { void connect('apple-health'); } }
          : { label: busy === 'whoop' ? 'Connecting…' : 'Connect WHOOP', loading: busy === 'whoop', disabled: !!busy, onPress: () => { void connect('whoop'); } }}
        secondary={!askFirst && auto.apple && auto.whoop ? { label: busy === 'whoop' ? 'Connecting…' : 'Connect WHOOP', loading: busy === 'whoop', disabled: !!busy, onPress: () => { void connect('whoop'); } } : undefined}
        link={askFirst || (Platform.OS === 'ios' && !auto.known) ? undefined : { label: 'Not now', onPress: onward, disabled: !!busy }}
      />
    );
    if (ASK_PAGES) {
      return (
        <AskPage
          count={setupCount}
          step="auto-log"
          title="Log tennis automatically"
          lead="Your past week comes in first."
          foot={footer}
        >
          <SessionCard session={sample} width={contentW} height={Math.round(Math.max(170, Math.min(250, win.height * 0.25)))} author={firstName} eyebrow="EXAMPLE · TODAY" showSource play countDelay={COUNT_AFTER - 120} people={[]} accessibilityHint="An example, not a real session" />
          {said}
        </AskPage>
      );
    }
    return (
      <View style={styles.root}>
        <Wash height={setupLook.wash.height} strength={setupLook.wash.strength} />
        <ScrollView {...foot.scroll} contentContainerStyle={[styles.scroll, styles.v2Scroll, { paddingTop: setupCount ? space.header : space.top, paddingBottom: spacing.xl }]}>
          {setupCount ? <Animated.View entering={enter(0)} style={styles.v2Bar}><SetupProgress count={setupCount} /></Animated.View> : null}
          <Animated.View entering={enter(0)} style={styles.head}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2} style={styles.title}>Your tennis, logged for you</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2Lead}>Connect once. Your past week comes in first, then every hit logs itself.</Text>
          </Animated.View>
          <Animated.View entering={enter(1)} style={[styles.v2Card, { maxHeight: cardMax }]} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
            <SessionCard session={sample} width={contentW} height={cardH} author={firstName} eyebrow="EXAMPLE · TODAY" showSource play countDelay={COUNT_AFTER - 120} people={[]} accessibilityHint="An example, not a real session" />
          </Animated.View>
          {said}
          {/* Dec 22 polish: on a tall phone the card's slot grew past the card's own 4:5 height, and the spare
              opened up between the card and the line that belongs under it. The slot now stops at the card's
              most (maxHeight above) and the rest settles here, at the foot, over the buttons. */}
          <View style={styles.v2Spare} />
        </ScrollView>
        <Animated.View entering={enter(3)}>
          {footer(foot.under)}
        </Animated.View>
        <StatusShade wash={setupLook.wash} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {/* The sign-up redraw (ONBOARDING_V2): a flat page, the bar at setup's one height. */}
      {ONBOARDING_V2 ? null : <Wash height={420} />}
      <ScrollView {...foot.scroll} contentContainerStyle={[styles.scroll, { paddingTop: ONBOARDING_V2 && setupCount ? space.header : space.top, paddingBottom: spacing.xl }]}>
        {setupCount ? <Animated.View entering={enter(0)}><SetupProgress count={setupCount} /></Animated.View> : null}
        <Animated.View entering={enter(0)} style={styles.head}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>Log your tennis automatically</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>Connect once. Every hit, match and workout shows up ready to log.</Text>
        </Animated.View>

        <Animated.View entering={enter(1)} style={ONBOARDING_V2 ? styles.cardV2 : styles.card}>
          {!shown && !offering ? (
            <View style={styles.waiting}><ActivityIndicator color={colors.textFaint} /></View>
          ) : (
            <View>
              <View style={styles.cardHead}>
                {ONBOARDING_V2 ? null : <View style={styles.tile}><Ionicons name="pulse" size={20} color={colors.brand} /></View>}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardTitle}>Your workouts, ready to log</Text>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardBody}>The last 7 days come in first. {consentLine(auto.seenBy(auto.apple ? 'apple-health' : 'whoop'), currentUser, autoLogSharing)} Other workouts only you see until you post one.{auto.apple ? ' Apple Health also shares their heart rate, plus sleep, steps and food (calories, protein, carbs, fat) for your Health page.' : ''}</Text>
                </View>
              </View>
            </View>
          )}
        </Animated.View>

        <Animated.Text entering={enter(2)} style={styles.foot}>{DISCOVER ? 'You can connect later in Settings.' : 'You can connect later from Activities or Settings.'}</Animated.Text>
      </ScrollView>
      {/* Setup's bottom, the same on every setup page (Oct 20 sweep): the connect button full width, Not now as a word under it. */}
      <Animated.View entering={enter(3)}>
        <SetupFooter
          edge={foot.under}
          primary={askFirst
            ? { label: busy === 'apple-health' ? 'Connecting…' : 'Continue', loading: busy === 'apple-health' || (!shown && !offering), disabled: !!busy, onPress: () => { void connect('apple-health'); } }
            : auto.apple || !auto.whoop
            ? { label: busy === 'apple-health' ? 'Connecting…' : 'Connect Apple Health', loading: busy === 'apple-health' || (!shown && !offering), disabled: !!busy || !auto.apple, onPress: () => { void connect('apple-health'); } }
            : { label: busy === 'whoop' ? 'Connecting…' : 'Connect WHOOP', loading: busy === 'whoop', disabled: !!busy, onPress: () => { void connect('whoop'); } }}
          secondary={!askFirst && auto.apple && auto.whoop ? { label: busy === 'whoop' ? 'Connecting…' : 'Connect WHOOP', loading: busy === 'whoop', disabled: !!busy, onPress: () => { void connect('whoop'); } } : undefined}
          link={askFirst || (Platform.OS === 'ios' && !auto.known) ? undefined : { label: 'Not now', onPress: onward, disabled: !!busy }}
        />
      </Animated.View>
      <StatusShade wash={ONBOARDING_V2 ? undefined : { height: 420 }} />
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingHorizontal: spacing.xl, gap: spacing.xl, maxWidth: 460, width: '100%', alignSelf: 'center' },
  head: { gap: spacing.sm },
  title: { ...typography.display, color: colors.text },
  lead: { ...typography.body, color: colors.textMuted, lineHeight: 22 },
  // The same card as the first-move page's.
  card: { ...lift, borderRadius: corner(20), backgroundColor: colors.surface, overflow: 'hidden', padding: spacing.lg },
  waiting: { height: 120, alignItems: 'center', justifyContent: 'center' },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tile: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { ...typography.heading, color: colors.text },
  cardBody: { ...typography.small, color: colors.textMuted, lineHeight: 19 },
  foot: { ...typography.small, color: colors.textFaint, textAlign: 'center' },
  // The redraw (ONBOARDING_V2): a plain hairline inset card, words only.
  cardV2: { ...setupLook.inset, padding: spacing.lg },
  // Round 2.
  v2Scroll: { gap: 0, flexGrow: 1 },
  v2Bar: { marginBottom: setupLook.titleGap },
  v2Lead: { ...setupLook.lead },
  // Grows into the page's spare height (never below 170, minHeight 0 so the card drawn in it never props it open).
  v2Card: { marginTop: 20, flexGrow: 1, flexBasis: 170, minHeight: 0 },
  // Takes only what the card (capped at its 4:5 height) leaves: a hair of grow, so the card is always served first.
  v2Spare: { flexGrow: 0.0001 },
  v2Faces: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg },
  v2Stack: { flexDirection: 'row' },
  // Each face ringed in the page's colour, so the overlap reads as three faces, not one shape.
  v2Face: { borderRadius: 16, borderWidth: 2, borderColor: colors.bg },
  v2FaceOver: { marginLeft: -8 },
  v2FacesText: { ...typography.small, fontSize: 13, color: colors.textMuted, flex: 1 },
  v2Who: { ...typography.small, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: spacing.lg },
  v2WhoWaiting: { marginTop: spacing.lg, height: 54, alignItems: 'flex-start', justifyContent: 'center' },
});
