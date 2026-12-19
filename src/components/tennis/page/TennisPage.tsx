import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { upcoming } from '@/components/tennis/PlayerCard';
import { DayBars, MonthBars } from '@/components/tennis/makeover/PlayPage';
import { EmptyAsk, GoalRows, MoreRows, SessionLine, WaitingRows, useSessionWords } from '@/components/tennis/makeover/Parts';
import { WashBand } from '@/components/tennis/makeover/SoftWash';
import { WordRow } from '@/components/tennis/month/PlainRows';
import { TournamentRow, goalSub } from '@/components/tennis/month/TheirPage';
import { DottedRule } from '@/components/ui/DottedRule';
import type { User } from '@/data/types';
import { lastSessions, monthCompare, monthHours, thisWeek, weekSentence } from '@/features/players/makeover/facts';
import { bagRows, coverOf, sessionPosts, usualCourt } from '@/features/players/page/pageFacts';
import { shortLength, weekDays } from '@/features/players/tennisProfile';
import { usePostsOf } from '@/features/posts/useLoads';
import { lastWeekStart } from '@/features/recap/recap';
import { warmRecapAway } from '@/features/recap/recapAway';
import { evaluateAchievements } from '@/lib/badges';
import { useApp } from '@/store/AppContext';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { Bag, CourtRow, HeroBand, HeroPlain, LatestSessions, MyActions, PagePart, PlayerActions, SessionStrip, SpecSheet, useSessionCovers } from './PageParts';

/*
 * The redrawn Tennis profile (features/players/page/tennisPageLook): 'A' the card, opened; 'B' on court. Yours and
 * someone else's in each. Someone else's shows only what they share (their posts, their profile, their totals): never
 * their log, their health or their injuries. A part with nothing in it is not drawn.
 */

const EDIT_PLAY = { pathname: '/onboarding', params: { from: 'edit', step: '0' } } as const;

/** Someone else's page, or yours, in direction A or B. */
export function TennisPage({ user, mine, look }: { user: User; mine: boolean; look: 'A' | 'B' }) {
  return mine ? <Mine user={user} look={look} /> : <Theirs user={user} look={look} />;
}

/** The column's width, for B's big picture. */
function useWidth(): [number, (w: number) => void] {
  const [w, setW] = useState(0);
  return [w, (next) => { const r = Math.floor(next); if (r > 0 && r !== w) setW(r); }];
}

function Theirs({ user, look }: { user: User; look: 'A' | 'B' }) {
  const styles = useThemedStyles(styleDefinitions);
  const { posts } = useApp();
  // Their posts, asked for as the page opens (as their profile does), so the pictures are whole.
  usePostsOf(user.id);
  const sessions = useMemo(() => sessionPosts(posts, user.id), [posts, user.id]);
  const court = useMemo(() => usualCourt(posts, user.id), [posts, user.id]);
  const [width, onWidth] = useWidth();
  const first = user.name.split(' ')[0];
  const goals = [...user.profile.goals].sort((a, b) => Number(a.done) - Number(b.done));
  const won = evaluateAchievements(user).filter((a) => a.unlocked);
  const trips = upcoming(user);
  const hasPlay = !!(user.profile.playStyle || user.profile.handedness || user.profile.backhand || user.profile.preferredSurface || user.profile.fitnessLevel || user.profile.yearsPlaying != null || user.profile.startedYear);
  const parts: React.ReactNode[] = [];
  if (sessions.length) {
    parts.push(
      <PagePart key="recent" title="Recent sessions" line={`${sessions.length === 1 ? '1 session' : `${sessions.length} sessions`} ${first} posted`}>
        {look === 'A' ? <SessionStrip user={user} posts={sessions} /> : <LatestSessions user={user} posts={sessions} width={width} />}
      </PagePart>,
    );
  }
  if (hasPlay || court) {
    parts.push(
      <PagePart key="play" title="How they play">
        <SpecSheet user={user} />
        {court ? <CourtRow court={court} /> : null}
      </PagePart>,
    );
  }
  if (bagRows(user.profile.gear).length) parts.push(<PagePart key="bag" title="In the bag"><Bag user={user} /></PagePart>);
  if (trips.length) parts.push(<PagePart key="t" title="Tournaments">{trips.map((t) => <TournamentRow key={t.id} t={t} />)}</PagePart>);
  if (goals.length) parts.push(<PagePart key="g" title="Goals">{goals.map((g) => <WordRow key={g.id} title={g.label} sub={goalSub(g)} quiet={g.done} />)}</PagePart>);
  // Three of them, and how many more: a long list of medals is not what a visitor came for.
  if (won.length) parts.push(<PagePart key="a" title="Achievements" line={`${won.length} earned`}>{won.slice(0, 3).map(({ achievement: a }) => <WordRow key={a.id} title={a.name} sub={a.description.replace(/\byour\b/g, 'their').replace(/\.$/, '')} />)}{won.length > 3 ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.more}>And {won.length - 3} more</Text> : null}</PagePart>);
  return (
    <View onLayout={(e) => onWidth(e.nativeEvent.layout.width)} style={styles.page}>
      {look === 'A' ? <HeroBand user={user} mine={false} /> : <HeroPlain user={user} mine={false} />}
      <PlayerActions user={user} />
      {parts.map((part, i) => <React.Fragment key={i}><DottedRule gap={spacing.xl} />{part}</React.Fragment>)}
    </View>
  );
}

