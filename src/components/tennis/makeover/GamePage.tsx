import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Button } from '@/components/ui/Button';
import type { User } from '@/data/types';
import { lastMatches, levelWords, playFacts, recordOf, streakWords, thisWeek } from '@/features/players/makeover/facts';
import { shortLength } from '@/features/players/tennisProfile';
import { lastWeekStart } from '@/features/recap/recap';
import { warmRecapAway } from '@/features/recap/recapAway';
import { useApp } from '@/store/AppContext';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale, useLargeText } from '@/theme/textScale';
import { useMonthTones } from '@/components/tennis/month/tones';
import { useToday } from '@/components/tennis/month/useDays';
import { EDIT_PROFILE, EmptyAsk, Figure, GoalRows, MoreRows, Section, SessionLine, TournamentBlock, WaitingRows, WhoRow, go, useSessionWords } from './Parts';

/**
 * A, Your game: who you are as a player, said in words. Your level with what its number means, one button to log,
 * how you play as labelled facts, your record as wins and losses with your last matches under it, your time on court,
 * then your goals and next tournament open on the page, and a row each for the rest.
 */
export function GamePage({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  useTheme();
  const { sessions } = useApp();
  const words = useSessionWords();
  // Moves on at midnight with the page left open: the seven days, and what is in them, stayed on yesterday's (sweep Dec 30).
  const today = useToday();
  const now = useMemo(() => new Date(`${today}T12:00:00`), [today]);
  useEffect(() => { warmRecapAway(user.id, lastWeekStart()); }, [user.id, today]);
  const level = levelWords(user.profile);
  const facts = playFacts(user.profile);
  const rec = recordOf(user);
  const matches = useMemo(() => lastMatches(sessions, user.id, 3), [sessions, user.id]);
  const week = useMemo(() => thisWeek(sessions, user.id, now), [sessions, user.id, now]);
  const large = useLargeText();
  return (
    <View>
      <View style={styles.top}>
        <WhoRow user={user} size={56} />
        <LevelBlock level={level} />
        <View style={styles.button}><Button label="Log a session" onPress={() => router.push('/log-session')} full /></View>
      </View>

      <WaitingRows user={user} />

      <Section title="How you play" action={facts.length ? { label: 'Change', spoken: 'Change how you play', onPress: go(EDIT_PROFILE) } : undefined}>
        {facts.length ? (
          <View style={styles.facts}>
            {facts.map(([label, value]) => (
              <View key={label} accessible accessibilityLabel={`${label}: ${value}`} style={[styles.fact, large && styles.factWide]}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.factLabel}>{label}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.factValue}>{value}</Text>
              </View>
            ))}
          </View>
        ) : <EmptyAsk text="Say how you play, so players know what to expect: your style, hand and favourite court." action="Add" spoken="Add how you play" onPress={go(EDIT_PROFILE)} />}
      </Section>

      <Section title="Your record" line={rec.played ? 'Every match with a result' : undefined} action={rec.played ? { label: 'See all', spoken: 'See all your matches', onPress: go('/your-sessions') } : undefined}>
        {rec.played ? (
          <>
            <View style={styles.recordRow}>
              <Figure figure={String(rec.won)} label={rec.won === 1 ? 'win' : 'wins'} size={34} accent />
              <Figure figure={String(rec.lost)} label={rec.lost === 1 ? 'loss' : 'losses'} size={34} />
              <Figure figure={`${Math.round(rec.share * 100)}%`} label="of matches won" size={34} />
            </View>
            <ShareBar share={rec.share} />
            {matches.length ? (
              <View style={styles.matches}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.subhead}>Last {Math.min(3, matches.length) === 1 ? 'match' : `${Math.min(3, matches.length)} matches`}</Text>
                {matches.slice(0, 3).map((s, i) => <SessionLine key={s.id} s={s} words={words(s)} first={i === 0} />)}
              </View>
            ) : null}
          </>
        ) : <EmptyAsk text={user.stats.matchesPlayed ? 'No results yet. Log a match and who won, and your wins and losses start here.' : 'No matches yet. Log a match and your wins and losses start here.'} action="Log a match" onPress={() => router.push('/log-session')} />}
      </Section>

      <Section title="Time on court">
        {user.stats.sessionsLogged || week.minutes ? (
          <View style={styles.recordRow}>
            {week.minutes ? <Figure figure={shortLength(week.minutes)} label="this week" size={24} /> : null}
            <Figure figure={String(Math.round(user.stats.hoursOnCourt))} label={Math.round(user.stats.hoursOnCourt) === 1 ? 'hour in all' : 'hours in all'} size={24} />
            {streakWords(user.stats.currentStreakDays)
              ? <Figure figure={String(user.stats.currentStreakDays)} label="days in a row" size={24} />
              : <Figure figure={String(user.stats.sessionsLogged)} label={user.stats.sessionsLogged === 1 ? 'session logged' : 'sessions logged'} size={24} />}
          </View>
        ) : <EmptyAsk text="Your hours and days in a row count up from your first session." action="Log one" spoken="Log a session" onPress={() => router.push('/log-session')} />}
      </Section>

      <Section title="Goals" action={user.profile.goals.length ? { label: 'Add', spoken: 'Add a goal', onPress: go({ pathname: '/tennis-sheet', params: { kind: 'goal' } }) } : undefined}>
        <GoalRows user={user} />
      </Section>

      <Section title="Next tournament">
        <TournamentBlock user={user} />
      </Section>

      <Section title="More">
        <MoreRows user={user} leave={['record', 'tournament', 'goals']} />
      </Section>
    </View>
  );
}

