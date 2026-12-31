import React, { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { ScoreBoardCompact } from '@/components/session/ScoreBoard';
import { useToday } from '@/components/tennis/month/useDays';
import { Button } from '@/components/ui/Button';
import type { User } from '@/data/types';
import { lastMatches, levelWords, thisWeek, weekSentence, whenWord } from '@/features/players/makeover/facts';
import { styleWord } from '@/features/players/tennisProfile';
import { lostOf } from '@/features/practice/stats';
import { lastWeekStart } from '@/features/recap/recap';
import { warmRecapAway } from '@/features/recap/recapAway';
import { useApp } from '@/store/AppContext';
import { PRESS_DIM } from '@/theme/press';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography, withAlpha } from '@/theme';
import { TextScale, useLargeText } from '@/theme/textScale';
import { EmptyAsk, GoalRows, MoreRows, ResultTag, Section, TournamentBlock, WaitingRows, useSessionWords } from './Parts';

/**
 * C, Scoreboard: one bold top, drawn over faint court lines, with your name and three big numbers each named in plain
 * words (your level and what it is out of, your wins and losses, your hours), then your last match as its score, your
 * next tournament with the days to go, and the rest under larger names.
 */
export function ScoreboardPage({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  useTheme();
  const { sessions } = useApp();
  const words = useSessionWords();
  // Moves on at midnight with the page left open: the seven days, and what is in them, stayed on yesterday's (sweep Dec 30).
  const today = useToday();
  const now = useMemo(() => new Date(`${today}T12:00:00`), [today]);
  useEffect(() => { warmRecapAway(user.id, lastWeekStart()); }, [user.id, today]);
  const level = levelWords(user.profile);
  const last = useMemo(() => lastMatches(sessions, user.id, 1)[0], [sessions, user.id]);
  const week = useMemo(() => thisWeek(sessions, user.id, now), [sessions, user.id, now]);
  const s = user.stats;
  const lost = lostOf(s);
  const record = s.matchesWon + lost > 0;
  const hours = Math.round(s.hoursOnCourt);
  const large = useLargeText();
  // A narrow phone (or a zoomed page) takes the numbers a size down, so "24–17" never runs into its line.
  const narrow = useWindowDimensions().width < 380;
  const sub = [user.location.split(',')[0], styleWord(user.profile)].filter(Boolean).join(' · ');
  const cells: { figure: string; label: string; under?: string; ask?: () => void }[] = [
    level ? { figure: level.figure, label: level.name, under: level.mark || level.scale.replace('on a scale from 1 to ', 'out of ') } : { figure: '–', label: 'Your level', under: 'Tap to add', ask: () => router.push({ pathname: '/onboarding', params: { from: 'edit', only: 'rating' } }) },
    { figure: record ? `${s.matchesWon}–${lost}` : '–', label: 'Won–lost', under: record ? 'all matches' : s.matchesPlayed ? 'no results yet' : 'no matches yet' },
    { figure: hours ? String(hours) : '–', label: hours === 1 ? 'Hour played' : 'Hours played', under: hours ? 'in all' : 'none yet' },
  ];
  return (
    <View>
      <View style={styles.hero}>
        <CourtLines />
        <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2} style={styles.name}>{user.name}</Text>
        {sub ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.sub}>{sub}</Text> : null}
        <View style={[styles.board, large && styles.boardStack]}>
          {cells.map((c, i) => {
            const body = (
              <>
                <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={1} style={[styles.boardFigure, narrow && styles.boardFigureNarrow, i === 0 && { color: colors.brand }]}>{c.figure}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.boardLabel}>{c.label}</Text>
                {c.under ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.boardUnder}>{c.under}</Text> : null}
              </>
            );
            const style = [styles.cell, i === 1 && !large && styles.cellWide, i > 0 && !large && styles.cellDivide, large && styles.cellStack];
            return c.ask
              ? <Pressable key={c.label} accessibilityRole="button" accessibilityLabel="Add your level" onPress={c.ask} style={({ pressed }) => [...style, pressed && styles.pressed]}>{body}</Pressable>
              : <View key={c.label} accessible accessibilityLabel={`${c.figure}, ${c.label}${c.under ? `, ${c.under}` : ''}`} style={style}>{body}</View>;
          })}
        </View>
      </View>
      <View style={styles.button}><Button label="Log a session" onPress={() => router.push('/log-session')} full /></View>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.week}>{weekSentence(week)}</Text>

      <WaitingRows user={user} big />

      <Section big title="Last match" action={last ? { label: 'See all', spoken: 'See all your sessions', onPress: () => router.push('/your-days') } : undefined}>
        {last ? (() => {
          const w = words(last);
          return (
            <Pressable accessibilityRole="button" accessibilityLabel={`${whenWord(last.day)}. ${w.title}. ${w.score}. ${w.line}. Open`} onPress={w.open} style={({ pressed }) => [styles.match, pressed && styles.pressed]}>
              <View style={styles.matchTop}>
                <View style={styles.grow}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.boardUnder}>{whenWord(last.day)}{w.line ? ` · ${w.line}` : ''}</Text>
                  <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.matchTitle}>{w.title}</Text>
                </View>
                <ResultTag s={last} />
                <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
              </View>
              {last.sets?.length ? <View style={styles.score}><ScoreBoardCompact sets={last.sets} youWon={last.won} ended={last.ended} /></View> : null}
            </Pressable>
          );
        })() : <EmptyAsk text="Log a match and its score shows here, big." action="Log a match" onPress={() => router.push('/log-session')} />}
      </Section>

      <Section big title="Next tournament">
        <TournamentBlock user={user} big />
      </Section>

      <Section big title="Goals" action={user.profile.goals.length ? { label: 'Add', spoken: 'Add a goal', onPress: () => router.push({ pathname: '/tennis-sheet', params: { kind: 'goal' } }) } : undefined}>
        <GoalRows user={user} max={2} />
      </Section>

      <Section big title="More">
        <MoreRows user={user} leave={['tournament', 'goals', 'record']} />
      </Section>
    </View>
  );
}

