import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeIn, LayoutAnimationConfig } from 'react-native-reanimated';

import { CourtSpinner } from '@/components/CourtSpinner';
import { FaceLink } from '@/components/FaceLink';
import { MenuSheet } from '@/components/MenuSheet';
import { PickBox, PickOver, PickWords } from '@/components/PickEase';
import { InkButton } from '@/components/plain/Plain';
import { Avatar, Button, EmptyState, Field, Screen } from '@/components/ui';
import { Fold, FoldList } from '@/components/ui/Fold';
import type { FeedGroup, ID, TeamPractice, TeamPracticePlayer } from '@/data/types';
import { groupFailed } from '@/features/groups/groupFailed';
import { shownName } from '@/features/people/shownName';
import { AnswerButtons, CourtPhoto, useAnswer } from '@/features/teamPractice/PracticeCard';
import { useTeamPractices } from '@/features/teamPractice/useTeamPractices';
import { dayWords, endOf, rollCallOpen, startOf, tally, timesWords, whenWords } from '@/features/teamPractice/words';
import { clockWords } from '@/features/players/openToHit';
import { confirmAfterMenu } from '@/lib/confirm';
import { cutWords } from '@/lib/cutWords';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { buttonShape, colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

const said = (e: unknown) => showToast({ title: e instanceof Error ? e.message : 'That didn’t go through.', icon: 'alert-circle-outline' });

/**
 * One practice (migration 289). Its coach sees the whole team: who hasn't answered first, who can't, then everyone
 * coming; from half an hour before it starts, the same faces are who is here. A player sees when and where, and answers.
 */
export default function TeamPracticePage() {
  const styles = useThemedStyles(styleDefinitions);
  const { id, day } = useLocalSearchParams<{ id?: string; day?: string }>();
  const { feedGroups, actions } = useApp();
  const { practices, failed, read } = useTeamPractices(true);
  const [menu, setMenu] = useState(false);
  // Which half its coach is on: on its own until they pick.
  const [half, setHalf] = useState<'list' | 'here' | null>(null);
  const p = Array.isArray(practices) ? practices.find((x) => x.practiceId === id && x.day === day) : undefined;
  const group = feedGroups.find((g) => g.id === p?.groupId);
  const back = () => goBack(p ? `/g/${p.groupId}` : '/groups');
  const title = group ? `${group.name} practice` : 'Practice';

  if (!p) {
    return (
      <Screen title={title} compactTitle bar={false} onBack={back}>
        {failed ? <EmptyState icon="cloud-offline-outline" title="This practice didn’t load" body="Check your connection and try again." action={{ label: 'Try again', onPress: read }} />
          : practices === undefined ? <View style={styles.loading}><CourtSpinner size={28} /></View>
            : <EmptyState icon="calendar-outline" title="This practice isn’t there anymore" body="It’s over, or your coach has changed it." action={{ label: 'See your groups', onPress: () => router.replace('/groups') }} />}
      </Screen>
    );
  }

  const word = dayWords(new Date(p.startsAt));
  const ahead = startOf(p) > Date.now();
  const roll = rollCallOpen(p);
  const showing = roll ? half ?? 'here' : 'list';
  const edit = p.yours && ahead ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Change or call off this practice" hitSlop={10} onPress={() => setMenu(true)} style={({ pressed }) => pressed && styles.dim}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.edit}>Edit</Text>
    </Pressable>
  ) : undefined;

  return (
    <Screen title={title} compactTitle bar={false} padded={false} scroll={false} onBack={back} right={edit}>
      {p.yours ? (showing === 'here'
        ? <RollCall key={`${p.practiceId}${p.day}`} practice={p} onList={() => setHalf('list')} />
        : <WhosComing practice={p} group={group} onHere={roll ? () => setHalf('here') : undefined} />) : <PlayerView practice={p} group={group} />}
      <MenuSheet visible={menu} onClose={() => setMenu(false)} title={title} items={[
        { icon: 'create-outline', label: 'Change this practice', note: 'The days, time, court or dates', onPress: () => router.push({ pathname: '/schedule-practice', params: { group: p.groupId, id: p.practiceId, day: p.day } }) },
        ...(p.calledOff ? [] : [{ icon: 'close-circle-outline' as const, label: `Call off ${word === 'Today' || word === 'Tomorrow' ? word.toLowerCase() : word}`, note: 'Only this one. Your team is told', danger: true, onPress: () => confirmAfterMenu({
          title: `Call off ${word === 'Today' || word === 'Tomorrow' ? `${word.toLowerCase()}’s practice` : `practice on ${word}`}?`, message: 'Everyone who hasn’t said they can’t come gets a phone alert. You can’t undo this.', confirmLabel: 'Call it off', destructive: true,
          onConfirm: async () => { try { await actions.callOffTeamPractice(p.practiceId, p.day); } catch (e) { said(e); } },
        }) }]),
        { icon: 'trash-outline', label: 'End these practices', note: 'This one and all the ones after it', danger: true, onPress: () => confirmAfterMenu({
          title: 'End these practices?', message: 'They leave everyone’s list, and the answers and attendance are deleted. Anyone who said yes gets a phone alert.', confirmLabel: 'End them', destructive: true,
          onConfirm: async () => { try { await actions.stopTeamPractice(p.practiceId); back(); } catch (e) { said(e); } },
        }) },
      ]} />
    </Screen>
  );
}

