import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { upcoming } from '@/components/tennis/PlayerCard';
import type { TournamentEntry, User } from '@/data/types';
import { goalLeft, inDays } from '@/features/players/month/words';
import { eventDate, perWeekText, playingFor, shortDate, tournamentName, yearsWords } from '@/features/players/tennisProfile';
import { usePerWeek } from '@/features/players/usePerWeek';
import { evaluateAchievements, fitnessLabel, surfaceLabel } from '@/lib/badges';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { MeRow } from './MeRow';
import { NumbersLine, lineNumbers } from './NumbersLine';
import { FactRow, Hairline, Part, WordRow } from './PlainRows';
import { useMonthTones } from './tones';

/**
 * Someone else's Tennis profile, in the same calm look and nothing more than they share: who they are, their totals,
 * how they play, and the tournaments, goals, gear and achievements they have. No days, no sessions, no health.
 */
export function TheirPage({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const tones = useMonthTones();
  const week = usePerWeek(user);
  const numbers = lineNumbers(user);
  const p = user.profile;
  const gear = p.gear ?? {};
  const play = playingFor(p);
  const goals = [...p.goals].sort((a, b) => Number(a.done) - Number(b.done));
  const won = evaluateAchievements(user).filter((a) => a.unlocked);
  return (
    <View>
      <MeRow user={user} mine={false} tones={tones} />
      {numbers.length ? <><Hairline style={{ marginTop: 15 }} /><NumbersLine numbers={numbers} /><Hairline /></> : <Hairline style={{ marginTop: 15 }} />}
      <Part first>
        <FactRow name="Plays" value={p.handedness === 'right' ? 'Right-handed' : 'Left-handed'} />
        <FactRow name="Backhand" value={p.backhand === 'one-handed' ? 'One-handed' : 'Two-handed'} />
        {week && week.value > 0 ? <FactRow name="On court" value={`${perWeekText(week.value)} ${perWeekText(week.value) === '1' ? 'time' : 'times'} a week`} /> : null}
        {play ? <FactRow name="Experience" value={yearsWords(play).replace(/^Playing /, '')} /> : null}
        {p.fitnessLevel ? <FactRow name="Fitness" value={fitnessLabel[p.fitnessLevel]} /> : null}
      </Part>
      <Part title="Tournaments">{upcoming(user).map((t) => <TournamentRow key={t.id} t={t} />)}</Part>
      <Part title="Goals">{goals.map((g) => <WordRow key={g.id} title={g.label} sub={goalSub(g)} quiet={g.done} />)}</Part>
      <Part title="Gear">{gearRows(gear)}</Part>
      <Part title="Achievements">{won.length ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.won}>{won.map((a) => a.achievement.name).join(' · ')}</Text> : null}</Part>
    </View>
  );
}

/** "By Jan 15 · 32 days left", "Done · By Oct 3", "Done". */
export function goalSub(g: User['profile']['goals'][number]): string | undefined {
  const by = g.targetDate ? `By ${shortDate(g.targetDate)}` : '';
  return g.done ? ['Done', by].filter(Boolean).join(' · ') : by ? `${by} · ${goalLeft(g.targetDate!)}` : undefined;
}

/** A tournament to come: its name, when and where, and whether you are in. */
export function TournamentRow({ t, onPress }: { t: TournamentEntry; onPress?: () => void }) {
  const place = t.location ? t.location.split(',')[0] : '';
  const status = t.registered ? 'Entered' : 'Watching';
  const far = inDays(t.startsAt);
  const sub = [far[0].toUpperCase() + far.slice(1), eventDate(t.startsAt), surfaceLabel[t.surface], place].filter(Boolean).join(' · ');
  return <WordRow title={tournamentName(t.name)} sub={sub} right={status} onPress={onPress} />;
}

function gearRows(g: NonNullable<User['profile']['gear']>) {
  const tension = g.tension ? (/^\d+(\.\d+)?$/.test(g.tension.trim()) ? `${g.tension.trim()} lbs` : g.tension.trim()) : '';
  return [
    g.racket ? <FactRow key="racket" name="Racket" value={g.racket} /> : null,
    g.strings || tension ? <FactRow key="strings" name="Strings" value={g.strings ? [g.strings, tension].filter(Boolean).join(', ') : `Strung at ${tension}`} /> : null,
    g.shoes ? <FactRow key="shoes" name="Shoes" value={g.shoes} /> : null,
  ];
}

const styleDefinitions = StyleSheet.create({
  // The names alone: what each was for is said to its owner ("Logged your first session").
  won: { ...typography.body, lineHeight: 23, color: colors.text, paddingVertical: 8 },
});
