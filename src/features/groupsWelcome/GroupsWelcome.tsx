import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { CourtSpinner } from '@/components/CourtSpinner';
import { SetupFooter } from '@/components/setup/SetupBits';
import type { ID } from '@/data/types';
import { SHORT_DATE, inWords } from '@/lib/format';
import { weekStart } from '@/features/commit/week';
import { replaceWithStart } from '@/features/navigation/startTab';
import { ASK_MEASURE, AskPage } from '@/features/onboarding/ask/AskPage';
import { startsIn } from '@/features/practiceGroup/practiceGroup';
import { goBack } from '@/lib/goBack';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useApp } from '@/store/AppContext';
import { buttonShape, colors, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { DayColumns } from './DayColumns';
import { PEOPLE_NEEDED, welcomeDone } from './groupsWelcome';
import { People } from './People';
import { HELLO } from './photos';
import { PromisePage } from './PromisePage';
import { Memories, Streak, Weeks } from './Story';

type Step = 'hello' | 'people' | 'days' | 'promise' | 'streak' | 'weeks' | 'memories' | 'home' | 'none';
/** The pages the line at the top counts. */
const COUNTED: Step[] = ['people', 'days', 'promise', 'streak', 'weeks', 'memories'];

const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/**
 * The welcome to Groups (features/groupsWelcome): your people, the days you will play, the promise held until it fills the
 * screen, then what keeping it leads to, and your group's own page. With `days` (a group's id) it is only the picking of
 * days, from the week board on that group's page.
 */
export default function GroupsWelcome() {
  const { days: editing } = useLocalSearchParams<{ days?: string }>();
  const { currentUserId: me, currentUser, users, feedGroups, feedGroupsOn, practiceGroup, practicePlans, feedGroupSentInvites, actions } = useApp();
  const styles = useThemedStyles(styleDefinitions);
  const [step, setStep] = useState<Step>(editing ? 'days' : 'hello');
  const [groupId, setGroupId] = useState<ID | null>(editing ?? null);
  /** Who a link or an invite went to from here, for their faces before they answer. */
  const [links, setLinks] = useState(0);
  const [picked, setPicked] = useState<number[] | null>(null);
  const [when, setWhen] = useState<'now' | 'next'>('next');
  const left = useRef(false);

  useEffect(() => { if (me) { void actions.loadFeedGroups(); void actions.loadPracticeGroup(); } }, [me]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (groupId) void actions.loadPracticePlans(groupId); }, [groupId]); // eslint-disable-line react-hooks/exhaustive-deps

  const group = feedGroups.find((g) => g.id === groupId);
  const unknown = (group?.members ?? []).map((m) => m.id).filter((id) => id !== me && !users.some((u) => u.id === id)).join();
  useEffect(() => { if (unknown) void actions.loadPeople(unknown.split(',')); }, [unknown]); // eslint-disable-line react-hooks/exhaustive-deps

  const first = (id: ID) => users.find((u) => u.id === id)?.name.split(' ')[0] ?? 'A friend';
  const members = (group?.members ?? []).map((m) => m.id).filter((id) => id !== me);
  const invited = (groupId ? feedGroupSentInvites[groupId] ?? [] : []).filter((id) => !members.includes(id));
  const crew = [...members, ...invited];

  /** Into the app, on its start page or with one page open over it. */
  const enter = (over?: Parameters<typeof router.push>[0]) => {
    if (left.current) return;
    left.current = true;
    welcomeDone(me);
    replaceWithStart();
    if (over) setTimeout(() => router.push(over), 400);
  };

  if (!me || !currentUser) return <View style={styles.root} />;
  const count = !editing && COUNTED.includes(step) ? { index: COUNTED.indexOf(step), total: COUNTED.length } : null;
  const go = (to: Step) => () => setStep(to);

  if (step === 'hello') return <Hello onStart={go('people')} />;
  if (step === 'none') {
    return (
      <AskPage count={null} step={step} title="No group yet? Start here" lead={`You don’t need ${PEOPLE_NEEDED === 2 ? 'two people' : 'people'} today. You can add them any time.`} onBack={go('people')}
        foot={(edge) => <SetupFooter edge={edge} primary={{ label: 'Not now, open CourtSide', onPress: () => enter() }} link={{ label: 'Back to adding people', onPress: go('people') }} />}>
        <View>
          <Way first title="Find a group near you" words="See the groups looking for more players" onPress={() => enter('/find-groups')} />
          <Way title="Meet people first" words="Join an open hit, then add who you liked playing with" onPress={() => enter()} />
          <Way title="Send a friend an invite" words="Start a group once they’re on CourtSide" onPress={() => enter('/invite')} />
        </View>
      </AskPage>
    );
  }
  if (step === 'people') {
    return <People count={count} groupId={groupId} onGroup={setGroupId} links={links} onLink={() => setLinks((n) => n + 1)} onBack={go('hello')} onNext={go('days')} onNobody={go('none')} />;
  }

  // A group opened from its own page may still be on its way.
  if (!group) {
    return feedGroupsOn === null || !editing ? <View style={[styles.root, styles.middle]}><CourtSpinner size={28} /></View>
      : <AskPage count={null} step="gone" title="This group isn’t here anymore" onBack={() => goBack('/groups')} foot={() => <SetupFooter primary={{ label: 'Go to Groups', onPress: () => router.replace('/groups') }} />} />;
  }

  // The week being picked: this one on a Monday, else the next, as a promise made now would start (startsIn).
  const week = startsIn() === 'now' ? 'now' : 'next';
  const rows = practicePlans && practicePlans !== 'off' && practicePlans.groupId === group.id ? practicePlans.rows : [];
  const mine = rows.find((r) => r.id === me);
  const days = picked ?? mine?.next ?? mine?.now ?? [];
  const others = rows.flatMap((r) => { const d = r.id === me ? null : r[week]; return d?.length ? [{ id: r.id, days: d }] : []; });

  if (step === 'days') {
    const monday = weekStart();
    if (week === 'next') monday.setDate(monday.getDate() + 7);
    // The day you share with the most of them.
    const shared = days.map((d) => ({ d, who: others.filter((o) => o.days.includes(d)).map((o) => first(o.id)) })).filter((x) => x.who.length).sort((a, b) => b.who.length - a.who.length)[0];
    const seen = currentUser.ageGroup === 'adult' ? `People in ${group.name} can see your days.` : 'Only people you follow who follow you back can see your days.';
    return (
      <AskPage count={count} step={step} title="Which days are you playing?"
        lead={`Tap your days, from Monday ${inWords(monday, SHORT_DATE)}. ${others.length ? 'Your group’s are already in.' : 'Your group picks theirs too.'}`}
        onBack={editing ? () => goBack('/practice-group') : go('people')}
        foot={(edge) => <SetupFooter edge={edge} primary={{ label: 'Next', onPress: go('promise'), disabled: !days.length }} />}>
        <View style={styles.daysPage}>
          <DayColumns week={week} days={days} who={others} onToggle={(d) => setPicked(days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort((a, b) => a - b))} />
          <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${days.length} ${days.length === 1 ? 'day' : 'days'} on court`} style={styles.say}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.big}>{days.length}</Text>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.bigWord}>{days.length === 1 ? 'day on court' : 'days on court'}</Text>
          </View>
          {shared ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.shared}>{list(shared.who)} {shared.who.length > 1 ? 'are' : 'is'} playing {DAY_NAMES[shared.d - 1]} too.</Text> : null}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>Rain on Tuesday? Play Wednesday. It’s the number of days that counts. {seen}</Text>
        </View>
      </AskPage>
    );
  }
  if (step === 'promise') {
    return (
      <PromisePage key={days.join()} count={count} days={days.length} week={week} group={group} crew={crew.map(first)} waiting={!members.length}
        onPromise={async () => { const got = await actions.setPracticePlan(group.id, days); setWhen(got); welcomeDone(me); return got; }}
        onBack={go('days')} onDone={() => { if (editing) goBack('/practice-group'); else setStep('streak'); }} />
    );
  }
  if (step === 'streak') return <Streak count={count} me={currentUser} others={crew.map((id) => users.find((u) => u.id === id)).filter((u) => !!u).slice(0, 2)} onBack={go('days')} onNext={go('weeks')} />;
  if (step === 'weeks') return <Weeks count={count} onBack={go('streak')} onNext={go('memories')} />;
  if (step === 'memories') return <Memories count={count} onBack={go('weeks')} onNext={go('home')} />;

  const streak = practiceGroup && practiceGroup !== 'off' && practiceGroup.groupId === group.id ? practiceGroup.streak : 0;
  const quiet = members.filter((id) => !rows.some((r) => r.id === id && r[when]?.length)).concat(invited).map(first);
  return (
    <AskPage count={null} step={step} title={group.name}
      foot={(edge) => <SetupFooter edge={edge} primary={{ label: 'Set up the first hit', onPress: () => enter({ pathname: '/hit-request/new', params: { group: group.id } }) }} secondary={{ label: 'Open CourtSide', onPress: () => enter() }} />}>
      <View style={styles.home}>
        <View style={styles.stats}>
          <Stat n={streak} words="week streak" />
          <Stat n={group.members.length} words={group.members.length === 1 ? 'player' : 'players'} />
          <Stat n={days.length} words={days.length === 1 ? 'day you promised' : 'days you promised'} />
        </View>
        <View style={styles.part}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>{when === 'now' ? 'This week' : 'Next week'}</Text>
          <DayColumns week={when} who={[{ id: me, days }, ...rows.flatMap((r) => { const d = r.id === me ? null : r[when]; return d?.length ? [{ id: r.id, days: d }] : []; })]} />
          {quiet.length ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>Waiting for {quiet.length > 3 ? `${quiet.length} people` : list(quiet)} to pick their days.</Text> : null}
        </View>
        <View style={styles.part}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>Memories</Text>
          <View style={styles.slot}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>Your next hit goes here</Text></View>
        </View>
      </View>
    </AskPage>
  );
}

/** The first page: two players walking on, whole, and one button. */
function Hello({ onStart }: { onStart: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const still = useReducedMotion();
  const rise = (i: number) => (still ? undefined : FadeInDown.delay(120 + i * 110).duration(620).easing(EASE_OUT));
  return (
    <View style={styles.photoPage}>
      <StatusBar style="light" animated />
      <Image source={HELLO} accessibilityLabel="Two players walking onto an indoor court" style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ left: '38%', top: '100%' }} priority="high" />
      <View style={[styles.helloWords, { paddingTop: space.top + spacing.sm }]}>
        <Animated.View entering={rise(0)}><Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CHROME} style={styles.hello}>Welcome{'\n'}to Groups</Text></Animated.View>
        <Animated.View entering={rise(1)}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.helloLead}>Keep your people coming back.</Text></Animated.View>
      </View>
      <View style={[styles.helloFoot, { paddingBottom: space.footer }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Start" onPress={onStart} style={({ pressed }) => [styles.white, pressed && styles.dim]}><Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.whiteWords}>Start</Text></Pressable>
      </View>
    </View>
  );
}

function Stat({ n, words }: { n: number; words: string }) {
  const styles = useThemedStyles(styleDefinitions);
  return <View accessible style={styles.stat}><Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.statNumber}>{n}</Text><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.statWords}>{words}</Text></View>;
}

function Way({ title, words, first = false, onPress }: { title: string; words: string; first?: boolean; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [styles.way, !first && styles.line, pressed && styles.dim]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>{title}</Text>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{words}</Text>
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  middle: { alignItems: 'center', justifyContent: 'center' },
  daysPage: { gap: spacing.lg },
  say: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  big: { ...typography.display, fontSize: 64, lineHeight: 70, color: colors.brand, fontVariant: ['tabular-nums'] },
  bigWord: { ...typography.display, fontSize: 20, lineHeight: 26, color: colors.brand },
  shared: { ...typography.body, fontSize: 16, lineHeight: 23, color: colors.text },
  quiet: { ...typography.small, lineHeight: 19, color: colors.textMuted },
  home: { gap: spacing.xl },
  stats: { flexDirection: 'row', gap: spacing.xl },
  stat: { flexShrink: 1 },
  statNumber: { ...typography.display, fontSize: 32, lineHeight: 38, color: colors.brand, fontVariant: ['tabular-nums'] },
  statWords: { ...typography.small, color: colors.brand },
  part: { gap: spacing.md },
  section: { ...typography.bodyStrong, color: colors.text },
  slot: { minHeight: 84, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  way: { paddingVertical: spacing.lg, gap: 2 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  dim: { opacity: PRESS_DIM },
  // On the photo: its own blue while it loads, and white words, on every theme.
  photoPage: { flex: 1, backgroundColor: '#2F5F73', justifyContent: 'space-between' },
  helloWords: { width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl },
  hello: { ...typography.display, fontSize: 40, lineHeight: 43, color: '#FFFFFF' },
  helloLead: { ...typography.body, fontSize: 17, lineHeight: 24, color: '#FFFFFF', marginTop: spacing.sm },
  helloFoot: { width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl },
  white: { height: 48, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  whiteWords: { ...typography.bodyStrong, color: '#1C5835' },
});
