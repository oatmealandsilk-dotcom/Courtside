import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SetupFooter, SetupProgress, setupLook, useFootEdge } from '@/components/setup/SetupBits';
import { StatusShade } from '@/components/StatusShade';
import { Wash } from '@/components/Wash';
import { Avatar, Field } from '@/components/ui';
import type { ID } from '@/data/types';
import { CREW_MIN_OTHERS, GOAL_MAX, GOAL_MIN, clampGoal, crewLockOn, saveMyCrew } from '@/features/crew/crew';
import { demoInviteSent, useCrew } from '@/features/crew/useCrew';
import { timesWords } from '@/features/commit/week';
import { InvitePeople, useSendGroupInvites } from '@/features/groups/create/InvitePeople';
import { NAME_MAX, NAME_MIN, tidyGroupName } from '@/store/feedGroups';
import { replaceWithStart } from '@/features/navigation/startTab';
import { useSetupCount } from '@/features/onboarding/setupCount';
import { townLabel } from '@/features/players/nearMe';
import * as haptics from '@/lib/haptics';
import { shareLink } from '@/lib/shareLink';
import { shareOutside } from '@/lib/shareOutside';
import { show as showToast } from '@/lib/toast';
import { useGateSpace } from '@/lib/useGateSpace';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';

const enter = (i: number) => FadeInDown.delay(80 + i * 80).duration(420).easing(EASE_OUT);

type Stage = 'name' | 'invite' | 'wait';

/**
 * Setup's crew page (Dec 23 experiment, owner: "the only way they can get in is if they refer to other people and
 * start a group with them too … not final"; features/crew). Three steps on one page, like Latent's study groups:
 *   1. Start your crew: a name and your number for the week ("3 times a week").
 *   2. Bring your people: the crew's link, and people you follow to tick (the same invite step as Start a group).
 *   3. Waiting for your crew: you, and an empty seat for each person still to come, filling as they join; then
 *      "Your crew is in" and the app opens. With the lock off (crewLockOn), Continue is there from the start.
 * The crew is a feed group (hidden from Find groups, open to its link), so everything a group has works already.
 */
