import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useContext, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { Easing, FadeIn } from 'react-native-reanimated';

import { MarkDraw } from '@/components/MarkDraw';
import { Button } from './Button';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { InkButton, PLAIN_CENTER_MEASURE, PLAIN_MEASURE, plainText } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { LandingPane } from './landingPane';

interface Props {
  /** An icon for this particular emptiness; without one, the mark. */
  icon?: keyof typeof Ionicons.glyphMap;
  /** One of the app's own drawn glyphs (a court, a hit), in place of the icon. */
  glyph?: React.ReactNode;
  title: string;
  body?: string;
  /** Where to go from here: an empty screen should never be a dead end. */
  action?: { label: string; onPress: () => void };
  /** No boxes: a page with no side margin of its own (a full-screen feed, a map): the note keeps the usual one. */
  inset?: boolean;
  /**
   * No boxes: the note is the whole page and a PlainPage around it places it, so it brings no air of
   * its own, and its headline is a page's (as its sibling pages': the done page, the locked page).
   */
  page?: boolean;
  /** No boxes: placed by a PlainPage around it (a part of a page that is otherwise empty), so no air of its own. */
  flush?: boolean;
  /**
   * The board spot whose look this note follows (features/noBoxes): empty pages are #3; a page that places its note
   * itself passes its own number, so it keeps or drops the new look as one.
   */
  spot?: number;
}

/** One soft arrival for every empty card, instead of popping in from a spinner or a list. */
const ARRIVE = FadeIn.duration(240).easing(Easing.bezier(0.33, 1, 0.68, 1));

/** Nothing here yet: a quiet mark, a line on why, and air around it. */
export function EmptyState({ icon, glyph, title, body, action, inset, page, flush, spot = 3 }: Props) {
  const styles = useThemedStyles(styleDefinitions);
  // Not again where it has just faded in (website): a section landing from a swipe whose preview showed it (LandingPane).
  const landing = useContext(LandingPane);
  const [arrive] = useState(() => !landing?.current);
  // No boxes: today's centred arrangement, kept (owner, Nov 28: "keep 3 but optimize more ui"), finished
  // in the plain look: the same quiet mark, a regular-weight headline, the line under it, and the way out as the
  // ink button instead of the outlined box. One group, tight inside (mark 12, headline 4, line), the button a
  // generous step under it.
  if (noBoxes(spot)) {
    return (
      <Reanimated.View entering={arrive ? ARRIVE : undefined} style={[styles.wrap, styles.plainWrap, inset && styles.plainInset, (page || flush) && styles.plainPage]}>
        {glyph ?? (icon ? <Ionicons name={icon} size={page ? 32 : 28} color={colors.textFaint} /> : <MarkDraw size={30} color={colors.borderStrong} play={false} />)}
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={[styles.plainTitle, page && styles.plainPageTitle]}>{title}</Text>
        {body ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.plainBody, page && styles.plainPageBody]}>{body}</Text> : null}
        {action ? <InkButton label={action.label} onPress={action.onPress} style={styles.plainAction} /> : null}
      </Reanimated.View>
    );
  }
  return (
    <Reanimated.View entering={arrive ? ARRIVE : undefined} style={styles.wrap}>
      {glyph ?? (icon ? <Ionicons name={icon} size={26} color={colors.textFaint} /> : <MarkDraw size={30} color={colors.borderStrong} play={false} />)}
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{title}</Text>
      {body ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.body}>{body}</Text> : null}
      {action ? <View style={styles.action}><Button label={action.label} variant="secondary" onPress={action.onPress} /></View> : null}
    </Reanimated.View>
  );
}

const styleDefinitions = StyleSheet.create({
  plainWrap: { gap: 0, alignSelf: 'center', width: '100%', maxWidth: PLAIN_MEASURE },
  plainInset: { paddingHorizontal: spacing.xl },
  plainTitle: { ...plainText.titleMd, textAlign: 'center', marginTop: spacing.md },
  plainBody: { ...plainText.bodyMd, textAlign: 'center', maxWidth: PLAIN_CENTER_MEASURE },
  plainAction: { marginTop: spacing.xl },
  plainPage: { paddingVertical: 0 },
  plainPageTitle: { ...plainText.titleXl, textAlign: 'center', marginTop: spacing.lg },
  plainPageBody: { ...plainText.bodyLg, textAlign: 'center', maxWidth: PLAIN_CENTER_MEASURE },
  wrap: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxxl, paddingHorizontal: spacing.lg },
  title: { ...typography.heading, color: colors.text, textAlign: 'center', marginTop: spacing.xs },
  body: { ...typography.small, color: colors.textMuted, textAlign: 'center', maxWidth: 300, lineHeight: 19 },
  action: { marginTop: spacing.md },
});