function usePerson() {
  const { users } = useApp();
  return (id: ID) => { const u = users.find((x) => x.id === id); return { name: u ? shownName(u) : 'A player', first: u?.name.split(' ')[0] ?? 'Player', seed: u?.avatarSeed ?? id, uri: u?.avatarUrl }; };
}

function Foot({ children }: { children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  return <View style={styles.foot}>{children}</View>;
}

/** The faces, four across. */
function Faces({ children }: { children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  return <View style={styles.faces}>{children}</View>;
}

/* --------------------------- The coach: who's coming --------------------------- */

function WhosComing({ practice: p, group, onHere }: { practice: TeamPractice; group?: FeedGroup; onHere?: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { conversations, actions } = useApp();
  const person = usePerson();
  const [busy, setBusy] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const players = p.players ?? [];
  const waiting = players.filter((x) => x.coming === null);
  const cant = players.filter((x) => x.coming === false);
  const coming = players.filter((x) => x.coming);
  const count = tally(p);
  const open = !p.calledOff && startOf(p) > Date.now();
  const reminded = !!p.remindedAt && Date.now() - Date.parse(p.remindedAt) < 6 * 3_600_000;

  const remind = async () => {
    setBusy(true);
    try {
      const n = await actions.remindTeamPractice(p.practiceId, p.day);
      haptics.commit();
      showToast({ title: n === 1 ? 'Reminded 1 player' : `Reminded ${n} players`, icon: 'checkmark-circle-outline' });
    } catch (e) { said(e); } finally { setBusy(false); }
  };
  const mark = (who: ID, yes: boolean) => { haptics.untap(); actions.markTeamPractice(p.practiceId, p.day, who, yes).catch(said); };
  const chat = conversations.find((c) => c.feedGroupId === p.groupId);
  const message = async () => {
    if (chat) { router.push(`/messages/${chat.id}`); return; }
    setChatBusy(true);
    try { router.push(`/messages/${await actions.openGroupChat(p.groupId, false)}`); } catch (e) { groupFailed(e); } finally { setChatBusy(false); }
  };

  const row = (x: TeamPracticePlayer, end: React.ReactNode) => {
    const u = person(x.id);
    return (
      <View key={x.id} style={styles.row}>
        <FaceLink userId={x.id} name={u.name}><Avatar grey name={u.name} seed={u.seed} uri={u.uri} size={40} /></FaceLink>
        <View style={styles.who}>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.name}>{u.name}</Text>
          {x.coming === false && x.why ? <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={3} style={styles.why}>{x.why}</Text> : null}
        </View>
        {end}
      </View>
    );
  };
  const pill = (x: TeamPracticePlayer, yes: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={yes ? `${person(x.id).first} is coming` : `${person(x.id).first} can’t come`} hitSlop={{ top: 4, bottom: 4 }} onPress={() => mark(x.id, yes)} style={({ pressed }) => [styles.pill, pressed && styles.dim]}>
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.pillText}>{yes ? 'Coming' : 'Can’t'}</Text>
    </Pressable>
  );

  return (
    <>
      <ScrollView style={styles.fill} contentContainerStyle={styles.body}>
        <View>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.when}>{dayWords(new Date(p.startsAt))}, {timesWords(p)}</Text>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.big}>{p.calledOff ? 'Called off' : `${count.coming} of ${p.team} coming`}</Text>
          {p.team ? (
            <View accessible accessibilityLabel={`${count.coming} coming, ${count.cant} can’t come, ${count.waiting} haven’t answered`} style={styles.bar}>
              {p.team <= 24 ? [...coming, ...cant, ...waiting].map((x, i) => <PickBox key={i} style={[styles.bit, x.coming ? styles.bitYes : x.coming === false ? styles.bitNo : null]} />)
                : ([[count.coming, styles.bitYes], [count.cant, styles.bitNo], [count.waiting, null]] as const).map(([n, look], i) => (n ? <View key={i} style={[styles.bit, look, { flex: n }]} /> : null))}
            </View>
          ) : null}
        </View>

        {onHere ? <InkButton tone="quiet" label="Mark who’s here" onPress={onHere} /> : null}
        {!p.team ? (
          <EmptyState icon="people-outline" title="Your team isn’t here yet" body="Send them the group’s link. They ask to join, you say yes, and they show up in this list."
            action={{ label: 'Invite your team', onPress: () => router.push({ pathname: '/group-invite', params: { id: p.groupId } }) }} />
        ) : null}

        {/* A player who answers leaves one part for another: the row folds away and the next part opens, nothing jumps. */}
        <Fold open={waiting.length > 0} gap={spacing.xl}>
          <View style={styles.sectionRow}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>{open ? `Waiting on ${waiting.length}` : `Never answered · ${waiting.length}`}</Text>
            {open ? <InkButton small label={reminded ? 'Reminded' : waiting.length === 1 ? `Remind ${person(waiting[0].id).first}` : waiting.length === 2 ? 'Remind both' : `Remind all ${waiting.length}`} loading={busy} disabled={reminded} onPress={() => { void remind(); }} /> : null}
          </View>
          <FoldList items={waiting} keyOf={(x) => x.id} render={(x) => row(x, open ? <View style={styles.pills}>{pill(x, true)}{pill(x, false)}</View> : null)} />
        </Fold>

        <Fold open={cant.length > 0} gap={spacing.xl}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>Can’t come</Text>
          <FoldList items={cant} keyOf={(x) => x.id} render={(x) => row(x, open ? pill(x, true) : null)} />
        </Fold>

        <Fold open={coming.length > 0} gap={spacing.xl}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>Coming</Text>
          <Faces>
            <LayoutAnimationConfig skipEntering>
              {coming.map((x) => {
                const u = person(x.id);
                return (
                  <Animated.View key={x.id} entering={FadeIn.duration(220)} style={styles.face}>
                    <FaceLink userId={x.id} name={u.name}><Avatar grey name={u.name} seed={u.seed} uri={u.uri} size={58} /></FaceLink>
                    <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={styles.faceName}>{u.first}</Text>
                  </Animated.View>
                );
              })}
            </LayoutAnimationConfig>
          </Faces>
        </Fold>

        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.fine}>{[p.place.name, p.courts ? `${p.courts} ${p.courts === 1 ? 'court' : 'courts'}` : '', p.maxPlayers ? `${p.maxPlayers} players at most` : ''].filter(Boolean).join(' · ')}{p.note ? `\n${p.note}` : ''}</Text>
      </ScrollView>
      {group && group.members.length > 1 ? <Foot><Button full label="Message the team" loading={chatBusy} onPress={() => { void message(); }} /></Foot> : null}
    </>
  );
}