/** A tennis court from above, in faint lines behind the top: the doubles outline, the singles lines, the service boxes. */
function CourtLines() {
  const styles = useThemedStyles(styleDefinitions);
  useTheme();
  const line = withAlpha(colors.court, 0.11);
  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={styles.court}>
      <View style={[styles.courtOuter, { borderColor: line }]}>
        <View style={[styles.singles, { borderColor: line }]} />
        <View style={[styles.net, { backgroundColor: withAlpha(colors.court, 0.15) }]} />
        <View style={[styles.serviceLeft, { borderColor: line }]} />
        <View style={[styles.serviceRight, { borderColor: line }]} />
        <View style={[styles.centre, { backgroundColor: line }]} />
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  pressed: { opacity: PRESS_DIM },
  grow: { flex: 1, minWidth: 0 },
  // The top runs to the page's edges, its words back in line with the page's.
  hero: { marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing.xl, overflow: 'hidden', backgroundColor: colors.bgElevated, borderBottomWidth: StyleSheet.hairlineWidth, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  // In the top's upper right, beside the name, clear of the numbers.
  court: { position: 'absolute', top: 12, right: -36, width: '52%' },
  // Lying on its side: the court's length runs across the phone.
  courtOuter: { width: '100%', aspectRatio: 2.17, borderWidth: 1.5 },
  singles: { position: 'absolute', left: -1.5, right: -1.5, top: '12.5%', bottom: '12.5%', borderTopWidth: 1.5, borderBottomWidth: 1.5 },
  net: { position: 'absolute', left: '50%', top: -12, bottom: -12, width: 2, marginLeft: -1 },
  serviceLeft: { position: 'absolute', left: '23%', top: '12.5%', bottom: '12.5%', borderLeftWidth: 1.5 },
  serviceRight: { position: 'absolute', right: '23%', top: '12.5%', bottom: '12.5%', borderRightWidth: 1.5 },
  centre: { position: 'absolute', left: '23%', right: '23%', top: '50%', height: 1.5, marginTop: -0.75 },
  name: { ...font('600'), fontSize: 30, lineHeight: 35, letterSpacing: -0.8, color: colors.text },
  sub: { ...typography.body, lineHeight: 20, color: colors.textMuted, marginTop: 2 },
  board: { flexDirection: 'row', marginTop: spacing.xl },
  boardStack: { flexDirection: 'column', gap: spacing.md },
  cell: { flex: 1, minWidth: 0, gap: 1 },
  cellWide: { flex: 1.25 },
  cellStack: { flex: 0 },
  cellDivide: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.borderStrong, paddingLeft: spacing.md },
  boardFigure: { ...font('600'), fontSize: 32, lineHeight: 38, letterSpacing: -1.2, color: colors.text, fontVariant: ['tabular-nums'] },
  boardFigureNarrow: { fontSize: 26, lineHeight: 32, letterSpacing: -0.8 },
  boardLabel: { ...font('600'), fontSize: 13, lineHeight: 17, color: colors.text },
  boardUnder: { ...typography.small, lineHeight: 17, color: colors.textMuted },
  button: { marginTop: spacing.xl },
  week: { ...typography.body, lineHeight: 20, color: colors.textMuted, marginTop: spacing.md, textAlign: 'center' },
  match: { paddingVertical: 8, gap: spacing.md },
  matchTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  matchTitle: { ...font('600'), fontSize: 19, lineHeight: 24, letterSpacing: -0.2, color: colors.text, marginTop: 2 },
  score: { alignSelf: 'flex-start' },
});
