import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { TileCover } from '@/components/TileCover';
import { Avatar } from '@/components/ui/Avatar';
import { upcoming } from '@/components/tennis/PlayerCard';
import type { DetectedActivity, PracticeSession, SessionTag, User } from '@/data/types';
import { KIND_LABEL } from '@/features/activity/format';
import { canScore } from '@/features/activity/score';
import { firstName, peopleWords } from '@/features/activity/sessionTags';
import { sourceOn, sourceWord } from '@/features/activity/recent';
import { useTennisFlags } from '@/features/activity/useTennisFlags';
import { isDemo } from '@/features/activity/flags';
import { isTennisActivity } from '@/features/activity/workouts';
import { whenWord } from '@/features/players/makeover/facts';
import { gearValue, goalLeft, healthValue, inDays, sessionScore, sessionTitle, whoFrom } from '@/features/players/month/words';
import { shortDate, shortLength, tournamentName } from '@/features/players/tennisProfile';
import { wrappedYear } from '@/features/wrapped/yearInTennis';
import { evaluateAchievements } from '@/lib/badges';
import { confirm } from '@/lib/confirm';
import { useApp } from '@/store/AppContext';
import { PRESS_DIM } from '@/theme/press';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale, useLargeText } from '@/theme/textScale';
import { GoRow, Hairline } from '@/components/tennis/month/PlainRows';
import { useMonthTones } from '@/components/tennis/month/tones';

/*
 * The pieces the three makeover pages share (features/players/makeover/tennisProfileLook): a section with its name
 * and one plain action, a sentence that says what to do when a part is empty, a session in words, what waits for you,
 * and the rows to everything else. No boxes and no icon tiles: words on the page, hairlines between rows.
 */

export const go = (path: Parameters<typeof router.push>[0]) => () => router.push(path);
export const EDIT_PROFILE = { pathname: '/onboarding', params: { from: 'edit', step: '0' } } as const;
export const EDIT_TOURNAMENTS = { pathname: '/onboarding', params: { from: 'edit', step: '4' } } as const;
export const ADD_GOAL = { pathname: '/tennis-sheet', params: { kind: 'goal' } } as const;

/** A green word that does one thing: "See all", "Add a goal". Always says what it does. */
export function ActionWord({ label, spoken, onPress }: { label: string; spoken?: string; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const tones = useMonthTones();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={spoken ?? label} hitSlop={{ top: 8, bottom: 8, left: 8, right: 12 }} onPress={onPress} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.actionText, { color: tones.link }]}>{label}</Text>
    </Pressable>
  );
}

/** A part of the page: its name (and a quiet line under it), one action at the right, then what it holds. */
export function Section({ title, line, action, children, first = false, big = false }: {
  title: string;
  line?: string;
  action?: { label: string; spoken?: string; onPress: () => void };
  children: React.ReactNode;
  first?: boolean;
  /** C's larger section names. */
  big?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={first ? styles.sectionFirst : styles.section}>
      <View style={styles.sectionHead}>
        <View style={styles.grow}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={big ? styles.titleBig : styles.title}>{title}</Text>
          {line ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{line}</Text> : null}
        </View>
        {action ? <ActionWord {...action} /> : null}
      </View>
      {children}
    </View>
  );
}

/** What an empty part is for and the one thing to do about it, in a sentence and a word. */
export function EmptyAsk({ text, action, spoken, onPress }: { text: string; action: string; spoken?: string; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const large = useLargeText();
  return (
    <View style={[styles.empty, large && styles.emptyStack]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.emptyText, !large && styles.grow]}>{text}</Text>
      <ActionWord label={action} spoken={spoken} onPress={onPress} />
    </View>
  );
}

/** A labelled number: the figure, then what it is in plain words under it. */
export function Figure({ figure, label, size = 28, accent = false }: { figure: string; label: string; size?: number; accent?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  useTheme();
  return (
    <View accessible accessibilityLabel={`${figure} ${label}`} style={styles.figureWrap}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.figure, { fontSize: size, lineHeight: Math.round(size * 1.15), color: accent ? colors.brand : colors.text }]}>{figure}</Text>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.figureLabel}>{label}</Text>
    </View>
  );
}

