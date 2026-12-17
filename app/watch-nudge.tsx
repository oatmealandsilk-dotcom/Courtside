import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { setupLook } from '@/components/setup/SetupBits';
import { takeHandOver } from '@/components/sheetHandOver';
import { StatusShade } from '@/components/StatusShade';
import { Wash } from '@/components/Wash';
import { SessionCard } from '@/components/session/SessionCard';
import { TextAction } from '@/components/plain/Plain';
import { Avatar, Button, SegmentedControl } from '@/components/ui';
import type { User } from '@/data/types';
import { useAutoLog, type ConnectSource } from '@/features/activity/autoLog';
import { consentLine, savesOnConnect } from '@/features/activity/autoLogSharing';
import { isDemo } from '@/features/activity/flags';
import { noteNudgeShown, nudgeAsIphone, nudgeChoices, onwardHref } from '@/features/activity/sessionNudge';
import { connectAppleHealth } from '@/features/health/appleHealth';
import { SAMPLE_SESSION } from '@/features/welcome/sampleSession';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useGateSpace } from '@/lib/useGateSpace';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';

/** The sample card's rise: the page's one moment, then its numbers count up as it settles. */
const RISE = FadeInDown.delay(60).duration(420).easing(EASE_OUT);
const COUNT_AFTER = 60 + 420;
/**
 * Apple's Health sheet answered faster than this never came up: this iPhone answered it before (Apple asks once), so
 * Continue alone would have connected without a no beside it. Then the page asks here instead, with Not now. A person
 * answering Apple's sheet takes well over a second (it rises, they read, they tap); with no sheet it is a few ms.
 */
const NO_SHEET_MS = 500;

const NAME: Record<ConnectSource, string> = { 'apple-health': 'Apple Health', whoop: 'WHOOP', fitbit: 'Fitbit' };

/**
 * "Let your watch log it" (owner, Dec 16: "if someone cliciks session they should immediatly get a page that
 * nudges"; features/activity/sessionNudge). Comes up instead of a session page, once its turn, for a player with
 * nothing connected: what the watch does for them, the session card it would make (marked EXAMPLE, on their own name),
 * the people they can see already logging this way, the watches this phone can connect, one big button, and who
 * will see it, said before connecting (migration 193). Then the session page they tapped, whatever they pick.
 *
 *  - Android and the website: the button connects the chosen one; "Not now, log it myself" goes straight on.
 *  - iPhone and iPad with Apple Health (Apple's 5.1.1(iv)): Apple's own Health sheet comes next, so the one button
 *    says "Continue" and nothing closes the page or puts the sheet off (no Not now, no swipe back): sign-up's page,
 *    as Apple approved it. Apple's sheet is where the no is, and the session follows whatever the answer, or a
 *    failure. Where this iPhone answered Apple's sheet before (no sheet came), it asks here, with Not now.
 *
 * Health words are training information only, never medical advice.
 */
