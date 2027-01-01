import React from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OfficialCheck } from '@/components/OfficialCheck';
import { upcoming } from '@/components/tennis/PlayerCard';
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
import { evaluateAchievements } from '@/lib/badges';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { CourtPicture } from './CourtPicture';
import { CourtScreen } from './CourtScreen';
import { LevelLine } from './LevelLine';

/** A browser never shrinks a long name to fit, so there it takes a second line. */
const WEB = Platform.OS === 'web';
/** How much of their court shows, under the clock. */
const TALL = 308;
const FACE = 84;
/** For a player with little to show, more of the court and a larger face, so the page fills the screen: up to this tall, leaving this much for what is under it and the tab bar. */
const TALLEST = 460;
const UNDER = 384;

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
  const bare = !!joined && !upcoming(user).length && !p.goals.length && !Object.values(p.gear ?? {}).some(Boolean) && !evaluateAchievements(user).some((a) => a.unlocked);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tall = bare ? Math.max(TALL, Math.min(TALLEST, height - insets.top - UNDER)) : TALL;
  const face = tall > TALL + 60 ? FACE + 24 : FACE;
  // Far enough down that the service line runs under their name, never through it.
  const lead = face > FACE ? 116 : 84;
  const plays = level || game || about.length || joined;
  return (
    <CourtScreen
      name={`${first}’s court`}
      courtHeight={tall}
      top={({ width, inset }) => (
        <View style={{ height: inset + tall }}>
          <CourtPicture photo={photo} at={layCourt(photo, width, inset + lead).photo} height={inset + tall} />
          <View accessible accessibilityRole="header" accessibilityLabel={[user.name, from].join(', ')} style={[styles.who, { top: inset + 72 }]}>
            <View style={styles.face}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={face} /></View>
            <View style={styles.nameLine}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={WEB ? 2 : 1} adjustsFontSizeToFit={!WEB} style={styles.name}>{user.name}</Text>
              <OfficialCheck userId={user.id} size={17} onMedia />
            </View>
            <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={2} style={styles.from}>{from}</Text>
          </View>
        </View>
      )}
    >
      {mayAsk ? <View style={styles.button}><Button label={`Ask ${first} to hit`} onPress={() => askToHit([user.id])} full style={{ backgroundColor: colors.brand }} /></View> : null}
      {plays || numbers.length ? (
        <View style={styles.how}>
          {plays ? (
            <Section title={`How ${first} plays`} first>
              {level ? <LevelLine profile={p} level={level} beside={currentUser?.profile} /> : null}
              {game ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.game}>{game}</Text> : null}
              <TheirAbout lines={about} />
              {joined ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.game}>{[plainLine(user), joined.spoken].filter(Boolean).join(' · ')}</Text> : null}
            </Section>
          ) : null}
          {numbers.length ? <View style={styles.numbers}><NumbersLine numbers={numbers} large /></View> : null}
        </View>
      ) : null}
      <TheirParts user={user} />
    </CourtScreen>
  );
}

const SHADE = { textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 };
const styleDefinitions = StyleSheet.create({
  who: { position: 'absolute', left: spacing.lg, right: spacing.lg, alignItems: 'center' },
  // A white edge, as on a photo anywhere: it parts the face from the court in every theme.
  face: { padding: 3, borderRadius: 99, backgroundColor: '#FFFFFF' },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, maxWidth: '100%' },
  name: { ...font('600'), fontSize: 26, lineHeight: 32, letterSpacing: -0.6, textAlign: 'center', color: '#FFFFFF', flexShrink: 1, ...SHADE },
  from: { fontSize: 14, lineHeight: 19, textAlign: 'center', color: '#FFFFFF', ...SHADE },
  button: { marginTop: spacing.sm, marginBottom: spacing.sm },
  numbers: { marginTop: spacing.sm },
  how: { marginTop: spacing.lg, paddingBottom: spacing.sm },
  game: { ...typography.body, lineHeight: 22, color: colors.textMuted, marginTop: 2 },
});
