import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { OfficialCheck } from '@/components/OfficialCheck';
import { Avatar } from '@/components/ui/Avatar';
import type { User } from '@/data/types';
import { isOfficial } from '@/features/players/official';
import { markSaid, ratingHidden, verifyWord } from '@/features/players/ratingProof';
import { markWords } from '@/components/RatingMarkWords';
import { cityOf, ratingText, styleWord, surfaceOf, surfaceWord } from '@/features/players/tennisProfile';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import type { MonthTones } from './tones';

/**
 * Who this is: the photo, the name, how they play, and at the right the level. Your own level, while there is none,
 * is asked for in its place. Someone else's says their username, town and Coach too, as their card did. An official
 * CourtSide account keeps its check and shows no level.
 */
export function MeRow({ user, mine, tones, ready = true }: { user: User; mine: boolean; tones: MonthTones; /** Your account has come down: until then nothing is asked for. */ ready?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const p = user.profile;
  // A rating waiting for its check (migration 241) has no number to show anyone else.
  const rated = !isOfficial(user.id) && p.rating > 0 && !ratingHidden(p);
  // A high UTR's mark (migration 250), small under the number: "Not verified" until an admin approves it, then "✓ Verified".
  const mark = rated ? verifyWord(p) : '';
  const ask = mine && ready && !rated && !isOfficial(user.id);
  // How they play, only as they picked it: one alone, or no line at all for a player who picked neither (Dec 15, owner).
  const court = surfaceOf(p);
  const game = [styleWord(p), court ? surfaceWord[court] : ''].filter(Boolean).join(' · ');
  const from = mine ? '' : [`@${user.handle}`, user.location ? cityOf(user.location) : '', user.isCoach ? 'Coach' : ''].filter(Boolean).join(' · ');
  const said = [user.name, from, game, rated ? `${ratingText(p)} ${p.skillSystem}${mark ? `, ${markSaid(mark)}` : ''}` : ''].filter(Boolean).join(', ');
  return (
    // Read as one line, except while it holds something to press.
    <View accessible={!ask} accessibilityRole={ask ? undefined : 'summary'} accessibilityLabel={ask ? undefined : said} style={styles.me}>
      <Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={44} ring={user.isCoach} />
      {rated && mark ? (
        // Dec 22 polish: a rating with its mark under it ("Not verified") is a column of its own at the right, so its two
        // lines no longer make the name's line two tall: the name, the username line and how they play sit evenly.
        <View style={styles.split}>
          <View style={styles.words}>
            <View style={styles.nameLine}>
              <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.name}>{user.name}</Text>
              <OfficialCheck userId={user.id} size={14} />
            </View>
            {from ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{from}</Text> : null}
            {game ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{game}</Text> : null}
          </View>
          <View style={styles.levelMarked}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.level}><Text style={styles.figure}>{ratingText(p)}</Text> {p.skillSystem}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.mark}>{markWords(mark, 12, colors.textMuted)}</Text>
          </View>
        </View>
      ) : (
      <View style={styles.words}>
        <View style={styles.top}>
          <View style={styles.nameLine}>
            <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.name}>{user.name}</Text>
            <OfficialCheck userId={user.id} size={14} />
          </View>
          {rated ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.level}><Text style={styles.figure}>{ratingText(p)}</Text> {p.skillSystem}</Text> : null}
          {ask ? (
            <Pressable accessibilityRole="link" accessibilityLabel="Add your level" hitSlop={12} onPress={() => router.push({ pathname: '/onboarding', params: { from: 'edit', only: 'rating' } })} style={({ pressed }) => pressed && styles.pressed}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.askText, { color: tones.link }]}>Add your level</Text>
            </Pressable>
          ) : null}
        </View>
        {from ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{from}</Text> : null}
        {game ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{game}</Text> : null}
      </View>
      )}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  pressed: { opacity: PRESS_DIM },
  me: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 12 },
  words: { flex: 1, minWidth: 0 },
  split: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  name: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text, flexShrink: 1 },
  small: { ...typography.small, lineHeight: 18, color: colors.textMuted, marginTop: 1 },
  level: { flexShrink: 0, fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.textMuted },
  figure: { ...font('600'), color: colors.text },
  levelMarked: { flexShrink: 0, alignItems: 'flex-end' },
  mark: { ...typography.small, fontSize: 12, lineHeight: 16, color: colors.textMuted },
  askText: { ...font('600'), fontSize: 15, lineHeight: 21, letterSpacing: -0.1 },
});
