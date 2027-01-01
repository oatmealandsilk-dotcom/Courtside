import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { CourtSpinner } from '@/components/CourtSpinner';
import { InkButton } from '@/components/plain/Plain';
import { SetupFooter } from '@/components/setup/SetupBits';
import type { ID } from '@/data/types';
import { SHORT_DATE, inWords } from '@/lib/format';
import { weekStart } from '@/features/commit/week';
import { replaceWithStart } from '@/features/navigation/startTab';
import { AskPage } from '@/features/onboarding/ask/AskPage';
import { startsIn } from '@/features/practiceGroup/practiceGroup';
import { goBack } from '@/lib/goBack';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { DayColumns } from './DayColumns';
import { PEOPLE_NEEDED, welcomeDone } from './groupsWelcome';
import { People } from './People';
import { PromisePage } from './PromisePage';
import { WeeksWall } from './WeeksWall';

type Step = 'hello' | 'people' | 'days' | 'promise' | 'home' | 'none';
/** The pages the line at the top counts. */
const COUNTED: Step[] = ['people', 'days', 'promise'];

const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const NUMBER: Record<number, string> = { 3: 'three', 4: 'four', 5: 'five', 6: 'six' };
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/**
 * The welcome to Groups (features/groupsWelcome): eight weeks of an example group, played fast; your people; the days you
 * will play; the promise, held until the ring closes round your face; then your group's own first week. With `days` (a group's id) it is only the picking of
 * days, from the week board on that group's page.
 */