/** Who this is, small: the photo, the name and where. */
export function WhoRow({ user, size = 48, line }: { user: User; size?: number; line?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const where = line ?? user.location.split(',')[0];
  return (
    <View accessible accessibilityRole="summary" accessibilityLabel={[user.name, where].filter(Boolean).join(', ')} style={styles.who}>
      <Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={size} ring={user.isCoach} />
      <View style={styles.grow}>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.whoName}>{user.name}</Text>
        {where ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.muted}>{where}</Text> : null}
      </View>
    </View>
  );
}

/** What a session opens, as everywhere else: the tag it came from, its own sheet to change, or its picture to share. */
function openSession(s: PracticeSession, from: SessionTag | undefined) {
  if (from) router.push({ pathname: '/session-tag', params: { tag: from.id } });
  else if (canScore(s.kind) && !s.fromSessionId) router.push({ pathname: '/log-session', params: { edit: s.id } });
  else router.push({ pathname: '/share-session', params: { session: s.id } });
}

/** A session in words for the rows: its title ("You beat Mira"), its line ("6–4 6–3 · 1h 30m · Alder Park") and how it opens. */
export function useSessionWords() {
  const { sessionTags, users, currentUserId } = useApp();
  return useMemo(() => (s: PracticeSession) => {
    const from = s.fromSessionId ? sessionTags.find((t) => t.taggedId === currentUserId && (t.mirroredSessionId === s.id || t.sessionId === s.fromSessionId)) : undefined;
    const tagger = from ? users.find((u) => u.id === from.taggerId) : undefined;
    const first = tagger ? firstName(tagger.name) : '';
    const across = s.kind === 'match' && from?.role === 'opponent';
    const who = first ? { vs: across ? [first] : [], with: across ? [] : [first] } : whoFrom(peopleWords(s, sessionTags, users));
    const place = !from && s.note?.startsWith('At ') ? s.note.slice(3).split(' · ')[0] : '';
    return {
      title: sessionTitle(s, who),
      score: sessionScore(s),
      line: [shortLength(s.minutes), place].filter(Boolean).join(' · '),
      open: () => openSession(s, from),
    };
  }, [sessionTags, users, currentUserId]);
}

/** "Won" or "Lost" (a match with a result), "Practice", "Drills", "Workout": what a session was, in one word. */
export function resultWord(s: PracticeSession): { word: string; tone: 'won' | 'lost' | 'plain' } {
  if (s.kind === 'match' && s.ended?.how !== 'stopped' && typeof s.won === 'boolean') return s.won ? { word: 'Won', tone: 'won' } : { word: 'Lost', tone: 'lost' };
  return { word: s.kind === 'fitness' ? 'Workout' : KIND_LABEL[s.kind], tone: 'plain' };
}

/** A small word that says what a session was: green for a win, outlined for a loss, grey otherwise. */
export function ResultTag({ s }: { s: PracticeSession }) {
  const styles = useThemedStyles(styleDefinitions);
  const tones = useMonthTones();
  const r = resultWord(s);
  // Only a result needs a word of its own: a practice already says so in its title.
  if (r.tone === 'plain') return null;
  return (
    <View style={[styles.tag, r.tone === 'won' && { backgroundColor: tones.won, borderColor: tones.won }, r.tone === 'lost' && styles.tagLost]}>
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.tagText, r.tone === 'won' && { color: tones.onWon }]}>{r.word}</Text>
    </View>
  );
}