export default function CrewStart() {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const foot = useFootEdge();
  const { currentUser, currentUserId, actions } = useApp();
  const setupCount = useSetupCount('crew', true);
  const crew = useCrew();
  const send = useSendGroupInvites();
  const locked = crewLockOn();

  // A town in the name only for a known adult: a teen's town is never shown (migration 190).
  const town = currentUser?.ageGroup === 'adult' ? townLabel(currentUser.location) : '';
  const ideas = useMemo(() => [town ? `${town} hitters` : 'Weekend hitters', 'Doubles four', 'Early birds'].filter(Boolean), [town]);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState(() => clampGoal(currentUser?.profile?.sessionsPerWeek ?? 3));
  const [stage, setStage] = useState<Stage>('name');
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<ID[]>([]);

  // A crew already started on this phone (back on this page after the app closed): straight to waiting for it.
  useEffect(() => { if (crew && stage === 'name') setStage('wait'); }, [crew]); // eslint-disable-line react-hooks/exhaustive-deps

  const clean = tidyGroupName(name);
  const nameOk = clean.length >= NAME_MIN && clean.length <= NAME_MAX;

  const start = async () => {
    if (!currentUserId || !nameOk || busy) return;
    setBusy(true);
    try {
      const id = await actions.createFeedGroup({ name: clean, description: `Our crew. Everyone plays their number each week.`, ask: false, discoverable: false });
      await saveMyCrew(currentUserId, { groupId: id, goal, since: new Date().toISOString() });
      haptics.commit();
      setStage('invite');
    } catch (e) {
      showToast({ title: e instanceof Error ? e.message : 'That didn’t go through', body: 'Check your connection and try again.', icon: 'alert-circle-outline' });
    } finally {
      setBusy(false);
    }
  };

  const invite = async () => {
    if (!crew) return;
    if (picked.length) {
      setBusy(true);
      const out = await send({ id: crew.group.id, name: crew.group.name }, picked);
      setBusy(false);
      if (!out.ok) { showToast({ title: 'The invites didn’t go', body: out.error, icon: 'alert-circle-outline' }); return; }
      setPicked([]);
    }
    demoInviteSent(crew.group.id, crew.members.map((m) => m.id));
    setStage('wait');
  };

  const shareAgain = async () => {
    if (!crew) return;
    try { await shareOutside(`Join ${crew.group.name} on CourtSide`, shareLink('group', crew.group.id, currentUser?.handle)); } catch { /* closed */ }
    demoInviteSent(crew.group.id, crew.members.map((m) => m.id));
  };

  const finish = () => { haptics.reward(); replaceWithStart(); };

  if (!currentUser) return <View style={styles.root} />;

  const head = (title: string, lead: string) => (
    <Animated.View key={title} entering={enter(0)} style={styles.head}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{title}</Text>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{lead}</Text>
    </Animated.View>
  );

  let body: React.ReactNode;
  let footer: React.ReactNode;

  if (stage === 'name' || !crew) {
    body = (
      <>
        {head('Start your crew', 'Everyone says “we should hit sometime”. A crew is how it actually happens: everyone plays their number each week, or the streak starts again.')}
        <Animated.View entering={enter(1)} style={styles.group}>
          <Field label="Crew name" value={name} onChangeText={setName} placeholder={ideas[0]} autoCapitalize="words" accessibilityLabel="Crew name" onSubmitEditing={() => { void start(); }} />
          <View style={styles.chips}>
            {ideas.map((idea) => (
              <Pressable key={idea} accessibilityRole="button" accessibilityLabel={`Name it ${idea}`} onPress={() => { haptics.tap(); setName(idea); }} style={({ pressed }) => [styles.chip, clean === idea && styles.chipOn, pressed && styles.pressed]}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.chipText, clean === idea && styles.chipTextOn]}>{idea}</Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>
        <Animated.View entering={enter(2)} style={styles.group}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>Your number this week</Text>
          <View style={styles.stepper}>
            <Stepper icon="remove" label="One fewer" disabled={goal <= GOAL_MIN} onPress={() => setGoal((g) => clampGoal(g - 1))} />
            <View style={styles.goalWords} accessibilityLiveRegion="polite">
              <Animated.Text key={goal} entering={ZoomIn.duration(220)} maxFontSizeMultiplier={TextScale.TITLE} style={styles.goalNumber}>{goal}</Animated.Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.goalUnit}>{goal === 1 ? 'session' : 'sessions'}</Text>
            </View>
            <Stepper icon="add" label="One more" disabled={goal >= GOAL_MAX} onPress={() => setGoal((g) => clampGoal(g + 1))} />
          </View>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hint}>Skipping a session is easy. Being the one who breaks the streak for everyone isn’t. Logged sessions count, Monday to Sunday.</Text>
        </Animated.View>
      </>
    );
    footer = <SetupFooter edge={foot.under} primary={{ label: 'Start the crew', onPress: () => { void start(); }, disabled: !nameOk, loading: busy }} />;
  } else if (stage === 'invite') {
    body = (
      <>
        {head('Bring your people', locked
          ? `Your crew starts when ${CREW_MIN_OTHERS} people join. CourtSide opens up as soon as they’re in.`
          : 'Send it to whoever you already hit with. The people who answer “you free Saturday?” are your crew.')}
        <Animated.View entering={enter(1)}>
          <InvitePeople groupId={crew.group.id} groupName={crew.group.name} picked={picked} onPicked={setPicked} />
        </Animated.View>
      </>
    );
    footer = <SetupFooter edge={foot.under} primary={{ label: picked.length ? `Invite ${picked.length}` : 'Next', onPress: () => { void invite(); }, loading: busy }} />;
  } else {
    const seats = Math.max(CREW_MIN_OTHERS + 1, crew.members.length);
    body = (
      <>
        {head(crew.full ? 'Your crew is in' : 'Waiting for your crew', crew.full
          ? `Week 1 starts now. You said ${timesWords(crew.saved.goal)}.`
          : `${crew.others} of ${CREW_MIN_OTHERS} joined. ${locked ? 'We’ll let you in the moment they do.' : 'You can look around while you wait.'}`)}
        <Animated.View entering={enter(1)} style={styles.seats} accessibilityLabel={`${crew.others} of ${CREW_MIN_OTHERS} joined`}>
          {Array.from({ length: seats }, (_, i) => {
            const who = crew.members[i];
            return (
              <View key={who?.id ?? `seat-${i}`} style={styles.seat}>
                {who ? (
                  <Animated.View entering={i ? ZoomIn.duration(320) : FadeIn}>
                    <Avatar uri={who.avatarUrl} name={who.name} seed={who.id} size={64} />
                  </Animated.View>
                ) : (
                  <View style={styles.emptySeat}><Ionicons name="person-add-outline" size={22} color={colors.textFaint} /></View>
                )}
                <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.seatName, !who && styles.seatWaiting]}>
                  {who ? (who.id === currentUserId ? 'You' : who.name.split(' ')[0]) : 'Waiting'}
                </Text>
              </View>
            );
          })}
        </Animated.View>
        <Animated.View entering={enter(2)} style={styles.rule} />
        <Animated.View entering={enter(3)} style={styles.group}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>{crew.group.name}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hint}>Everyone plays their number by Sunday night and the streak goes on. Anyone misses, it starts again at 0.</Text>
        </Animated.View>
      </>
    );
    footer = crew.full
      ? <SetupFooter edge={foot.under} primary={{ label: 'Let’s play', onPress: finish }} />
      : locked
        ? <SetupFooter edge={foot.under} primary={{ label: 'Send the link again', onPress: () => { void shareAgain(); } }} link={{ label: 'Invite more people', onPress: () => setStage('invite') }} />
        : <SetupFooter edge={foot.under} primary={{ label: 'Continue', onPress: finish }} link={{ label: 'Send the link again', onPress: () => { void shareAgain(); } }} />;
  }

  return (
    <View style={styles.root}>
      <Wash height={setupLook.wash.height} strength={setupLook.wash.strength} />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView {...foot.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.page, { paddingTop: setupCount ? space.header : space.top }]}>
          {setupCount ? <Animated.View entering={enter(0)} style={styles.bar}><SetupProgress count={setupCount} /></Animated.View> : null}
          {body}
        </ScrollView>
        {footer}
      </KeyboardAvoidingView>
      <StatusShade wash={setupLook.wash} />
    </View>
  );
}

