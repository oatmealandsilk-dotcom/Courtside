import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Tappable } from '@/components/Tappable';
import { colors, font, spacing, typography, useLargeText } from '@/theme';
import { TextScale, oneLine } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * The two ways to reach a coach: the free public question, and a message. The line under them says the question is for
 * every coach (the app has no way to ask only one).
 */
export function Pair({ first, onAsk, onMessage }: { first: string; onAsk: () => void; onMessage: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const large = useLargeText();
  return (
    <>
      <View style={styles.pair}>
        <Tappable accessibilityLabel="Ask for free" onPress={onAsk} style={[styles.button, styles.go]}>
          <Text {...oneLine(TextScale.TITLE)} style={[styles.word, styles.goWord]}>Ask for free</Text>
        </Tappable>
        {/* A very long first name would not fit even a little smaller; the page's title has it. */}
        <Tappable accessibilityLabel={`Message ${first}`} onPress={onMessage} style={styles.button}>
          <Text {...oneLine(TextScale.TITLE)} style={styles.word}>{first.length > (large ? 8 : 12) ? 'Message' : `Message ${first}`}</Text>
        </Tappable>
      </View>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.fine}>Public questions are free. Any coach can answer.</Text>
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  pair: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.lg },
  button: { flex: 1, height: 44, borderRadius: 22, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  go: { backgroundColor: colors.brand },
  word: { ...font('600'), fontSize: 16, letterSpacing: -0.2, color: colors.text },
  goWord: { color: colors.brandInk },
  fine: { ...typography.small, lineHeight: 18, color: colors.textMuted, paddingTop: spacing.sm },
});
