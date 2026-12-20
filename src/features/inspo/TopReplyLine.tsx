import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import type { Answer, User } from '@/data/types';
import { colors, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * A question's most-voted reply, under its title in the Discussions list (round 2 #10, switch in ./topreply.ts): the
 * writer's small face and name, the green coach shield when a coach wrote it, then the reply's first two lines in grey.
 * Not a button of its own: a tap anywhere on it opens the thread, like the rest of the card; only the face opens who wrote
 * it (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"), as the card's own face does.
 */
export const TopReply = memo(function TopReply({ answer, writer }: { answer: Answer; writer: User | undefined }) {
  const styles = useThemedStyles(styleDefinitions);
  const name = writer?.name ?? 'Player';
  // One paragraph: the reply's line breaks would waste its two lines.
  const words = answer.body.replace(/\s+/g, ' ').trim();
  return (
    <View style={styles.wrap} accessible accessibilityLabel={`Top reply, ${name}${answer.fromCoach ? ', coach' : ''}: ${words}`}>
      <View style={styles.who}>
        <FaceLink userId={answer.authorId} name={name}><Avatar name={name} seed={writer?.avatarSeed ?? answer.authorId} uri={writer?.avatarUrl} size={20} /></FaceLink>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.name}>{name}</Text>
        {answer.fromCoach ? <Ionicons name="shield-checkmark" size={13} color={colors.brand} /> : null}
      </View>
      <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.words}>{words}</Text>
    </View>
  );
});

const styleDefinitions = StyleSheet.create({
  // Spaced as the designer's picture: a touch closer to the title, a touch more room before the vote row.
  wrap: { gap: 5, marginTop: -1, marginBottom: 2 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  name: { ...typography.smallStrong, color: colors.text, letterSpacing: -0.08, lineHeight: 18, flexShrink: 1 },
  words: { ...typography.body, color: colors.textMuted, lineHeight: 20, letterSpacing: -0.2 },
});
