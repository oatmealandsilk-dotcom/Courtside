import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Fold } from '@/components/ui/Fold';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { PickFill, PickGlyph, PickWords } from '@/components/PickEase';
import { Avatar, Button, EmptyState, Screen } from '@/components/ui';
import type { FeedGroup, ID, PracticeGroup, PracticeGroupRow } from '@/data/types';
import { daysLeftWords } from '@/features/commit/week';
import { GroupTile } from '@/features/groups/GroupTile';
import { HoldToPromise } from '@/features/practiceGroup/HoldToPromise';
import { KeptPromise } from '@/features/practiceGroup/KeptPromise';
import { DAYS_MAX, DAYS_MIN, clampDays, daysWords, didDays, keptWords, promiseWords, startsIn, weekLine } from '@/features/practiceGroup/practiceGroup';
import { GroupNumber } from '@/features/practiceGroup/GroupNumber';
import { GroupRecords, GroupSwitches } from '@/features/practiceGroup/GroupHoursRows';
import { GROUP_WEEK_ON } from '@/features/groupWeek/on';
import { WeekBoard } from '@/features/groupsWelcome/WeekBoard';
import { useGroupHours, usePracticeGroup } from '@/features/practiceGroup/usePracticeGroup';
import * as haptics from '@/lib/haptics';
import { goBack } from '@/lib/goBack';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { themes, useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';

const RULES = 'Everyone plays their days by Sunday night and the streak goes up a week. If anyone misses, it goes back to 0. Your group sees how many days you play, not your sessions. Your hours are added to the group’s only if you say so.';

/**
 * Your practice group's week (features/practiceGroup): the streak, your own number of days, and everyone's days so far.
 * With no practice group yet, or opened from another of your groups (`group`), it picks one and your number instead.
 */
export default function PracticeGroupPage() {
  const { group: wanted, pick } = useLocalSearchParams<{ group?: string; pick?: string }>();
  const { feedGroups, feedGroupsOn, currentUserId, actions } = useApp();
  const practice = usePracticeGroup();
  const [failed, setFailed] = useState(false);
  // The picking page stays up through its own "Promise made", though the group is already picked by then.
  const [choosing, setChoosing] = useState(false);
  const read = async () => {
    setFailed(false);
    const [, ok] = await Promise.all([actions.loadFeedGroups(), actions.loadPracticeGroup()]);
    if (!ok) setFailed(true);
  };
  useEffect(() => { if (currentUserId) void read(); }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = () => goBack('/groups');
  const page = (children: React.ReactNode, title = 'Practice group') => <Screen title={title} compactTitle onBack={back}>{children}</Screen>;
  if (practice === 'off') return page(<EmptyState icon="flame-outline" title="Practice groups aren’t on yet" body="Try again soon." />);
  if ((failed && practice === undefined) || feedGroupsOn === false) {
    return page(<EmptyState icon="cloud-offline-outline" title="Your practice group didn’t load" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => { void read(); } }} />);
  }
  if (practice === undefined || feedGroupsOn === null) return page(<View style={{ paddingVertical: 60, alignItems: 'center' }}><CourtSpinner size={28} /></View>);

  const group = practice ? feedGroups.find((g) => g.id === practice.groupId) : undefined;
  if (practice && group && !choosing && (!wanted || wanted === group.id)) return page(<Week key={group.id} practice={practice} group={group} pickFirst={pick === '1'} />, group.name);
  return page(<Choose groups={feedGroups} first={wanted} leaving={group} onPromising={setChoosing} onStarted={(id) => { setChoosing(false); router.setParams({ group: id }); }} />);
}

/** Saves the number: which week it starts in, or false, having said why, when it didn't. */
function useSetDays() {
  const { actions } = useApp();
  return async (id: ID, days: number): Promise<'now' | 'next' | false> => {
    try { return await actions.setPracticeDays(id, days); } catch (e) {
      showToast({ title: e instanceof Error ? e.message : 'That didn’t save. Try again.', icon: 'alert-circle-outline' });
      return false;
    }
  };
}

/* ------------------------------ The week ------------------------------ */

