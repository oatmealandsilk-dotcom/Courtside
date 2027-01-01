import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { upcoming } from '@/components/tennis/PlayerCard';
import { DayBars } from '@/components/tennis/makeover/PlayPage';
import { LevelBlock } from '@/components/tennis/makeover/GamePage';
import { ADD_GOAL, EDIT_PROFILE, EDIT_TOURNAMENTS, Section, go } from '@/components/tennis/makeover/Parts';
import { DayPart, logOn } from '@/components/tennis/month/DayPart';
import { NumbersLine, lineNumbers } from '@/components/tennis/month/NumbersLine';
import { GoRow, Hairline } from '@/components/tennis/month/PlainRows';
import { useMonthTones } from '@/components/tennis/month/tones';
import { useDays, usePostsChecked, useToday } from '@/components/tennis/month/useDays';
import { useJustLogged } from '@/components/tennis/month/useJustLogged';
import { Button } from '@/components/ui/Button';
import { HeightGlide } from '@/components/ui/HeightGlide';
import type { User } from '@/data/types';
import { isDemo } from '@/features/activity/flags';
import { firstName } from '@/features/activity/sessionTags';
import { TrackerHelpCard } from '@/features/activity/TrackerHelpCard';
import { courtOf } from '@/features/players/court/courtLook';
import { levelWords, thisWeek } from '@/features/players/makeover/facts';
import { WEEKS_SHOWN, countDays, lastOnCourt, lastWeeks, openingDay, waitingBefore } from '@/features/players/month/month';
import { daysTitle, healthValue, inDays, keyParts, olderWords } from '@/features/players/month/words';
import { isOfficial } from '@/features/players/official';
import { shortLength, styleWord, surfaceOf, surfaceWord, tournamentName, weekDays } from '@/features/players/tennisProfile';
import { MonthCard } from '@/features/month/MonthCard';
import { lastWeekStart } from '@/features/recap/recap';
import { warmRecapAway } from '@/features/recap/recapAway';
import { wrappedYear } from '@/features/wrapped/yearInTennis';
import { evaluateAchievements } from '@/lib/badges';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { CourtDays } from './CourtDays';
import { CourtScreen } from './CourtScreen';
import { Tiles, type TileItem } from './Tiles';

/**
 * Your Tennis profile as your own court (owner, Dec 30: features/players/court/courtLook): the last four weeks lying on
 * the court you picked, the day you tap under it, one button to log; then your totals, your level, this week and a tile
 * for each thing else. It opens on the last day with something on it.
 */
export function CourtPage({ user, asked }: { user: User; /** A day to open on (the page's own `day`). */ asked?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const { sessions, integrations, healthHistory, healthIsReal, error } = useApp();
  const loading = useStillLoading();
  const tones = useMonthTones();
  const today = useToday();
  const now = useMemo(() => new Date(`${today}T12:00:00`), [today]);
  const days = useDays(user.id, today);
  const checked = usePostsChecked(user.id);
  // Read ahead for Your sessions (opened from here), so its summary is there on its first frame.
  useEffect(() => { warmRecapAway(user.id, lastWeekStart()); }, [user.id, today]);

  const { things, usersById } = days;
  // Nothing of yours is here yet: the court as it will be, nothing asked or counted. A load that failed is not waited for.
  const waiting = loading && !things.size && !error;
  const weeks = useMemo(() => lastWeeks(today, WEEKS_SHOWN), [today]);
  const shown = useMemo(() => weeks.flat(), [weeks]);
  const counts = useMemo(() => countDays(things, shown), [things, shown]);

  // The day it opens on is settled once, so a session coming in from a tracker never swaps the day you are reading.
  const opened = useRef<string | null>(null);
  if (!opened.current && !waiting) opened.current = openingDay({ things, shown, today, asked });
  const [picked, setPicked] = useState<string | null>(null);
  const want = picked ?? opened.current;
  const chosen = want && shown.includes(want) ? want : null;
  const pick = useCallback((day: string) => setPicked(day), []);
  const logToday = useCallback(() => logOn(), []);
  useJustLogged(user.id, sessions, (day) => { if (shown.includes(day)) setPicked(day); });

  // Someone who has played before is never told their court is new: their days may not have come in, or be long ago.
  const fresh = !waiting && !things.size && !error && !user.stats.sessionsLogged;
  const quiet = !fresh && !things.size;
  const title = quiet ? 'Your days on court' : fresh ? 'Your court is ready' : daysTitle(counts);
  const line = quiet ? 'Last four weeks' : fresh ? 'Every day you play leaves a ball here.' : keyParts(counts, WEEKS_SHOWN, lastOnCourt(things), today).map((p) => p.text).join(' · ');

  const older = useMemo(() => olderWords(waitingBefore(things, shown[0]), today, (id) => firstName(usersById.get(id)?.name ?? '')), [things, shown, today, usersById]);
  const numbers = waiting ? [] : lineNumbers(user);
  const week = useMemo(() => thisWeek(sessions, user.id, now), [sessions, user.id, now]);
  const bars = useMemo(() => weekDays(sessions, user.id, now), [sessions, user.id, now]);
  const p = user.profile;
  const surface = surfaceOf(p);
  const game = [styleWord(p), surface ? surfaceWord[surface] : ''].filter(Boolean).join(' · ');
  // A level already here shows at once; only the question for one waits for the account.
  const level = levelWords(p);
  const year = wrappedYear();
  const court = courtOf(user);

  return (
    <CourtScreen
      name={`${firstName(user.name)}’s court`}
      edit={{ spoken: 'Edit your tennis profile', onPress: go(EDIT_PROFILE) }}
      courtHeight={600}
      top={({ width, inset }) => <CourtDays surface={court} width={width} inset={inset} title={title} line={line} weeks={weeks} days={days} today={today} chosen={chosen} onPick={pick} onToday={logToday} />}
    >
      {/* A tracker that stopped sending sessions, or Apple Health with no workouts: one quiet card (features/activity/trackerHelp). */}
      <TrackerHelpCard style={styles.help} />
      {chosen ? <HeightGlide><DayPart key={chosen} day={chosen} today={today} days={days} tones={tones} checked={checked} lead /></HeightGlide> : null}
      <View style={styles.button}><Button label="Log a session" onPress={() => logOn()} full style={{ backgroundColor: colors.brand }} /></View>
      {older ? <><GoRow name={older.name} value={older.value} onPress={go('/your-sessions')} /><Hairline /></> : null}
      {numbers.length ? <NumbersLine numbers={numbers} onPress={go('/your-sessions')} large /> : null}

      {isOfficial(user.id) || (loading && !level) ? null : (
        <Section title="How you play" first>
          <LevelBlock level={level} />
          {game ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.game}>{game}</Text> : null}
        </Section>
      )}

      {week.times ? (
        <Section title="This week" right={<Text maxFontSizeMultiplier={TextScale.CARD} style={styles.week}><Text style={[styles.weekFigure, { color: tones.link }]}>{shortLength(week.minutes)}</Text> on court</Text>}>
          <DayBars days={bars} />
        </Section>
      ) : null}

      {/* This month's photos filling the CourtSide mark (features/month). */}
      {waiting ? null : <View style={styles.month}><MonthCard /></View>}

      <View style={styles.tiles}><Tiles items={tilesOf(user, waiting, healthIsReal || isDemo(user.id) ? healthValue(healthHistory[0], integrations) : undefined)} /></View>
      {year ? <View style={styles.year}><GoRow name={`Your ${year} in tennis`} onPress={go('/wrapped')} /></View> : null}
    </CourtScreen>
  );
}