/** This week: the time on court in big figures, its sessions, and a bar a day; on B the soft band under it, as before. */
function ThisWeek({ user, band }: { user: User; band: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { sessions } = useApp();
  const week = useMemo(() => thisWeek(sessions, user.id), [sessions, user.id]);
  const days = useMemo(() => weekDays(sessions, user.id), [sessions, user.id]);
  return (
    <View style={band ? styles.weekBand : null}>
      {band ? <WashBand bleed={spacing.lg} below={spacing.md} /> : null}
      <PagePart title="This week">
        {week.times ? (
          <View accessible accessibilityLabel={weekSentence(week)} style={styles.weekHead}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.weekFigure}>{shortLength(week.minutes)}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.weekWords}>on court in the last 7 days, {week.times === 1 ? '1 session' : `${week.times} sessions`}</Text>
          </View>
        ) : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.weekWords}>No tennis in the last 7 days. Each day you play gets a bar here.</Text>}
        <DayBars days={days} />
      </PagePart>
    </View>
  );
}

function Mine({ user, look }: { user: User; look: 'A' | 'B' }) {
  const styles = useThemedStyles(styleDefinitions);
  useTheme();
  const { sessions } = useApp();
  const words = useSessionWords();
  useEffect(() => { warmRecapAway(user.id, lastWeekStart()); }, [user.id]);
  const recent = useMemo(() => lastSessions(sessions, user.id, 4), [sessions, user.id]);
  // The picture each of your sessions was posted with, beside it.
  const covers = useSessionCovers(user.id);
  const months = useMemo(() => { const all = monthHours(sessions, user.id, 6); const at = all.findIndex((m) => m.minutes > 0); return all.slice(Math.max(0, Math.min(at < 0 ? 3 : at, all.length - 3))); }, [sessions, user.id]);
  const compare = monthCompare(months);
  const s = user.stats;
  const gear = bagRows(user.profile.gear);
  return (
    <View style={styles.page}>
      {look === 'A' ? <HeroBand user={user} mine /> : <HeroPlain user={user} mine />}
      <MyActions />
      {look === 'A' ? <DottedRule gap={spacing.xl} /> : <View style={styles.weekRoom} />}
      <ThisWeek user={user} band={look === 'B'} />
      <WaitingRows user={user} />
      <DottedRule gap={spacing.xl} />
      <PagePart title="Recent sessions" action={recent.length ? { label: 'See all', spoken: 'See all your sessions', onPress: () => router.push('/your-days') } : undefined}>
        {recent.length
          ? recent.map((x, i) => <SessionLine key={x.id} s={x} words={words(x)} first={i === 0} cover={covers.get(x.id) ? coverOf(covers.get(x.id)!) : undefined} />)
          : <EmptyAsk text="Nothing logged yet. Each session you log shows up here, newest first." action="Log one" spoken="Log a session" onPress={() => router.push('/log-session')} />}
      </PagePart>
      <DottedRule gap={spacing.xl} />
      <PagePart title="Your progress" line={compare ?? 'Hours of tennis each month'}>
        <MonthBars months={months} />
        {s.longestStreakDays >= 2 ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>Your longest streak is <Text style={styles.strong}>{s.longestStreakDays} days</Text>.</Text> : null}
      </PagePart>
      <DottedRule gap={spacing.xl} />
      <PagePart title="How you play" action={{ label: 'Edit', spoken: 'Edit how you play', onPress: () => router.push(EDIT_PLAY) }}>
        <SpecSheet user={user} />
      </PagePart>
      <DottedRule gap={spacing.xl} />
      <PagePart title="In your bag" action={gear.length ? { label: 'Edit', spoken: 'Edit your gear', onPress: () => router.push('/edit-gear') } : undefined}>
        {gear.length ? <Bag user={user} /> : <EmptyAsk text="Your racket, strings and shoes, for anyone who asks what you play with." action="Add" spoken="Add your gear" onPress={() => router.push('/edit-gear')} />}
      </PagePart>
      <DottedRule gap={spacing.xl} />
      <PagePart title="Goals" action={user.profile.goals.length ? { label: 'Add', spoken: 'Add a goal', onPress: () => router.push({ pathname: '/tennis-sheet', params: { kind: 'goal' } }) } : undefined}>
        <GoalRows user={user} max={2} />
      </PagePart>
      <DottedRule gap={spacing.xl} />
      <PagePart title="More">
        <MoreRows user={user} leave={['goals', 'sessions', 'record', 'gear']} />
      </PagePart>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { paddingBottom: spacing.xxl },
  weekRoom: { height: spacing.lg },
  weekBand: { paddingTop: spacing.lg, paddingBottom: spacing.lg },
  weekHead: { marginTop: 2, gap: 2 },
  weekFigure: { ...font('600'), fontSize: 34, lineHeight: 40, letterSpacing: -1, color: colors.text, fontVariant: ['tabular-nums'] },
  weekWords: { ...typography.body, lineHeight: 20, color: colors.textMuted },
  more: { ...typography.small, lineHeight: 18, color: colors.textMuted, paddingTop: 4 },
  note: { ...typography.body, lineHeight: 21, color: colors.textMuted, marginTop: spacing.lg },
  strong: { ...font('600'), color: colors.text },
});