/** `pickFirst`: opened from Monday’s "Playing 5 days again?", so the days come before the number. */
function Week({ practice, group, pickFirst }: { practice: PracticeGroup; group: FeedGroup; pickFirst: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { theme } = useTheme();
  const { currentUserId, users, currentUser } = useApp();
  const save = useSetDays();
  const mine = practice.rows.find((r) => r.id === currentUserId);
  const goal = mine?.goal ?? 3;
  const person = (id: ID) => (id === currentUserId ? currentUser : users.find((u) => u.id === id));
  const first = (id: ID) => person(id)?.name.split(' ')[0] ?? 'someone';
  const flame = practice.streak ? themes[theme].clay : colors.textFaint;

  // The number as it is being picked: it counts once it is promised (held), so a tap too many never does.
  const [draft, setDraft] = useState<number | null>(null);
  const days = draft ?? mine?.next ?? goal;
  const changed = draft !== null && draft !== (mine?.next ?? goal);
  // Kept up through "Promise made", after the number has already changed underneath.
  const [promising, setPromising] = useState(false);
  const [starts, setStarts] = useState<'now' | 'next'>('now');
  // Before your first Monday everything waits for it, and so does a lower number already promised; another lower one may (startsIn).
  const lower = !!mine?.counts && days < goal;
  const when = mine && (!mine.counts || days === mine.next) ? 'next' : lower ? startsIn() : 'now';

  const daysBlock = (
      <View style={styles.block}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>Your days this week</Text>
        <DayPicker value={days} onChange={(n) => { setPromising(false); setDraft(n); }} />
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>
          {lower && when === 'next' ? `A lower number starts Monday. This week stays ${daysWords(goal)}.`
            : mine && !mine.counts ? 'You start counting on Monday, so this week can’t break the streak.'
              : startsIn() === 'now' ? 'Any number you pick today is for this week. You can go up any time.'
                : `You can go up any time. A lower number ${startsIn() === 'next' ? 'starts next Monday' : 'may wait until Monday'}.`}
        </Text>
        {/* Not for a lower number already promised for next week: there is nothing more to promise. */}
        {changed || promising || (mine && !mine.picked && mine.next === null) ? (
          <HoldToPromise
            // Each number is its own promise: another one picked starts with an empty circle.
            key={days}
            days={days}
            words={promiseWords(days, when)}
            label={`Hold to promise ${daysWords(days)}`}
            kept={keptWords(group.name, starts, when)}
            onPromise={() => { setPromising(true); return save(group.id, days).then((got) => { if (got) setStarts(got); else setPromising(false); return !!got; }); }}
            onFinished={() => { setPromising(false); setDraft((d) => (d === days ? null : d)); }}
          />
        ) : null}
      </View>
  );
  const hours = useGroupHours();

  return (
    <View style={styles.page}>
      {pickFirst ? daysBlock : null}
      {/* Never as a promise is being made: the days already played may keep it at once, and one moment is enough. */}
      {!promising && mine && mine.goal !== null && mine.counts && didDays(mine) && currentUserId ? <KeptPromise days={mine.goal} me={currentUserId} week={practice.week} /> : null}
      <GroupNumber hours={hours} group={group} />
      <View style={styles.top} accessible accessibilityLabel={`Group streak: ${practice.streak} ${practice.streak === 1 ? 'week' : 'weeks'}. ${weekLine(practice, first, currentUserId)}`}>
        <Ionicons name="flame" size={32} color={flame} />
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.streak, { color: flame }]}>{practice.streak}</Text>
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>week group streak</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{weekLine(practice, first, currentUserId)}</Text>
        </View>
      </View>
      {practice.lastWeekOpen ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.warn}>Last week isn’t finished. Anyone who played and didn’t log it should do it now, before it closes.</Text> : null}

      <View style={styles.block}>
        <View style={styles.sectionRow}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>This week</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{daysLeftWords()}</Text>
        </View>
        <View>
          {practice.rows.map((r, i) => <Row key={r.id} row={r} you={r.id === currentUserId} person={person(r.id)?.name ?? 'A player'} seed={person(r.id)?.avatarSeed ?? r.id} uri={person(r.id)?.avatarUrl} line={i > 0} />)}
        </View>
      </View>

      {practice.lastWeekOpen || !GROUP_WEEK_ON ? null : (
        <Pressable accessibilityRole="link" accessibilityLabel="Watch last week" onPress={() => router.push('/group-week')} style={({ pressed }) => [styles.sectionRow, pressed && styles.dim]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>Last week, day by day</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
      )}

      <WeekBoard groupId={group.id} />
      {pickFirst ? null : daysBlock}
      <GroupRecords hours={hours} groupId={group.id} streak={practice.streak} />

      <Button label="Log a session" onPress={() => router.push('/log-session')} full />
      <Button label="Invite people" variant="secondary" onPress={() => router.push({ pathname: '/group-invite', params: { id: group.id } })} full />
      <GroupSwitches hours={hours} group={group} />
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{RULES}</Text>
    </View>
  );
}