/** One session as a row: when, what in words, the score and length, and its result word. A tap opens it; a hold offers to remove it. */
export function SessionLine({ s, words, first = false, showTag = true, cover }: { s: PracticeSession; words: ReturnType<ReturnType<typeof useSessionWords>>; first?: boolean; showTag?: boolean; /** The picture it was posted with (the redrawn Tennis profile): a small square before the arrow. */ cover?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  const remove = () => confirm({ title: 'Remove this session?', message: 'It comes off your streak and totals.', confirmLabel: 'Remove', destructive: true, onConfirm: () => actions.deleteSession(s.id) });
  const sub = [words.score, words.line].filter(Boolean).join(' · ');
  const when = whenWord(s.day);
  return (
    <>
      {first ? null : <Hairline />}
      <Pressable accessibilityRole="button" accessibilityLabel={`${when}. ${words.title}. ${sub}. Open`} onPress={words.open} onLongPress={remove} style={({ pressed }) => [styles.session, pressed && styles.pressed]}>
        <View style={styles.grow}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.when}>{when}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.sessionTitle}>{words.title}</Text>
          {sub ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.muted}>{sub}</Text> : null}
        </View>
        {showTag ? <ResultTag s={s} /> : null}
        {cover ? <TileCover accessibilityIgnoresInvertColors uri={cover} style={styles.cover} contentFit="cover" transition={120} /> : null}
        <Ionicons name="chevron-forward" size={16} color={colors.textFaint} style={styles.chevron} />
      </Pressable>
    </>
  );
}

/** Everything waiting for your answer: tags from other players, then sessions a tracker found that are not logged yet. */
export function useWaiting(user: User): { tags: SessionTag[]; found: DetectedActivity[] } {
  const { sessionTags, users, detectedActivities, currentUserId } = useApp();
  const flags = useTennisFlags();
  return useMemo(() => ({
    tags: sessionTags.filter((t) => t.taggedId === currentUserId && t.status === 'pending' && !t.dropped && users.some((u) => u.id === t.taggerId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    found: detectedActivities.filter((a) => a.userId === user.id && a.status === 'new' && sourceOn(a, flags)).sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
  }), [sessionTags, users, detectedActivities, currentUserId, user.id, flags]);
}

/** "Waiting for you": one plain row for each kind of thing to answer, each saying what to do. Nothing waits: not drawn. */
export function WaitingRows({ user, big = false }: { user: User; big?: boolean }) {
  const { users } = useApp();
  const { tags, found } = useWaiting(user);
  if (!tags.length && !found.length) return null;
  const tagger = tags[0] ? users.find((u) => u.id === tags[0].taggerId) : undefined;
  const one = found[0];
  return (
    <Section title="Waiting for you" big={big}>
      {tags.length && tagger ? (
        <GoRow name={tags.length === 1 ? `${firstName(tagger.name)} tagged you` : `${tags.length} players tagged you`} value="Accept or decline" short="Answer" onPress={go('/your-sessions')} />
      ) : null}
      {tags.length && tagger && one ? <Hairline /> : null}
      {one ? (
        <GoRow
          name={found.length === 1 ? foundWord(one) : `${found.length} sessions to log`}
          value={found.length === 1 ? 'Log it' : `From ${[...new Set(found.map((a) => sourceWord(a)))].join(' and ')}`}
          short="Log them"
          onPress={found.length === 1 ? go({ pathname: '/compose', params: { activity: one.id } }) : go('/your-sessions')}
        />
      ) : null}
    </Section>
  );
}

/** Your goals as rows you can tick off: open ones first, each with its date. None: what goals are for, and Add a goal. */
export function GoalRows({ user, max = 3 }: { user: User; max?: number }) {
  const styles = useThemedStyles(styleDefinitions);
  useTheme();
  const goals = [...user.profile.goals].sort((a, b) => Number(a.done) - Number(b.done));
  if (!goals.length) return <EmptyAsk text="Pick something to work toward, like a better second serve. Coaches plan around it." action="Add a goal" onPress={go(ADD_GOAL)} />;
  return (
    <View>
      {goals.slice(0, max).map((g, i) => {
        const by = g.targetDate ? `By ${shortDate(g.targetDate)}${g.done ? '' : `, ${goalLeft(g.targetDate)}`}` : '';
        return (
          <React.Fragment key={g.id}>
            {i ? <Hairline /> : null}
            <Pressable accessibilityRole="button" accessibilityLabel={`${g.label}${by ? `. ${by}` : ''}${g.done ? '. Done' : ''}. Mark done, change or remove`} onPress={go({ pathname: '/tennis-sheet', params: { kind: 'goal', id: g.id } })} style={({ pressed }) => [styles.goal, pressed && styles.pressed]}>
              <Ionicons name={g.done ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={g.done ? colors.brand : colors.borderStrong} />
              <View style={styles.grow}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.goalText, g.done && styles.mutedText]}>{g.label}</Text>
                {by || g.done ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.muted}>{g.done ? (by ? `Done · ${by}` : 'Done') : by}</Text> : null}
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textFaint} style={styles.chevron} />
            </Pressable>
          </React.Fragment>
        );
      })}
      {goals.length > max ? <><Hairline /><GoRow name={`All ${goals.length} goals`} onPress={go('/goals')} /></> : null}
    </View>
  );
}

