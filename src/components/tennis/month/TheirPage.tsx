import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { upcoming } from '@/components/tennis/PlayerCard';
import type { TournamentEntry, User } from '@/data/types';
import { goalLeft, inDays } from '@/features/players/month/words';
import { backhandWord, eventDate, fitnessWord, handWord, perWeekText, playingFor, shortDate, tournamentName, yearsWords } from '@/features/players/tennisProfile';
import { usePerWeek } from '@/features/players/usePerWeek';
import { evaluateAchievements, surfaceLabel } from '@/lib/badges';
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
  const tones = useMonthTones();
  const week = usePerWeek(user);
  const numbers = lineNumbers(user);
  return (
    <View>
      <MeRow user={user} mine={false} tones={tones} />
      {numbers.length ? <><Hairline style={{ marginTop: 15 }} /><NumbersLine numbers={numbers} /><Hairline /></> : <Hairline style={{ marginTop: 15 }} />}
      <TheirAbout lines={theirAbout(user, week)} />
      <TheirParts user={user} />
    </View>
  );
}

/** How they play, said in a few words rather than filled in like a form, only what they gave. Shared with their court (court/TheirCourt). */
export function theirAbout(user: User, week: ReturnType<typeof usePerWeek>): string[] {
  const p = user.profile;
  const play = playingFor(p);
  const logged = user.stats.sessionsLogged;
  // The hand and backhand only as they picked them ("Right-handed, two-handed backhand", one alone, or no line for
  // neither; Dec 15, owner).
  const hand = handWord(p);
  const backhand = backhandWord(p);
  // Their fitness only as they picked it: one never picked leaves the line as it was without it (Dec 15).
  const fitness = fitnessWord(p);
  return [
    hand && backhand ? `${hand}, ${backhand.toLowerCase()}` : hand || backhand,
    play ? yearsWords(play) : '',
    // How often, as they said; while they never did, how many sessions they have logged (as their card).
    [week && week.value > 0 ? `On court ${perWeekText(week.value)} ${perWeekText(week.value) === '1' ? 'time' : 'times'} a week` : logged ? `${logged} ${logged === 1 ? 'session' : 'sessions'}` : '', fitness ? `${fitness} fitness` : ''].filter(Boolean).join(' · '),
  ].filter(Boolean);
}

export function TheirAbout({ lines }: { lines: string[] }) {
  const styles = useThemedStyles(styleDefinitions);
  if (!lines.length) return null;
  return (
    <View accessible style={styles.about}>
      {lines.map((line) => <Text key={line} maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{line}</Text>)}
    </View>
  );
}

/** The tournaments, goals, gear and achievements they have; what there is none of is left out. */
export function TheirParts({ user }: { user: User }) {
  const p = user.profile;
  const goals = [...p.goals].sort((a, b) => Number(a.done) - Number(b.done));
  const won = evaluateAchievements(user).filter((a) => a.unlocked);
  return (
    <>
      <Part title="Tournaments">{upcoming(user).map((t) => <TournamentRow key={t.id} t={t} />)}</Part>
      <Part title="Goals">{goals.map((g) => <WordRow key={g.id} title={g.label} sub={goalSub(g)} quiet={g.done} />)}</Part>
      <Part title="Gear">{gearRows(p.gear ?? {})}</Part>
      {/* Each with what earned it. The words are written to their owner ("your first session"): here they are about someone else. */}
      <Part title="Achievements">{won.map(({ achievement: a }) => <WordRow key={a.id} title={a.name} sub={a.description.replace(/\byour\b/g, 'their').replace(/\.$/, '')} />)}</Part>
    </>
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
  const when = [far[0].toUpperCase() + far.slice(1), eventDate(t.startsAt)].filter(Boolean).join(' · ');
  const where = [t.surface ? surfaceLabel[t.surface] : '', place].filter(Boolean).join(' · ');
  // When, then where, each on its own line: as one line it broke in the middle and left a dot at the start of the next.
  return <WordRow title={tournamentName(t.name)} sub={[when, where].filter(Boolean).join('\n')} spoken={[tournamentName(t.name), when, where, status].filter(Boolean).join(', ')} right={status} onPress={onPress} />;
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
  about: { paddingVertical: 12, gap: 2 },
  line: { ...typography.body, lineHeight: 22, color: colors.text },
});
