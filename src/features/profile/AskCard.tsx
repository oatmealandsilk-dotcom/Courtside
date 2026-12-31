import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button } from '@/components/ui';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { corner } from '@/theme/look';

/**
 * The one thing Profile asks of you, under your name and buttons (Dec 31, owner, of the two green boxes over a new
 * player's own face: "This needs a rework too"). One at a time: what is asked, one line on why, the button that does it,
 * and, only where it is given, a quiet way to put it off (Dec 31, owner: not "so easiey"). No green box: the page's own surface and a hairline, green only on small things.
 *
 * `head` is a small line over it (the first week's steps), `side` what stands at its right (three seats, or an icon).
 * `id` names the ask: a new one fades in where the last one was.
 */
export function AskCard({ id, head, title, line, icon, side, button, onPress, skip = 'Skip', skipLabel, onSkip }: {
  id: string;
  head?: React.ReactNode;
  title: string;
  line: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  side?: React.ReactNode;
  button: string;
  onPress: () => void;
  skip?: string;
  /** What a screen reader hears for Skip. */
  skipLabel?: string;
  onSkip?: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  return (
    <View style={styles.card}>
      {head}
      <Animated.View key={id} entering={still ? undefined : FadeIn.duration(240)} style={styles.ask}>
        <View style={styles.top}>
          <View style={styles.words}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{title}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{line}</Text>
          </View>
          {side ?? (icon ? <View style={styles.disc}><Ionicons name={icon} size={20} color={colors.brand} /></View> : null)}
        </View>
        <View style={styles.actions}>
          <Button label={button} accessibilityLabel={`${title}. ${button}`} size="sm" onPress={onPress} />
          {onSkip ? <Button label={skip} accessibilityLabel={skipLabel ?? `${skip}: ${title}`} variant="ghost" size="sm" onPress={onSkip} /> : null}
        </View>
      </Animated.View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  card: { marginBottom: 20, padding: spacing.lg, gap: 12, borderRadius: corner(16), backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  ask: { gap: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1, minWidth: 0, gap: 3 },
  title: { ...typography.heading, ...font('600'), color: colors.text },
  line: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  disc: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandDim },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