/** The rest of your tennis, a row each, every one saying what it holds and leading to its page. `leave` takes rows a page already shows. */
export function MoreRows({ user, leave = [] }: { user: User; leave?: ('health' | 'tournament' | 'goals' | 'gear' | 'achievements' | 'record' | 'sessions')[] }) {
  const { healthHistory, integrations, healthIsReal } = useApp();
  const healthKnown = !!healthIsReal || isDemo(user.id);
  const next = upcoming(user)[0];
  const medals = evaluateAchievements(user);
  const won = medals.filter((a) => a.unlocked).length;
  const year = wrappedYear();
  const s = user.stats;
  const goalsOpen = user.profile.goals.filter((g) => !g.done).length;
  const health = healthKnown ? healthValue(healthHistory[0], integrations) : undefined;
  const rows: React.ReactElement[] = [];
  if (!leave.includes('record')) rows.push(<GoRow key="record" name="Match record" value={s.matchesPlayed ? `${s.matchesWon} won, ${s.matchesPlayed - s.matchesWon} lost` : 'No matches yet'} onPress={go('/your-sessions')} />);
  if (!leave.includes('sessions')) rows.push(<GoRow key="sessions" name="All your sessions" value={s.sessionsLogged ? `${s.sessionsLogged} logged` : undefined} onPress={go('/your-days')} />);
  if (!leave.includes('tournament')) rows.push(<GoRow key="t" name="Next tournament" value={next ? `${tournamentName(next.name)}, ${inDays(next.startsAt)}` : 'Add one'} short={next ? inDays(next.startsAt).replace(/^./, (c) => c.toUpperCase()) : undefined} onPress={next ? go('/tournaments') : go(EDIT_TOURNAMENTS)} />);
  if (!leave.includes('goals')) rows.push(<GoRow key="g" name="Goals" value={user.profile.goals.length ? (goalsOpen ? `${goalsOpen} in progress` : 'All done') : 'Set one'} onPress={user.profile.goals.length ? go('/goals') : go(ADD_GOAL)} />);
  if (!leave.includes('health')) rows.push(<GoRow key="h" name="Health and recovery" value={health === 'Connect a tracker' ? 'Connect a watch' : health} onPress={go('/health')} />);
  if (!leave.includes('gear')) rows.push(<GoRow key="gear" name="Racket and gear" value={gearValue(user.profile.gear)} onPress={go('/edit-gear')} />);
  if (!leave.includes('achievements')) rows.push(<GoRow key="a" name="Achievements" value={`${won} of ${medals.length} earned`} onPress={go({ pathname: '/tennis-sheet', params: { kind: 'achievements' } })} />);
  if (year) rows.push(<GoRow key="y" name={`Your ${year} in tennis`} value="See your year" onPress={go('/wrapped')} />);
  return <View>{rows.map((r, i) => <React.Fragment key={r.key}>{i ? <Hairline /> : null}{r}</React.Fragment>)}</View>;
}