/** A tile for each thing else; one with nothing in it yet says what to add. */
function tilesOf(user: User, waiting: boolean, health: string | undefined): TileItem[] {
  const p = user.profile;
  const next = upcoming(user)[0];
  const open = p.goals.filter((g) => !g.done);
  const medals = evaluateAchievements(user);
  const recovery = /^(\d+%) recovery$/.exec(health ?? '');
  const sleep = /^(.+) of sleep$/.exec(health ?? '');
  const gear = p.gear?.racket?.trim() || p.gear?.strings?.trim() || p.gear?.shoes?.trim();
  const when = next ? inDays(next.startsAt) : '';
  return [
    next ? { key: 'trip', icon: 'trophy-outline', figure: when.replace(/^in /, '').replace(/^./, (c) => c.toUpperCase()), line: `${/^in /.test(when) ? 'to ' : ''}${tournamentName(next.name)}`, onPress: go('/tournaments') }
      : { key: 'trip', icon: 'trophy-outline', figure: 'Tournament', line: waiting ? ' ' : 'Add your next one', onPress: go(EDIT_TOURNAMENTS) },
    p.goals.length ? { key: 'goals', icon: 'flag-outline', figure: open.length ? `${open.length} ${open.length === 1 ? 'goal' : 'goals'}` : 'Goals done', line: open.length ? open[0].label : `All ${p.goals.length}`, onPress: go('/goals') }
      : { key: 'goals', icon: 'flag-outline', figure: 'Goals', line: waiting ? ' ' : 'Set your first one', onPress: go(ADD_GOAL) },
    { key: 'health', icon: 'heart-outline', figure: recovery?.[1] ?? sleep?.[1] ?? 'Health', line: recovery ? 'Recovery' : sleep ? 'Sleep last night' : health === 'Connect a tracker' ? 'Connect a watch' : health ?? ' ', onPress: go('/health') },
    { key: 'gear', icon: 'tennisball-outline', figure: gear || 'Gear', line: gear ? (p.gear?.racket?.trim() ? 'Your racket' : 'Your gear') : waiting ? ' ' : 'Add your racket', onPress: go('/edit-gear') },
    { key: 'medals', icon: 'ribbon-outline', figure: `${medals.filter((a) => a.unlocked).length} of ${medals.length}`, line: 'Achievements', onPress: go({ pathname: '/tennis-sheet', params: { kind: 'achievements' } }) },
    { key: 'days', icon: 'calendar-outline', figure: 'All your days', line: 'Every month', onPress: go('/your-days') },
  ];
}

const styleDefinitions = StyleSheet.create({
  help: { marginTop: spacing.md },
  button: { marginTop: spacing.sm, marginBottom: spacing.sm },
  game: { ...typography.body, lineHeight: 21, color: colors.textMuted, marginTop: 2 },
  week: { ...typography.body, lineHeight: 20, color: colors.textMuted },
  weekFigure: { ...font('600') },
  month: { marginTop: spacing.xxl },
  tiles: { marginTop: spacing.xxl },
  year: { marginTop: spacing.md },
});
