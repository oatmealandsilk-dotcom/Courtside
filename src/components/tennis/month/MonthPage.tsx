import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { upcoming } from '@/components/tennis/PlayerCard';
import { HeightGlide } from '@/components/ui/HeightGlide';
import type { User } from '@/data/types';
import { isDemo } from '@/features/activity/flags';
import { firstName } from '@/features/activity/sessionTags';
import { WEEKS_SHOWN, countDays, firstDay, lastOnCourt, lastWeeks, openingDay, waitingBefore, weeksFor } from '@/features/players/month/month';
import { daysTitle, gearValue, goalsValue, healthValue, keyParts, olderWords, tournamentValue } from '@/features/players/month/words';
import { localDay } from '@/features/practice/stats';
import { lastWeekStart } from '@/features/recap/recap';
import { warmRecapAway } from '@/features/recap/recapAway';
import { wrappedYear } from '@/features/wrapped/yearInTennis';
import { evaluateAchievements } from '@/lib/badges';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { WeekLetters, WeekRow } from './Calendar';
import { DayPart, logOn } from './DayPart';
import { DaysHead } from './DaysHead';
import { MeRow } from './MeRow';
import { NumbersLine, lineNumbers } from './NumbersLine';
import { GoRow, Hairline } from './PlainRows';
import { useMonthTones } from './tones';
import { useDays, usePostsChecked, useToday } from './useDays';
import { useJustLogged } from './useJustLogged';

const go = (path: Parameters<typeof router.push>[0]) => () => router.push(path);

/**
 * Your Tennis profile as your month (owner, Dec 14): you, the last four weeks as a calendar, the day you tap under
 * it, one quiet line of totals, then a row each for what is left. The page opens on the last day with something on it.
 */
export function MonthPage({ user, asked }: { user: User; /** A day to open on (the page's own `day`). */ asked?: string }) {
  const { sessions, integrations, healthHistory, healthIsReal, error } = useApp();
  const loading = useStillLoading();
  const tones = useMonthTones();
  const today = useToday();
  const days = useDays(user.id, today);
  const checked = usePostsChecked(user.id);
  // Read ahead for Your sessions (opened from here), so its summary is there on its first frame.
  useEffect(() => { warmRecapAway(user.id, lastWeekStart()); }, [user.id]);

  const { things } = days;
  // Nothing of yours is here yet: the calendar as it will be, with nothing asked or counted until it is. A load that
  // failed (no signal) is not waited for: what the phone holds is the answer until the next one.
  const waiting = loading && !things.size && !error;
  const joined = user.joinedAt ? localDay(user.joinedAt) : undefined;
  // Your join date is in the saved copy too, so a new player's two weeks are two from the first frame.
  const count = waiting && !joined ? WEEKS_SHOWN : weeksFor(today, joined, firstDay(things));
  const weeks = useMemo(() => lastWeeks(today, count), [today, count]);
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

  // Your trackers come down by their own request: until it has answered, the row says nothing rather than "Connect a tracker".
  const healthKnown = !!healthIsReal || isDemo(user.id);

  const settled = count === WEEKS_SHOWN;
  // For someone new, from their first match on.
  const numbers = (settled || user.stats.matchesPlayed > 0) && !waiting ? lineNumbers(user) : [];
  // A tag to answer or a session to log from before these weeks, which no dot on the calendar can say.
  const { usersById } = days;
  const older = useMemo(() => olderWords(waitingBefore(things, shown[0]), today, (id) => firstName(usersById.get(id)?.name ?? '')), [things, shown, today, usersById]);
  const next = upcoming(user)[0];
  const trip = tournamentValue(next);
  const medals = evaluateAchievements(user);
  const year = wrappedYear();
  return (
    <View>
      <MeRow user={user} mine tones={tones} ready={!loading} />
      <View style={styles.head}>
        <DaysHead
          title={daysTitle(counts)}
          parts={waiting ? [] : keyParts(counts, count, lastOnCourt(things), today)}
          tones={tones}
          // There as soon as anything is on your log or waits for you: it is the way to Your sessions.
          onSeeAll={settled || things.size ? go('/your-days') : undefined}
        />
      </View>
      <WeekLetters />
      <View style={styles.grid}>
        {weeks.map((week) => (
          <WeekRow key={week[0]} week={week} days={days} today={today} chosen={chosen && week.includes(chosen) ? chosen : null} tones={tones} onPick={pick} onToday={logToday} first={shown[0]} months />
        ))}
      </View>
      <Hairline style={styles.under} />
      {chosen ? (
        <>
          <HeightGlide><DayPart key={chosen} day={chosen} today={today} days={days} tones={tones} checked={checked} /></HeightGlide>
          <Hairline />
        </>
      ) : null}
      {older ? (
        <>
          <GoRow name={older.name} value={older.value} onPress={go('/your-sessions')} />
          <Hairline />
        </>
      ) : null}
      {numbers.length ? (
        <>
          <NumbersLine numbers={numbers} onPress={go('/your-sessions')} />
          <Hairline />
        </>
      ) : null}
      <GoRow name="Health" value={healthKnown ? healthValue(healthHistory[0], integrations) : undefined} onPress={go('/health')} />
      <Hairline />
      <GoRow name="Next tournament" value={waiting && !next ? undefined : trip.text} short={trip.short} onPress={next ? go('/tournaments') : go({ pathname: '/onboarding', params: { from: 'edit', step: '4' } })} />
      <Hairline />
      <GoRow name="Goals" value={waiting && !user.profile.goals.length ? undefined : goalsValue(user.profile.goals)} onPress={user.profile.goals.length ? go('/goals') : go({ pathname: '/tennis-sheet', params: { kind: 'goal' } })} />
      <Hairline />
      <GoRow name="Gear" value={waiting && !user.profile.gear ? undefined : gearValue(user.profile.gear)} onPress={go('/edit-gear')} />
      <Hairline />
      <GoRow name="Achievements" value={`${medals.filter((a) => a.unlocked).length} of ${medals.length}`} onPress={go({ pathname: '/tennis-sheet', params: { kind: 'achievements' } })} />
      {year ? (
        <>
          <Hairline />
          <GoRow name={`Your ${year} in tennis`} onPress={go('/wrapped')} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { marginTop: 15 },
  // Each day carries 4 points of the 8 between weeks on either side (DayCell).
  grid: { marginTop: 4 },
  under: { marginTop: 11 },
});