export default function GroupsWelcome() {
  const { days: editing } = useLocalSearchParams<{ days?: string }>();
  const { currentUserId: me, currentUser, users, feedGroups, feedGroupsOn, practiceGroup, practicePlans, feedGroupSentInvites, actions } = useApp();
  const styles = useThemedStyles(styleDefinitions);
  const { height } = useWindowDimensions();
  /** How high the days stand: what a phone's screen has over. */
  const tall = Math.round(Math.max(170, Math.min(360, height - 470)));
  const [step, setStep] = useState<Step>(editing ? 'days' : 'hello');
  const [groupId, setGroupId] = useState<ID | null>(editing ?? null);
  /** Who a link or an invite went to from here, for their faces before they answer. */
  const [links, setLinks] = useState(0);
  const [picked, setPicked] = useState<number[] | null>(null);
  const [when, setWhen] = useState<'now' | 'next'>('next');
  const left = useRef(false);
  /** "I don’t have anyone yet" was tapped on the first page: Back goes there. */
  const fromWall = useRef(false);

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

  if (step === 'hello') return <WeeksWall onStart={go('people')} onNobody={() => { fromWall.current = true; setStep('none'); }} />;
  if (step === 'none') {
    return (
      <AskPage count={null} step={step} title="No group yet? Start here" lead={`You don’t need ${PEOPLE_NEEDED === 2 ? 'two people' : 'people'} today. You can add them any time.`} onBack={fromWall.current ? go('hello') : go('people')}
        foot={(edge) => <SetupFooter edge={edge} primary={{ label: 'Not now, open CourtSide', onPress: () => enter() }} link={{ label: 'Add people instead', onPress: go('people') }} />}>
        <View>
          <Way first title="Find a group near you" words="See the groups looking for more players" onPress={() => enter('/find-groups')} />
          <Way title="Meet people first" words="Join an open hit, then add who you liked playing with" onPress={() => enter()} />
          <Way title="Send a friend an invite" words="Start a group once they’re on CourtSide" onPress={() => enter('/invite')} />
        </View>
      </AskPage>
    );
  }
  if (step === 'people') {
    return <People count={count} groupId={groupId} onGroup={setGroupId} links={links} onLink={() => setLinks((n) => n + 1)} onBack={go('hello')} onNext={go('days')} onNobody={() => { fromWall.current = false; setStep('none'); }} />;
  }

  // A group opened from its own page may still be on its way.
  if (!group) {
    return feedGroupsOn === null || !editing ? <View style={[styles.root, styles.middle]}><CourtSpinner size={28} /></View>
      : <AskPage count={null} step="gone" title="This group isn’t here anymore" onBack={() => goBack('/groups')} foot={() => <SetupFooter primary={{ label: 'Go to Groups', onPress: () => router.replace('/groups') }} />} />;
  }

  // The week being picked: this one on a Monday, else the next, as a promise made now would start (startsIn).
  // (Null, a Tuesday that may still be Monday for the server: next week's days, with no word on when they start until it has said.)
  const starts = startsIn();
  const week = starts === 'now' ? 'now' : 'next';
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
      <AskPage count={count} step={step} title="Which days will you play?"
        lead="Rain on Tuesday? Any other day counts."
        onBack={editing ? () => goBack('/practice-group') : go('people')}
        foot={(edge) => <SetupFooter edge={edge} primary={{ label: 'Next', onPress: go('promise'), disabled: !days.length }} />}>
        <View style={styles.daysPage}>
          <DayColumns week={week} days={days} who={others} tall={tall} onToggle={(d) => setPicked(days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort((a, b) => a - b))} />
          <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>
            {shared ? `${list(shared.who)} ${shared.who.length > 1 ? 'are' : 'is'} playing ${DAY_NAMES[shared.d - 1]} too. ` : starts ? `From Monday ${inWords(monday, SHORT_DATE)}. ` : ''}{seen}
          </Text>
        </View>
      </AskPage>
    );
  }
  if (step === 'promise') {
    return (
      <PromisePage key={days.join()} count={count} picked={days} week={week} group={group} crew={crew.map(first)} seenBy={currentUser.ageGroup === 'adult' ? members.map(first) : 'friends'} waiting={!members.length}
        onPromise={async () => { const got = await actions.setPracticePlan(group.id, days); setWhen(got); welcomeDone(me); return got; }}
        onBack={go('days')} onDone={() => { if (editing) goBack('/practice-group'); else setStep('home'); }} />
    );
  }
  const streak = practiceGroup && practiceGroup !== 'off' && practiceGroup.groupId === group.id ? practiceGroup.streak : 0;
  const quiet = members.filter((id) => !rows.some((r) => r.id === id && r[when]?.length)).concat(invited).map(first);
  const board = [...rows.flatMap((r) => { const d = r.id === me ? null : r[when]; return d?.length ? [{ id: r.id, days: d }] : []; }), { id: me, days }];
  // The day the most of them said, two at least: that is the first hit.
  const best = [1, 2, 3, 4, 5, 6, 7].map((d) => ({ d, n: board.filter((b) => b.days.includes(d)).length })).filter((x) => x.n > 1 && days.includes(x.d)).sort((a, b) => b.n - a.n)[0];
  const setUp = () => enter({ pathname: '/hit-request/new', params: { group: group.id } });
  return (
    <AskPage count={null} step={step} title={streak ? `${group.name}’s next week` : 'Your group’s first week'} lead={board.length > 1 ? (when === 'now' ? 'It counts from today.' : 'It starts Monday.') : 'Everyone picks their days here.'}
      foot={(edge) => <SetupFooter edge={edge} primary={best ? { label: 'Open CourtSide', onPress: () => enter() } : { label: 'Set up the first hit', onPress: setUp }} link={best ? undefined : { label: 'Open CourtSide', onPress: () => enter() }} />}>
      <View style={styles.daysPage}>
        <DayColumns week={when} who={board} tall={tall} lit={best?.d} />
        {best ? (
          <Animated.View entering={FadeInDown.delay(board.length * 420 + 350).duration(420).easing(EASE_OUT)} style={styles.match}>
            <View style={styles.matchWords}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>{DAY_NAMES[best.d - 1]} works for {best.n === group.members.length && best.n > 2 ? `all ${NUMBER[best.n] ?? best.n}` : best.n === 2 ? 'two of you' : `${NUMBER[best.n] ?? best.n} of you`}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>Make it a hit</Text>
            </View>
            <InkButton small label="Set up" accessibilityLabel="Set up the first hit" onPress={setUp} />
          </Animated.View>
        ) : null}
        {quiet.length ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>Waiting for {quiet.length > 3 ? `${quiet.length} people` : list(quiet)} to pick their days.</Text> : null}
      </View>
    </AskPage>
  );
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
  quiet: { ...typography.small, lineHeight: 19, color: colors.textMuted },
  section: { ...typography.bodyStrong, color: colors.text },
  match: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: corner(18), backgroundColor: colors.surface, boxShadow: '0px 6px 24px rgba(60, 40, 20, 0.12)' },
  matchWords: { flex: 1, minWidth: 0, gap: 2 },
  way: { paddingVertical: spacing.lg, gap: 2 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  dim: { opacity: PRESS_DIM },
});
