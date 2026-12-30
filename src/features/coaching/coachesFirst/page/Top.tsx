import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { HoldFace } from '@/components/HoldFace';
import { Tappable } from '@/components/Tappable';
import { Avatar } from '@/components/ui';
import type { Coach, User } from '@/data/types';
import { openPlayer } from '@/features/navigation/openPlayer';
import { useMyId } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { even, evenWeb } from '../even';
import { coachFacts, ownWords } from '../model';
import { useLine } from '../useCoaching';
import { teachesLine } from '../words';

/** Who the coach is: their face (it opens their player profile), their three numbers, what they teach, their own words. */
export function Top({ coach, user }: { coach: Coach; user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const { scale } = useLine();
  const me = useMyId();
  const teaches = teachesLine(coach.specialties);
  const words = ownWords(coach, user);
  const town = user.location?.trim();
  const seal = [coach.verified ? 'Verified coach' : '', town].filter(Boolean).join(' · ');
  return (
    <>
      <View style={styles.top}>
        <HoldFace accessibilityRole="link" accessibilityLabel={`${user.name}’s profile`} onPress={() => openPlayer(user.id, me)}>
          <View aria-hidden><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={88} /></View>
        </HoldFace>
        {/* Beside the face while there is room for the widest of the three; at a very large text size (a browser at 200%)
            they go under it as one block, rather than "Replies in about" running off the screen (Dec 15 sweep). */}
        <View style={[styles.facts, { flexBasis: FACTS_MIN * scale }]}>
          {coachFacts(coach).map((f) => (
            // Two narrow columns and one as wide as its words; on a narrow phone or at large text the last goes under them.
            <View key={f.label} accessible accessibilityLabel={`${f.label} ${f.figure}${f.unit ? ` ${f.unit}` : ''}`} style={f.unit ? styles.factOwn : [styles.fact, { flexBasis: 50 * scale }]}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label} numberOfLines={1}>{f.label}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.figure} numberOfLines={1}>{f.figure}{f.unit ? <Text style={styles.unit}> {f.unit}</Text> : null}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={styles.about}>
        {teaches ? <Text {...even} maxFontSizeMultiplier={TextScale.CARD} style={[styles.teaches, evenWeb]}>{teaches}</Text> : null}
        {words ? <Text {...even} maxFontSizeMultiplier={TextScale.BODY} style={[styles.body, evenWeb]}>{words}</Text> : null}
        {seal ? (
          <View style={styles.seal}>
            {coach.verified ? <Ionicons name="shield-checkmark" size={14} color={colors.brand} style={styles.shield} /> : null}
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{seal}</Text>
          </View>
        ) : null}
      </View>
    </>
  );
}

/** The room the widest of the three facts takes at the usual text size ("Replies in about"). */
const FACTS_MIN = 100;

const styleDefinitions = StyleSheet.create({
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 20, paddingTop: 6 },
  facts: { flexGrow: 1, flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm, minWidth: 0, maxWidth: 320 },
  fact: { flexGrow: 1, flexShrink: 1, paddingRight: spacing.xs },
  // Never wider than the row: past that its line ends in "…" rather than off the screen.
  factOwn: { maxWidth: '100%' },
  label: { ...font('400'), fontSize: 12, lineHeight: 16, color: colors.textMuted },
  figure: { ...typography.title, lineHeight: 26, color: colors.text, fontVariant: ['tabular-nums'] },
  unit: { ...font('400'), fontSize: 13, letterSpacing: 0, color: colors.textMuted },
  about: { paddingTop: 14, gap: 2 },
  teaches: { ...typography.bodyStrong, lineHeight: 20, color: colors.text },
  body: { ...typography.body, lineHeight: 21, color: colors.text, paddingRight: 40 },
  seal: { flexDirection: 'row', alignItems: 'flex-start', gap: 5, paddingTop: 2 },
  shield: { marginTop: 2 },
  small: { ...typography.small, lineHeight: 18, color: colors.textMuted, flexShrink: 1 },
});