function Stepper({ icon, label, disabled, onPress }: { icon: 'add' | 'remove'; label: string; disabled: boolean; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} hitSlop={6}
      onPress={() => { haptics.tap(); onPress(); }}
      style={({ pressed }) => [styles.step, disabled && styles.stepOff, pressed && styles.pressed]}>
      <Ionicons name={icon} size={22} color={colors.text} />
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1 },
  page: { flexGrow: 1, paddingHorizontal: spacing.xl, paddingBottom: spacing.xl, gap: setupLook.sectionGap, maxWidth: 460, width: '100%', alignSelf: 'center' },
  bar: { marginBottom: setupLook.titleGap - setupLook.sectionGap },
  head: { gap: spacing.sm },
  title: { ...setupLook.title },
  lead: { ...setupLook.lead },
  group: { gap: spacing.md },
  label: { ...typography.bodyStrong, color: colors.text },
  hint: { ...typography.small, color: colors.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { ...setupLook.chip },
  chipOn: { ...setupLook.chipOn },
  chipText: { ...setupLook.chipText },
  chipTextOn: { color: colors.brandInk },
  pressed: { opacity: 0.7 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.sm },
  step: { width: 48, height: 48, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  stepOff: { opacity: 0.35 },
  goalWords: { alignItems: 'center' },
  goalNumber: { ...typography.display, fontSize: 30, ...font('500'), color: colors.text, fontVariant: ['tabular-nums'] },
  goalUnit: { ...typography.small, color: colors.textMuted },
  seats: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl, paddingVertical: spacing.lg, flexWrap: 'wrap' },
  seat: { alignItems: 'center', gap: spacing.sm, width: 72 },
  emptySeat: { width: 64, height: 64, borderRadius: 32, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  seatName: { ...typography.small, ...font('500'), color: colors.text },
  seatWaiting: { color: colors.textFaint, ...font('400') },
  rule: { borderTopWidth: 1, borderStyle: 'dotted', borderColor: colors.border },
});