/* --------------------------- The coach: who's here --------------------------- */

function RollCall({ practice: p, onList }: { practice: TeamPractice; onList: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  const person = usePerson();
  const players = p.players ?? [];
  const [here, setHere] = useState<Set<ID>>(() => new Set(players.filter((x) => (p.saved ? x.came : x.coming)).map((x) => x.id)));
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  // Someone who answers while this is open counts as here, until the coach has changed anything.
  const answers = players.map((x) => `${x.id}${x.coming}${x.came}`).join();
  useEffect(() => { if (!changed) setHere(new Set(players.filter((x) => (p.saved ? x.came : x.coming)).map((x) => x.id))); }, [answers]); // eslint-disable-line react-hooks/exhaustive-deps
  const flip = (id: ID) => { haptics.untap(); setChanged(true); setHere((was) => { const n = new Set(was); if (!n.delete(id)) n.add(id); return n; }); };
  const save = async () => {
    setBusy(true);
    try {
      await actions.saveTeamPractice(p.practiceId, p.day, players.filter((x) => here.has(x.id)).map((x) => x.id));
      haptics.commit();
      setChanged(false);
      showToast({ title: 'Attendance saved', icon: 'checkmark-circle-outline' });
    } catch (e) { said(e); } finally { setBusy(false); }
  };
  const face = (x: TeamPracticePlayer) => {
    const u = person(x.id);
    const on = here.has(x.id);
    return (
      <Pressable key={x.id} accessibilityRole="checkbox" accessibilityLabel={`${u.name} is here`} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => flip(x.id)} style={({ pressed }) => [styles.face, pressed && styles.dim]}>
        <View>
          <Avatar grey name={u.name} seed={u.seed} uri={u.uri} size={58} style={styles.away} />
          {/* A photo covers the black, so the tick says it too. */}
          <PickOver on={on}>
            <Avatar grey name={u.name} seed={u.seed} uri={u.uri} size={58} style={styles.here} />
            <View style={styles.tick}><Ionicons name="checkmark" size={13} color={colors.bg} /></View>
          </PickOver>
        </View>
        <PickWords maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.faceName, !on && styles.faceOff]}>{u.first}</PickWords>
      </Pressable>
    );
  };
  const yes = players.filter((x) => x.coming);
  const rest = players.filter((x) => !x.coming);
  return (
    <>
      <ScrollView style={styles.fill} contentContainerStyle={styles.body}>
        <View>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.when}>{dayWords(new Date(p.startsAt))}, {timesWords(p)}</Text>
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.TITLE} style={styles.big}>{here.size} here</Text>
          {yes.length ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.when}>Tap a player if they didn’t show up</Text> : null}
        </View>
        {yes.length ? <View><Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>Said they’re coming</Text><Faces>{yes.map(face)}</Faces></View> : null}
        {rest.length ? (
          <View>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={[styles.section, styles.sectionTight]}>{yes.length ? 'Everyone else' : 'Your team'}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.when, styles.under]}>{yes.length ? 'Tap a player if they came anyway' : 'Tap everyone who came'}</Text>
            <Faces>{rest.map(face)}</Faces>
          </View>
        ) : null}
        <Pressable accessibilityRole="button" hitSlop={10} onPress={onList} style={({ pressed }) => pressed && styles.dim}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.link}>See the answers</Text></Pressable>
      </ScrollView>
      <Foot><Button full label={p.saved && !changed ? 'Attendance saved' : 'Save attendance'} loading={busy} disabled={p.saved && !changed} onPress={() => { void save(); }} /></Foot>
    </>
  );
}