function Row({ row, you, person, seed, uri, line }: { row: PracticeGroupRow; you: boolean; person: string; seed: string; uri?: string; line: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const name = you ? 'You' : person;
  const done = didDays(row);
  const said = row.goal === null ? 'Hasn’t picked days yet' : `${row.done} of ${daysWords(row.goal)}${row.counts ? '' : ' · starts Monday'}`;
  return (
    <View style={[styles.row, line && styles.line]} accessible accessibilityLabel={`${name}: ${said}`}>
      <Avatar uri={uri} name={person} seed={seed} size={40} />
      <View style={styles.words}>
        <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>{name}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{said}</Text>
      </View>
      {row.goal === null ? null : done ? <Ionicons name="checkmark-circle" size={24} color={colors.brand} /> : (
        <View style={styles.dots}>{Array.from({ length: row.goal }, (_, i) => <View key={i} style={[styles.dot, i < row.done && styles.dotOn]} />)}</View>
      )}
    </View>
  );
}

/** One to seven, all in a row. */
function DayPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.picker} accessibilityRole="radiogroup" accessibilityLabel="Days you’ll play this week">
      {Array.from({ length: DAYS_MAX - DAYS_MIN + 1 }, (_, i) => i + DAYS_MIN).map((n) => (
        <Pressable key={n} accessibilityRole="radio" accessibilityLabel={daysWords(n)} accessibilityState={{ checked: n === value }} aria-checked={n === value} onPress={() => { haptics.tap(); onChange(n); }} style={({ pressed }) => [styles.day, pressed && styles.dim]}>
          <PickFill on={n === value} style={styles.dayOn} />
          <PickWords maxFontSizeMultiplier={TextScale.CARD} style={[styles.dayText, n === value && styles.dayTextOn]}>{n}</PickWords>
        </Pressable>
      ))}
    </View>
  );
}

/* ------------------------------ Picking one ------------------------------ */

function Choose({ groups, first, leaving, onPromising, onStarted }: { groups: FeedGroup[]; first?: string; leaving?: FeedGroup; onPromising: (on: boolean) => void; onStarted: (id: ID) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  const save = useSetDays();
  const [picked, setPicked] = useState<ID | undefined>(() => (groups.find((g) => g.id === first) ?? groups[0])?.id);
  const [days, setDays] = useState(() => clampDays(currentUser?.profile?.sessionsPerWeek ?? 3));
  const [starts, setStarts] = useState<'now' | 'next'>('now');
  const group = groups.find((g) => g.id === picked);
  if (!groups.length) {
    return <EmptyState icon="people-outline" title="You’re not in a group yet" body="Start one with the people you play with, or find one near you." action={{ label: 'Go to Groups', onPress: () => router.push('/groups') }} />;
  }
  return (
    <View style={styles.page}>
      <View style={styles.block}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>Pick your practice group</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{RULES}</Text>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Your groups">
        {groups.map((g, i) => (
          <Pressable key={g.id} accessibilityRole="radio" accessibilityLabel={g.name} accessibilityState={{ checked: g.id === picked }} aria-checked={g.id === picked} onPress={() => { haptics.tap(); setPicked(g.id); }} style={({ pressed }) => [styles.row, styles.pickRow, i > 0 && styles.line, pressed && styles.dim]}>
            <GroupTile name={g.name} look={g.look} size={44} />
            <View style={styles.words}>
              <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>{g.name}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{g.members.length} {g.members.length === 1 ? 'member' : 'members'}</Text>
            </View>
            <PickGlyph on={g.id === picked} />
          </Pressable>
        ))}
      </View>
      <View style={styles.block}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>Days you’ll play each week</Text>
        <DayPicker value={days} onChange={setDays} />
      </View>
      <Fold open={!!leaving && !!group && leaving.id !== group.id} gap={spacing.lg}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.warn}>This takes you out of {leaving?.name}’s streak. You stay in the group.</Text></Fold>
      {group ? (
        <HoldToPromise
          key={group.id}
          days={days}
          words={promiseWords(days, startsIn())}
          label={`Hold to promise ${daysWords(days)}`}
          kept={keptWords(group.name, starts, startsIn())}
          onPromise={() => { onPromising(true); return save(group.id, days).then((got) => { if (got) setStarts(got); else onPromising(false); return !!got; }); }}
          onFinished={() => onStarted(group.id)}
        />
      ) : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { paddingTop: spacing.xs, paddingBottom: spacing.xxl, gap: spacing.lg },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  streak: { ...typography.display, fontSize: 34, lineHeight: 40, fontVariant: ['tabular-nums'], marginRight: spacing.sm },
  words: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...typography.display, fontSize: 26, lineHeight: 31, color: colors.text },
  strong: { ...typography.bodyStrong, color: colors.text },
  quiet: { ...typography.small, lineHeight: 19, color: colors.textMuted },
  warn: { ...typography.small, lineHeight: 19, ...font('600'), color: colors.text },
  block: { gap: spacing.md },
  section: { ...typography.bodyStrong, color: colors.text },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  // Picking one: closer rows, so with two groups the promise and its "Hold to promise" fit a phone above the tab bar.
  pickRow: { paddingVertical: spacing.sm },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  dots: { flexDirection: 'row', gap: 5 },
  dot: { width: 11, height: 11, borderRadius: 6, borderWidth: 1.5, borderColor: colors.borderStrong },
  dotOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  picker: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, height: 44, borderRadius: radius.md, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  dayOn: { borderRadius: radius.md, backgroundColor: colors.brand },
  dayText: { ...typography.bodyStrong, color: colors.text, fontVariant: ['tabular-nums'] },
  dayTextOn: { color: colors.brandInk },
  dim: { opacity: 0.6 },
});
