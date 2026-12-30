import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Button } from '@/components/ui/Button';
import type { User } from '@/data/types';
import { lastSessions, levelWords, monthCompare, monthHours, thisWeek, weekSentence } from '@/features/players/makeover/facts';
import { shortLength, weekDays } from '@/features/players/tennisProfile';
import { lostOf } from '@/features/practice/stats';
import { lastWeekStart } from '@/features/recap/recap';
import { warmRecapAway } from '@/features/recap/recapAway';
import { useApp } from '@/store/AppContext';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, pageIsDark, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useMonthTones } from '@/components/tennis/month/tones';
import { useToday } from '@/components/tennis/month/useDays';
import { EmptyAsk, GoalRows, MoreRows, Section, SessionLine, WaitingRows, WhoRow, useSessionWords } from './Parts';
import { WashBand } from './SoftWash';
import { CourtGlowBand } from '@/components/tennis/PlayerCard';

/** A bar's length, short enough for a seventh of the phone: "45m", "80m", "2h", "2.5h". */
const barWord = (m: number) => (m < 120 ? `${Math.round(m)}m` : `${Math.round(m / 30) / 2}h`);

const LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const dayLetter = (day: string) => LETTER[new Date(`${day}T12:00:00`).getDay()];

/**
 * B, Your play: what you did lately, first. This week in one sentence with a bar for each day (its letter under it),
 * the button to log, your last sessions in words ("You beat Mira", "6–4 6–3 · 1h 30m"), then how you are doing month
 * by month with the hours on each bar, your goals, and a row each for the rest.
 */
export function PlayPage({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const { theme } = useTheme();
  const { sessions } = useApp();
  const words = useSessionWords();
  // Moves on at midnight with the page left open: the seven days, and what is in them, stayed on yesterday's (sweep Dec 30).
  const today = useToday();
  const now = useMemo(() => new Date(`${today}T12:00:00`), [today]);
  useEffect(() => { warmRecapAway(user.id, lastWeekStart()); }, [user.id, today]);
  const level = levelWords(user.profile);
  const week = useMemo(() => thisWeek(sessions, user.id, now), [sessions, user.id, now]);
  const days = useMemo(() => weekDays(sessions, user.id, now), [sessions, user.id, now]);
  const recent = useMemo(() => lastSessions(sessions, user.id, 4), [sessions, user.id]);
  // Six months, or from the first month with tennis in it (at least three), so a new player is not shown empty months.
  const months = useMemo(() => { const all = monthHours(sessions, user.id, 6, now); const first = all.findIndex((m) => m.minutes > 0); return all.slice(Math.max(0, Math.min(first < 0 ? 3 : first, all.length - 3))); }, [sessions, user.id, now]);
  const compare = monthCompare(months);
  const streak = user.stats.currentStreakDays;
  return (
    <View>
      {/* Dec 22 polish: a little air under the header, and room between the name and the band's top edge (the picture sat
          right on it). */}
      <View style={styles.who}>
        <WhoRow user={user} size={44} line={[level ? `${level.name} ${level.figure}` : '', level?.mark, user.location.split(',')[0]].filter(Boolean).join(' · ')} />
      </View>

      {/* This week on the soft band, edge to edge (owner, Dec 16: "Make the gradient again from edge to edge and make it
          like before"): no card; its fade runs on into the room under the button, so nothing below it moves. */}
      <View style={styles.week}>
      {/* Dec 22, owner: the Tennis profile card's Court glow here too ("When you click in the tennis profile it should
          look like this too"); the soft band is off (SoftWash) and draws nothing on the other courts. */}
      {theme === 'clean' ? <CourtGlowBand bleed={spacing.lg} below={spacing.xl} /> : <WashBand bleed={spacing.lg} below={spacing.xl} />}
      <Section title="This week" first>
        {week.times ? (
          <View accessible accessibilityLabel={weekSentence(week)} style={styles.weekHead}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.weekFigure}>{shortLength(week.minutes)}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.weekWords}>on court in the last 7 days, {week.times === 1 ? '1 session' : `${week.times} sessions`}</Text>
          </View>
        ) : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.weekWords}>No tennis in the last 7 days. Each day you play gets a bar here.</Text>}
        <DayBars days={days} />
        <View style={styles.button}><Button label="Log a session" onPress={() => router.push('/log-session')} full /></View>
      </Section>
      </View>

      <WaitingRows user={user} />

      <Section title="Recent sessions" action={recent.length ? { label: 'See all', spoken: 'See all your sessions', onPress: () => router.push('/your-days') } : undefined}>
        {recent.length
          ? recent.map((s, i) => <SessionLine key={s.id} s={s} words={words(s)} first={i === 0} />)
          : <EmptyAsk text="Nothing logged yet. Each session you log shows up here, newest first." action="Log one" spoken="Log a session" onPress={() => router.push('/log-session')} />}
      </Section>

      <Section title="Your progress" line={compare ?? 'Hours of tennis each month'}>
        <MonthBars months={months} />
        {streak >= 2 ? (
          <View style={styles.streak} accessible accessibilityLabel={`${streak} days in a row. Your best is ${user.stats.longestStreakDays}`}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.streakText}><Text style={styles.strong}>{streak} days in a row</Text> playing right now. Your best is {user.stats.longestStreakDays}.</Text>
          </View>
        ) : null}
        {user.stats.matchesWon + lostOf(user.stats) ? (
          <View style={styles.streak}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.streakText}><Text style={styles.strong}>{user.stats.matchesWon.toLocaleString('en-US')} won, {lostOf(user.stats).toLocaleString('en-US')} lost</Text> in all your matches</Text>
          </View>
        ) : null}
      </Section>

      <Section title="Goals" action={user.profile.goals.length ? { label: 'Add', spoken: 'Add a goal', onPress: () => router.push({ pathname: '/tennis-sheet', params: { kind: 'goal' } }) } : undefined}>
        <GoalRows user={user} max={2} />
      </Section>

      <Section title="More">
        <MoreRows user={user} leave={['goals', 'sessions', 'record']} />
      </Section>
    </View>
  );
}