export default function WatchNudge() {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const win = useWindowDimensions();
  const { then } = useLocalSearchParams<{ then?: string }>();
  const onward = useMemo(() => onwardHref(then), [then]);
  const auto = useAutoLog();
  const { actions, currentUser, currentUserId, isGuest, autoLogSharing, posts, users, blockedIds, blockedMeIds } = useApp();
  const demo = isDemo(currentUserId);
  // What this phone can connect, decided once as the page opens, so its words and buttons never change under a finger.
  const [options] = useState<ConnectSource[]>(() => (auto.ready && !auto.connected && currentUserId && !isGuest ? nudgeChoices(auto) : []));
  const showing = options.length > 0 && !!onward;
  // Apple's sheet comes next: Continue only (an iPhone, or the demo website's ?nudge=iphone).
  const askFirst = options[0] === 'apple-health' && nudgeAsIphone();
  const [source, setSource] = useState<ConnectSource>(options[0] ?? 'apple-health');
  const [busy, setBusy] = useState(false);
  // This iPhone had answered Apple's sheet before, so none came: the choice is asked here instead.
  const [again, setAgain] = useState(false);
  const plainChoice = !askFirst || again;

  // Counted once it is on screen (features/activity/sessionNudge: three taps, then once a week).
  // A sheet that handed over to the session page this one stands in for (the Session sheet's Start): taken here, so
  // the session sheet after Not now rises as usual rather than opening already up at a height left behind.
  useEffect(() => { takeHandOver(); if (showing && currentUserId) noteNudgeShown(currentUserId); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Who already logs this way: the people behind the sessions that logged themselves in posts this player can
  // already see, newest first, never anyone blocked either way. Fewer than two: no row (never stand-in faces).
  const loggers = useMemo(() => {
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

  // The sample card takes the page's spare height, from 170 on an SE up to the feed's own tall card (4:5).
  const contentW = Math.min(win.width, 460) - spacing.xl * 2;
  const cardMax = Math.round(contentW * 1.25);
  const [room, setRoom] = useState(0);
  const cardH = Math.round(Math.max(170, Math.min(cardMax, room || win.height - 520)));

  if (!onward) return <Redirect href="/" />;
  // Nothing to connect here after all (connected meanwhile, an old link): straight on to the session.
  if (!showing) return <Redirect href={onward} />;

  const goOn = () => { if (onward) router.replace(onward); else goBack(); };

  const connect = async () => {
    if (busy) return;
    haptics.tap();
    setBusy(true);
    try {
      if (source === 'apple-health' && askFirst && !again && !demo) {
        // Apple's own Health sheet, where the no is. Timed: answered before on this iPhone, none comes.
        const asked = Date.now();
        await connectAppleHealth({ workouts: true });
        if (Date.now() - asked < NO_SHEET_MS) { setAgain(true); setBusy(false); return; }
      }
      if (source === 'fitbit') {
        await actions.turnOnTennis('fitbit');
        // The page said who sees it first, so connecting is the yes to it, as on the Health page (migration 193).
        if (savesOnConnect(autoLogSharing, 'fitbit')) void actions.setAutoLogSharing('mutuals');
      } else {
        await auto.connect(source, { told: source !== 'apple-health' });
      }
      showToast({
        title: `${NAME[source]} connected`,
        body: source === 'fitbit' ? 'Your past week’s tennis shows up in Notifications, ready to log.' : 'Your past week’s workouts show up in Notifications, ready to log.',
        icon: 'checkmark-circle-outline',
      });
      goOn();
    } catch (err) {
      showToast({ title: 'Couldn’t connect', body: err instanceof Error ? err.message : 'Try again in a moment.', icon: 'alert-circle-outline' });
      // Continue is the only way on before Apple's sheet: a failure still goes on to the session (Settings has it later).
      if (askFirst && !again) { goOn(); return; }
      setBusy(false);
    }
  };

  const firstName = currentUser?.name?.split(' ')[0] || undefined;
  const sample = { ...SAMPLE_SESSION, source };
  const first = (u: User) => u.name.split(' ')[0];
  const facesLine = loggers.length === 3 ? `${first(loggers[0])}, ${first(loggers[1])} and ${first(loggers[2])} log this way.`
    : loggers.length === 2 ? `${first(loggers[0])} and ${first(loggers[1])} log this way.` : '';
  // Who sees it, said before connecting (migration 193). WHOOP: friends see the tennis, so the other workouts are said
  // apart; Apple Health: only you until you choose, and what else Apple's sheet will ask for.
  const who = `${consentLine(auto.seenBy(source === 'fitbit' ? 'whoop' : source), currentUser, autoLogSharing)}${source === 'whoop' ? ' Other workouts only you see until you post one.' : ''}${source === 'apple-health' ? ' Apple Health also adds sleep, steps and food to your Health page.' : ''}`;
  const label = busy ? 'Connecting…' : plainChoice ? `Connect ${NAME[source]}` : 'Continue';

  return (
    <View style={styles.root}>
      <Wash height={setupLook.wash.height} strength={setupLook.wash.strength} />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: space.top, paddingBottom: spacing.lg }]} showsVerticalScrollIndicator={false}>
        <View style={styles.head}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2} style={styles.title}>Let your watch log it</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>Play with your watch on and your session logs itself, with its time, heart rate and calories. Nothing to type.</Text>
        </View>
        <Animated.View entering={RISE} style={styles.card} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
          <SessionCard session={sample} width={contentW} height={cardH} author={firstName} eyebrow="EXAMPLE · TODAY" showSource play countDelay={COUNT_AFTER} people={[]} accessibilityHint="An example, not a real session" />
        </Animated.View>
        {loggers.length ? (
          <View style={styles.faces} accessible accessibilityLabel={facesLine}>
            <View style={styles.stack}>
              {loggers.map((u, i) => (
                <View key={u.id} style={[styles.face, i > 0 && styles.faceOver]}>
                  <Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={28} />
                </View>
              ))}
            </View>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.facesText} numberOfLines={1}>{facesLine}</Text>
          </View>
        ) : null}
        {plainChoice && options.length > 1 ? (
          <View style={styles.pick}>
            <SegmentedControl<ConnectSource>
              segments={options.map((o) => ({ value: o, label: NAME[o] }))}
              value={source}
              onChange={(next) => { if (!busy) { haptics.tick(); setSource(next); } }}
              radio
              calm
              large
              accessibilityLabel="Your watch"
            />
          </View>
        ) : null}
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.who}>{who}</Text>
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: space.footer }]}>
        <Button full label={label} loading={busy} disabled={busy} onPress={() => { void connect(); }} accessibilityLabel={plainChoice ? `Connect ${NAME[source]}` : 'Continue to connect Apple Health'} />
        {plainChoice ? (
          <TextAction label="Not now, log it myself" tone="muted" disabled={busy} onPress={() => { haptics.untap(); goOn(); }} style={styles.notNow} />
        ) : (
          // Before Apple's sheet nothing closes the page: this line only says what comes next.
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.next}>Apple asks what to share, then your session opens.</Text>
        )}
      </View>
      <StatusShade wash={setupLook.wash} />
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.xl, maxWidth: 460, width: '100%', alignSelf: 'center' },
  head: { gap: spacing.sm },
  title: { ...setupLook.title },
  lead: { ...setupLook.lead },
  // Grows into the page's spare height (never below 170; minHeight 0 so the card drawn in it never props it open).
  // Any room past the card's own 4:5 is shared above and below it, never left as one gap under it.
  card: { marginTop: 20, flexGrow: 1, flexBasis: 170, minHeight: 0, justifyContent: 'center' },
  faces: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg },
  stack: { flexDirection: 'row' },
  // Each face ringed in the page's colour, so the overlap reads as three faces, not one shape.
  face: { borderRadius: 16, borderWidth: 2, borderColor: colors.bg },
  faceOver: { marginLeft: -8 },
  facesText: { ...typography.small, fontSize: 13, color: colors.textMuted, flex: 1 },
  pick: { marginTop: spacing.lg },
  who: { ...typography.small, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: spacing.lg },
  foot: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.xs, maxWidth: 460, width: '100%', alignSelf: 'center' },
  notNow: { alignSelf: 'center' },
  // The same height as Not now, so the button stands at one height whichever shows.
  next: { ...typography.small, fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center', minHeight: 44, paddingTop: spacing.sm },
});
