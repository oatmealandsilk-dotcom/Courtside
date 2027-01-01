import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { upcoming } from '@/components/tennis/PlayerCard';
import { DayBars } from '@/components/tennis/makeover/PlayPage';
import { LevelBlock } from '@/components/tennis/makeover/GamePage';
import { ADD_GOAL, EDIT_PROFILE, EDIT_TOURNAMENTS, GoalRows, Section, TournamentBlock, go } from '@/components/tennis/makeover/Parts';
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
import { daysTitle, gearValue, healthValue, keyParts, olderWords } from '@/features/players/month/words';
import { isOfficial } from '@/features/players/official';
import { MonthCard } from '@/features/month/MonthCard';
import { shortLength, styleWord, surfaceOf, surfaceWord, weekDays } from '@/features/players/tennisProfile';
import { lastWeekStart } from '@/features/recap/recap';
import { warmRecapAway } from '@/features/recap/recapAway';
import { wrappedYear } from '@/features/wrapped/yearInTennis';
import { evaluateAchievements } from '@/lib/badges';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { mixHex } from '@/features/activity/zones';
import { colors, font, pageIsDark, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { CourtDays } from './CourtDays';
import { CourtScreen } from './CourtScreen';
import { LevelLine } from './LevelLine';
import { Medals } from './Medals';
import { ToAdd, type AddItem } from './ToAdd';
import { YearPicture } from './YearPicture';

/**
 * Your Tennis profile as your own court (owner, Dec 30: features/players/court/courtLook): the last four weeks lying on
 * the court you picked, the day you tap under it, one button to log; then your totals, your level, this week and a part
 * for each thing you have filled in; what is still empty is asked for once, together. It opens on the last day with something on it.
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
  const asksLevel = !isOfficial(user.id) && !(loading && !level);
  const year = wrappedYear();
  const court = courtOf(user);
  const next = upcoming(user)[0];
  const medals = useMemo(() => evaluateAchievements(user), [user]);
  const won = medals.filter((m) => m.unlocked).length;
  const health = healthIsReal || isDemo(user.id) ? healthValue(healthHistory[0], integrations) : undefined;
  const noTracker = health === 'Connect a tracker';
  const hasGear = !!(p.gear?.racket?.trim() || p.gear?.strings?.trim() || p.gear?.shoes?.trim());
  // What is empty is asked for once, in one place, and never before the account is in: it may only not have come yet.
  const toAdd: AddItem[] = loading && !error ? [] : [
    ...(hasGear ? [] : [{ key: 'gear', label: 'Racket', spoken: 'Add your racket', onPress: go('/edit-gear') }]),
    ...(p.goals.length ? [] : [{ key: 'goal', label: 'Goal', spoken: 'Add a goal', onPress: go(ADD_GOAL) }]),
    ...(next ? [] : [{ key: 'trip', label: 'Tournament', spoken: 'Add your next tournament', onPress: go(EDIT_TOURNAMENTS) }]),
    ...(noTracker ? [{ key: 'watch', label: 'Health', spoken: 'Health. Connect a watch', onPress: go('/health') }] : []),
  ];
  const rows = [
    noTracker && toAdd.length ? null : <GoRow key="health" name="Health" value={noTracker ? undefined : health} onPress={go('/health')} />,
    hasGear ? <GoRow key="gear" name={p.gear?.racket?.trim() ? 'Racket' : 'Gear'} value={gearValue(p.gear)} onPress={go('/edit-gear')} /> : null,
    fresh ? null : <GoRow key="days" name="All your days" onPress={go('/your-days')} />,
  ].filter((row): row is React.ReactElement => !!row);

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

      {asksLevel || numbers.length ? (
        <View style={styles.how}>
          {asksLevel ? (
            <Section title="How you play" first>
              {level ? <LevelLine mine profile={p} level={level} /> : <LevelBlock level={null} />}
              {game ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.game}>{game}</Text> : null}
            </Section>
          ) : null}
          {numbers.length ? <View style={styles.numbers}><NumbersLine numbers={numbers} onPress={go('/your-sessions')} large /></View> : null}
        </View>
      ) : null}

      {week.times ? (
        <Section title="This week" right={<Text maxFontSizeMultiplier={TextScale.CARD} style={styles.week}><Text style={[styles.weekFigure, { color: tones.link }]}>{shortLength(week.minutes)}</Text> on court</Text>}>
          <DayBars days={bars} />
        </Section>
      ) : null}

      {/* This month's photos filling the CourtSide mark (features/month). */}
      {waiting ? null : <View style={styles.month}><MonthCard /></View>}

      {next ? (
        <Section title="Next tournament">
          <View style={[styles.trip, { backgroundColor: mixHex(colors.bg, colors.brandDim, pageIsDark() ? 0.7 : 0.6) }]}><TournamentBlock user={user} /></View>
        </Section>
      ) : null}

      {p.goals.length ? (
        <Section title="Goals" action={{ label: 'See all', spoken: 'See all your goals', onPress: go('/goals') }}>
          <GoalRows user={user} />
        </Section>
      ) : null}

      {waiting ? null : <Section title="Achievements" right={<Text maxFontSizeMultiplier={TextScale.CARD} style={styles.week}><Text style={[styles.weekFigure, { color: tones.link }]}>{won}</Text> of {medals.length}</Text>}>
        <Medals medals={medals} onPress={go({ pathname: '/tennis-sheet', params: { kind: 'achievements' } })} />
      </Section>}

      {toAdd.length ? <Section title={toAdd.length > 2 ? 'Make it yours' : 'Still to add'}><ToAdd items={toAdd} /></Section> : null}

      {rows.length ? <View style={styles.rows}>{rows.map((row, i) => <React.Fragment key={row.key}>{i ? <Hairline /> : null}{row}</React.Fragment>)}</View> : null}
      {year ? <View style={styles.year}><YearPicture year={year} surface={court} onPress={go('/wrapped')} /></View> : null}
    </CourtScreen>
  );
}

const styleDefinitions = StyleSheet.create({
  help: { marginTop: spacing.md },
  button: { marginTop: spacing.sm, marginBottom: spacing.md },
  how: { marginTop: spacing.lg, paddingBottom: spacing.sm },
  game: { ...typography.body, lineHeight: 21, color: colors.textMuted, marginTop: 2 },
  week: { ...typography.body, lineHeight: 20, color: colors.textMuted },
  weekFigure: { ...font('600') },
  month: { marginTop: spacing.xxl },
  numbers: { marginTop: spacing.sm },
  trip: { borderRadius: 16, borderCurve: 'continuous', paddingHorizontal: 14, paddingVertical: 4, marginTop: 4 },
  rows: { marginTop: spacing.xl },
  year: { marginTop: spacing.xl },
});