/** The last seven days as bars, today last, each with its day's letter under it and today's in green. */
export function DayBars({ days }: { days: ReturnType<typeof weekDays> }) {
  const styles = useThemedStyles(styleDefinitions);
  const tones = useMonthTones();
  const most = Math.max(60, ...days.map((d) => d.minutes));
  // "Today" sits on the band: on a light page its tint is the court's pale one, which Melbourne's blue needs a shade
  // deeper to read on (tones.onCourt, made for that tint); on a dark page the band is fainter than the words need.
  const todayInk = pageIsDark() ? tones.link : tones.onCourt;
  return (
    <View accessible accessibilityLabel={days.map((d) => `${d.today ? 'Today' : dayLetter(d.day)}: ${d.minutes ? shortLength(d.minutes) : 'none'}`).join(', ')} style={styles.days}>
      {days.map((d) => (
        <View key={d.day} style={styles.dayCol}>
          <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={styles.monthFigure}>{d.minutes ? barWord(d.minutes) : ''}</Text>
          <View style={styles.dayTrack}>
            <View style={[styles.dayBar, { height: d.minutes ? Math.max(6, Math.round((d.minutes / most) * 56)) : 3, backgroundColor: d.minutes ? tones.won : colors.border }]} />
          </View>
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.dayLetter, d.today && { color: todayInk, ...font('600') }]}>{d.today ? 'Today' : dayLetter(d.day)}</Text>
        </View>
      ))}
    </View>
  );
}

/** Hours of tennis in each of the last six months, the number over each bar and the month under it. */
function MonthBars({ months }: { months: ReturnType<typeof monthHours> }) {
  const styles = useThemedStyles(styleDefinitions);
  const tones = useMonthTones();
  const most = Math.max(60, ...months.map((m) => m.minutes));
  if (!months.some((m) => m.minutes)) return <EmptyAsk text="Your hours each month show here once you log some tennis." action="Log one" spoken="Log a session" onPress={() => router.push('/log-session')} />;
  return (
    <View accessible accessibilityLabel={months.map((m) => `${m.label}: ${m.minutes && m.minutes < 60 ? `${Math.round(m.minutes)} minutes` : `${Math.round(m.minutes / 60)} ${Math.round(m.minutes / 60) === 1 ? 'hour' : 'hours'}`}`).join(', ')} style={styles.months}>
      {months.map((m) => (
        <View key={m.key} style={styles.monthCol}>
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.monthFigure, m.current && { color: tones.link }]}>{m.minutes ? (m.minutes < 60 ? `${Math.round(m.minutes)}m` : `${Math.round(m.minutes / 60).toLocaleString('en-US')}h`) : ''}</Text>
          <View style={styles.monthTrack}>
            <View style={[styles.monthBar, { height: m.minutes ? Math.max(6, Math.round((m.minutes / most) * 72)) : 3, backgroundColor: m.minutes ? (m.current ? tones.won : tones.courtEdge) : colors.border }]} />
          </View>
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.dayLetter, m.current && { color: tones.link, ...font('600') }]}>{m.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  muted: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  strong: { ...font('600'), color: colors.text },
  who: { paddingTop: spacing.sm },
  // The band's part: the same room above This week and under the button the card had, the words on the page's gutter;
  // set 16 under the name row (Dec 22 polish) so the band's top edge never touches the picture.
  week: { marginTop: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.lg },
  weekHead: { marginTop: 2, gap: 2 },
  weekFigure: { ...font('600'), fontSize: 34, lineHeight: 40, letterSpacing: -1, color: colors.text, fontVariant: ['tabular-nums'] },
  weekWords: { ...typography.body, lineHeight: 20, color: colors.textMuted },
  button: { marginTop: spacing.lg },
  days: { flexDirection: 'row', alignItems: 'flex-end', marginTop: spacing.lg, gap: 6 },
  dayCol: { flex: 1, alignItems: 'center', gap: 4 },
  dayTrack: { height: 56, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  dayBar: { width: '62%', borderRadius: 4 },
  dayLetter: { fontSize: 12, lineHeight: 16, color: colors.textMuted },
  months: { flexDirection: 'row', alignItems: 'flex-end', marginTop: spacing.md, gap: 10 },
  monthCol: { flex: 1, alignItems: 'center', gap: 4 },
  monthTrack: { height: 72, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  monthBar: { width: '70%', borderRadius: 4 },
  monthFigure: { ...font('600'), fontSize: 12, lineHeight: 16, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  streak: { marginTop: spacing.lg, gap: 2 },
  streakText: { ...typography.body, lineHeight: 21, color: colors.textMuted },
});