/** The next tournament said plainly: the name, the date and place, and how many days to go. None: why to add one. */
export function TournamentBlock({ user, big = false }: { user: User; big?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  useTheme();
  const next = upcoming(user)[0];
  if (!next) return <EmptyAsk text="Add a tournament you are aiming for. The days to go count down here." action="Add one" spoken="Add a tournament" onPress={go(EDIT_TOURNAMENTS)} />;
  const place = next.location ? next.location.split(',')[0] : '';
  const when = inDays(next.startsAt);
  const days = Number(when.replace(/\D/g, '')) || 0;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${tournamentName(next.name)}, ${when}, ${shortDate(next.startsAt)}${place ? `, ${place}` : ''}. ${next.registered ? 'Entered' : 'Not entered yet'}. Open your tournaments`} onPress={go('/tournaments')} style={({ pressed }) => [styles.trip, pressed && styles.pressed]}>
      <View style={styles.grow}>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={big ? styles.tripNameBig : styles.tripName}>{tournamentName(next.name)}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.muted}>{[shortDate(next.startsAt), place, next.registered ? 'Entered' : 'Not entered yet'].filter(Boolean).join(' · ')}</Text>
      </View>
      <View style={styles.tripCount}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.tripFigure, { color: colors.brand }]}>{days > 1 ? String(days) : when === 'tomorrow' ? '1' : 'Today'}</Text>
        {days > 1 || when === 'tomorrow' ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.muted}>{days === 1 || when === 'tomorrow' ? 'day to go' : 'days to go'}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} style={styles.chevron} />
    </Pressable>
  );
}

/** "Tennis from Apple Watch": the watch's own name for what it found. */
export const foundWord = (a: DetectedActivity) => `${isTennisActivity(a) ? 'Tennis' : 'A workout'} from ${sourceWord(a)}`;

const styleDefinitions = StyleSheet.create({
  pressed: { opacity: PRESS_DIM },
  grow: { flex: 1, minWidth: 0 },
  chevron: { marginRight: -4 },
  muted: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  mutedText: { color: colors.textMuted },
  action: { minHeight: 32, justifyContent: 'center' },
  actionText: { ...font('600'), fontSize: 15, lineHeight: 20 },
  section: { marginTop: spacing.xxl },
  sectionFirst: { marginTop: spacing.xl },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginBottom: 6 },
  title: { ...typography.heading, lineHeight: 22, color: colors.text },
  titleBig: { ...font('600'), fontSize: 22, lineHeight: 27, letterSpacing: -0.4, color: colors.text },
  line: { ...typography.small, lineHeight: 18, color: colors.textMuted, marginTop: 1 },
  empty: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: 10 },
  emptyStack: { flexDirection: 'column', alignItems: 'flex-start', gap: 6 },
  emptyText: { ...typography.body, lineHeight: 21, color: colors.textMuted },
  figureWrap: { gap: 2 },
  figure: { ...font('600'), letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
  figureLabel: { ...typography.small, lineHeight: 17, color: colors.textMuted },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  whoName: { ...font('600'), fontSize: 18, lineHeight: 23, letterSpacing: -0.2, color: colors.text },
  session: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, paddingVertical: 10 },
  when: { ...typography.caption, ...font('500'), fontSize: 12, lineHeight: 16, color: colors.textMuted },
  sessionTitle: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text },
  cover: { width: 44, height: 44, borderRadius: 8, backgroundColor: colors.surfaceAlt },
  tag: { paddingHorizontal: 8, minHeight: 22, borderRadius: 6, borderWidth: 1, justifyContent: 'center' },
  tagLost: { borderColor: colors.borderStrong, backgroundColor: 'transparent' },
  tagText: { ...font('600'), fontSize: 12, lineHeight: 16, color: colors.textMuted },
  goal: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 9 },
  goalText: { ...typography.body, lineHeight: 20, color: colors.text },
  trip: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: 10 },
  tripName: { ...font('500'), fontSize: 16, lineHeight: 21, color: colors.text },
  tripNameBig: { ...font('600'), fontSize: 19, lineHeight: 24, letterSpacing: -0.2, color: colors.text },
  tripCount: { alignItems: 'flex-end' },
  tripFigure: { ...font('600'), fontSize: 28, lineHeight: 32, letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
});
