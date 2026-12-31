import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { OfficialCheck } from '@/components/OfficialCheck';
import { Section } from '@/components/tennis/makeover/Parts';
import { NumbersLine, lineNumbers } from '@/components/tennis/month/NumbersLine';
import { TheirAbout, TheirParts, theirAbout } from '@/components/tennis/month/TheirPage';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import type { User } from '@/data/types';
import { firstName } from '@/features/activity/sessionTags';
import { COURT_DAYS, courtOf, layCourt } from '@/features/players/court/courtLook';
import { askToHit } from '@/features/players/courtLink';
import { levelWords } from '@/features/players/makeover/facts';
import { isOfficial } from '@/features/players/official';
import { cityOf, joinedItem, plainLine, styleWord, surfaceOf, surfaceWord } from '@/features/players/tennisProfile';
import { useMayAsk } from '@/features/players/useMayAsk';
import { usePerWeek } from '@/features/players/usePerWeek';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { CourtPicture } from './CourtPicture';
import { CourtScreen } from './CourtScreen';
import { LevelLine } from './LevelLine';

/** How much of their court shows, under the clock. */
const TALL = 296;
const FACE = 84;

/**
 * Someone else's Tennis profile: who they are, standing on their court (no days on it: those are theirs), the one thing
 * to do about them, then how they play. Made to look whole for a player who has given a level and nothing else (owner,
 * Dec 31): the level lies on its scale beside your own, and what there is none of is left out.
 */
export function TheirCourt({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  const mayAsk = useMayAsk(user.id);
  const week = usePerWeek(user);
  const photo = COURT_DAYS[courtOf(user)];
  const first = firstName(user.name);
  const p = user.profile;
  const official = isOfficial(user.id);
  const level = official ? null : levelWords(p);
  const from = [`@${user.handle}`, user.location ? cityOf(user.location) : '', user.isCoach ? 'Coach' : ''].filter(Boolean).join(' · ');
  const surface = surfaceOf(p);
  const game = [styleWord(p), surface ? surfaceWord[surface] : ''].filter(Boolean).join(' · ');
  const about = theirAbout(user, week);
  const numbers = lineNumbers(user);
  // Nothing about their game but a level, or not even that: since when they are here, so the page still says something true.
  const joined = !official && !game && !about.length && !numbers.length ? joinedItem(user.joinedAt) : null;
  const plays = level || game || about.length || joined;
  return (
    <CourtScreen
      name={`${first}’s court`}
      courtHeight={TALL}
      top={({ width, inset }) => (
        <View style={{ height: inset + TALL }}>
          <CourtPicture photo={photo} at={layCourt(photo, width, inset + 84).photo} height={inset + TALL} />
          <View accessible accessibilityRole="header" accessibilityLabel={[user.name, from].join(', ')} style={[styles.who, { top: inset + 70 }]}>
            <View style={styles.face}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={FACE} /></View>
            <View style={styles.nameLine}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} adjustsFontSizeToFit style={styles.name}>{user.name}</Text>
              <OfficialCheck userId={user.id} size={17} />
            </View>
            <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={styles.from}>{from}</Text>
          </View>
        </View>
      )}
    >
      {mayAsk ? <View style={styles.button}><Button label={`Ask ${first} to hit`} onPress={() => askToHit([user.id])} full style={{ backgroundColor: colors.brand }} /></View> : null}
      {numbers.length ? <NumbersLine numbers={numbers} large /> : null}
      {plays ? (
        <Section title={`How ${first} plays`} first>
          {level ? <LevelLine profile={p} level={level} beside={currentUser?.profile} /> : null}
          {game ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.game}>{game}</Text> : null}
          <TheirAbout lines={about} />
          {joined ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.game}>{[plainLine(user), joined.spoken].filter(Boolean).join(' · ')}</Text> : null}
        </Section>
      ) : null}
      <TheirParts user={user} />
    </CourtScreen>
  );
}

const SHADE = { textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 };
const styleDefinitions = StyleSheet.create({
  who: { position: 'absolute', left: spacing.lg, right: spacing.lg, alignItems: 'center' },
  // A white edge, as on a photo anywhere: it parts the face from the court in every theme.
  face: { padding: 3, borderRadius: FACE, backgroundColor: '#FFFFFF' },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, maxWidth: '100%' },
  name: { ...font('600'), fontSize: 26, lineHeight: 32, letterSpacing: -0.6, color: '#FFFFFF', flexShrink: 1, ...SHADE },
  from: { fontSize: 14, lineHeight: 19, color: '#FFFFFF', ...SHADE },
  button: { marginTop: spacing.sm, marginBottom: spacing.sm },
  game: { ...typography.body, lineHeight: 22, color: colors.textMuted, marginTop: 2 },
});