/* --------------------------------- A player --------------------------------- */

function PlayerView({ practice: p, group }: { practice: TeamPractice; group?: FeedGroup }) {
  const styles = useThemedStyles(styleDefinitions);
  const person = usePerson();
  const { answer, busy } = useAnswer(p);
  const [why, setWhy] = useState(p.why ?? '');
  const open = !p.calledOff && startOf(p) > Date.now();
  const coach = person(p.coachId);
  const names = p.names.map((x) => person(x).first);
  const others = p.coming - names.length - (p.answer ? 1 : 0);
  const who = [...(p.answer ? ['You'] : []), ...names, ...(others > 0 ? [`${others} ${others === 1 ? 'other' : 'others'}`] : [])];
  const line = (label: string, value: string) => (
    <View style={styles.fact}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.factName}>{label}</Text><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.factValue}>{value}</Text></View>
  );
  return (
    <>
      <ScrollView style={styles.fill} contentContainerStyle={styles.playerBody} keyboardShouldPersistTaps="handled">
        <CourtPhoto place={p.place} style={styles.photo} />
        <View style={styles.body}>
          <View>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.when}>{group?.name ?? 'Practice'}</Text>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.big}>{p.calledOff ? 'Called off' : whenWords(p).replace(' at ', ', ')}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.when}>{p.calledOff ? `${whenWords(p)}, ` : `Until ${clockWords(new Date(endOf(p)))}, `}{p.place.name}</Text>
          </View>
          <Fold open={open && p.answer === false} gap={spacing.xl}>
            <View style={styles.whyBox}>
              <Field well label="Why can’t you come?" value={why} onChangeText={(v) => setWhy(cutWords(v, 80))} maxLength={80} placeholder="Sick, away, a test" accessibilityLabel="Why can’t you come?" />
              <View style={styles.whyRow}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.fine, styles.fill]}>Only your coach sees this.</Text>
                <InkButton small label={p.why && p.why === why.trim() ? 'Sent' : 'Tell your coach'} loading={busy !== null} disabled={why.trim() === (p.why ?? '')} onPress={() => { void answer(false, why); }} />
              </View>
            </View>
          </Fold>
          <View>
            {line('Coach', coach.name)}
            {p.courts ? line('Courts', String(p.courts)) : null}
            {p.note ? line('Note', p.note) : null}
            {p.calledOff ? null : line('Coming', who.length ? `${p.coming} of ${p.team}: ${who.join(', ')}` : 'Nobody yet')}
          </View>
        </View>
      </ScrollView>
      {open ? <Foot><AnswerButtons practice={p} here /><Fold open={p.answer === null} gap={spacing.sm}><Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.fine, styles.center]}>If you can’t, only your coach sees why.</Text></Fold></Foot> : null}
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  loading: { paddingVertical: 60, alignItems: 'center' },
  dim: { opacity: PRESS_DIM },
  fill: { flex: 1, minHeight: 0 },
  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.xl },
  playerBody: { gap: spacing.md, paddingBottom: spacing.lg },
  photo: { height: 170 },
  edit: { ...typography.body, color: colors.textMuted, paddingHorizontal: spacing.xs },
  when: { ...typography.body, color: colors.textMuted },
  big: { ...font('700'), fontSize: 30, lineHeight: 37, letterSpacing: -1.2, color: colors.text },
  bar: { flexDirection: 'row', gap: 3, marginTop: spacing.md },
  bit: { flex: 1, height: 7, borderRadius: 4, backgroundColor: colors.border },
  bitYes: { backgroundColor: colors.text },
  bitNo: { backgroundColor: colors.danger },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, marginBottom: spacing.xs },
  section: { ...typography.bodyStrong, fontSize: 17, lineHeight: 23, color: colors.text, marginBottom: spacing.xs, flexShrink: 1 },
  sectionTight: { marginBottom: 0 },
  under: { marginBottom: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 58 },
  name: { ...typography.body, ...font('500'), color: colors.text },
  who: { flex: 1, minWidth: 0, paddingVertical: 6 },
  why: { ...typography.small, color: colors.textMuted },
  pills: { flexDirection: 'row', gap: spacing.sm },
  pill: { height: 38, paddingHorizontal: 15, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  pillText: { ...typography.smallStrong, color: colors.text },
  // A little past the page's edges, so the first face stands near the words above it.
  faces: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.lg, paddingTop: spacing.sm, marginHorizontal: -spacing.md },
  face: { width: '25%', maxWidth: 104, alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  faceName: { ...typography.small, color: colors.text, maxWidth: '100%' },
  faceOff: { color: colors.textMuted },
  here: { backgroundColor: colors.text },
  away: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.borderStrong, opacity: 0.6 },
  tick: { position: 'absolute', right: -3, bottom: -3, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.bg, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  foot: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md, gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg },
  fine: { ...typography.small, color: colors.textMuted },
  center: { textAlign: 'center' },
  link: { ...typography.body, ...font('600'), color: colors.text },
  whyBox: { gap: spacing.sm },
  whyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.xl, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  factName: { ...typography.body, ...font('600'), color: colors.text },
  factValue: { ...typography.body, color: colors.textMuted, flexShrink: 1, textAlign: 'right' },
});