/** Your level as a big number with its name and what the number means; none yet, the ask with why. */
export function LevelBlock({ level }: { level: ReturnType<typeof levelWords> }) {
  const styles = useThemedStyles(styleDefinitions);
  if (!level) {
    return <EmptyAsk text="Add your level, so players near you can find a good match." action="Add level" spoken="Add your level" onPress={go({ pathname: '/onboarding', params: { from: 'edit', only: 'rating' } })} />;
  }
  return (
    <View accessible accessibilityLabel={`Your ${level.name}: ${level.figure}, ${level.scale}${level.mark ? `, ${level.mark.toLowerCase()}` : ''}`} style={styles.level}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.levelFigure}>{level.figure}</Text>
      <View style={styles.grow}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.levelName}>Your {level.name}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.muted}>{level.mark ? `${level.scale} · ${level.mark}` : level.scale}</Text>
      </View>
    </View>
  );
}

/** How much of your record is wins, as a bar: the green part is won. */
function ShareBar({ share }: { share: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const tones = useMonthTones();
  return (
    <View accessible={false} style={styles.bar}>
      <View style={[styles.barWon, { flex: Math.max(0.001, share), backgroundColor: tones.won }]} />
      <View style={{ flex: Math.max(0.001, 1 - share) }} />
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  muted: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  top: { marginTop: 6, gap: spacing.lg },
  level: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 4 },
  levelFigure: { ...font('600'), fontSize: 40, lineHeight: 46, letterSpacing: -1.2, color: colors.brand, fontVariant: ['tabular-nums'] },
  levelName: { ...font('600'), fontSize: 16, lineHeight: 21, color: colors.text },
  button: { marginTop: 2 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, marginTop: 4 },
  fact: { width: '50%', paddingRight: spacing.md, gap: 1 },
  factWide: { width: '100%' },
  factLabel: { ...typography.small, lineHeight: 17, color: colors.textMuted },
  factValue: { ...font('500'), fontSize: 16, lineHeight: 21, color: colors.text },
  recordRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.xxl, rowGap: spacing.md, marginTop: 4 },
  bar: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.surfaceAlt, marginTop: 14 },
  barWon: { borderRadius: 3 },
  matches: { marginTop: spacing.lg },
  subhead: { ...typography.smallStrong, lineHeight: 18, color: colors.textMuted, marginBottom: 2 },
});
