import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Tappable } from '@/components/Tappable';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale, oneLine } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { even, evenWeb } from '../even';
import { useLine } from '../useCoaching';
import { widthOf } from '../words';

const SIZE = 16;
const SIDE = 8;

/**
 * The two ways to reach a coach: the free public question, and a message. The line under them says the question is for
 * every coach (the app has no way to ask only one).
 */
export function Pair({ first, onAsk, onMessage }: { first: string; onAsk: () => void; onMessage: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { width, scale } = useLine();
  // A long first name would not fit beside the word; the page's title has it.
  const named = `Message ${first}`;
  const fits = widthOf(named, SIZE * Math.min(scale, TextScale.TITLE), true) * 1.03 <= (width - spacing.sm) / 2 - SIDE * 2;
  return (
    <>
      <View style={styles.pair}>
        <View style={styles.half}>
          <Tappable accessibilityLabel="Ask for free" onPress={onAsk} style={[styles.button, styles.go]}>
            <Text {...oneLine(TextScale.TITLE)} style={[styles.word, styles.goWord]}>Ask for free</Text>
          </Tappable>
        </View>
        <View style={styles.half}>
          <Tappable accessibilityLabel={named} onPress={onMessage} style={styles.button}>
            <Text {...oneLine(TextScale.TITLE)} style={styles.word}>{fits ? named : 'Message'}</Text>
          </Tappable>
        </View>
      </View>
      <Text {...even} maxFontSizeMultiplier={TextScale.CARD} style={[styles.fine, evenWeb]}>Public questions are free. Any coach can answer.</Text>
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  pair: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.lg, maxWidth: 440 },
  half: { flex: 1 },
  button: { height: 44, borderRadius: 22, paddingHorizontal: SIDE, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  go: { backgroundColor: colors.brand },
  word: { ...font('600'), fontSize: SIZE, letterSpacing: -0.2, color: colors.text },
  goWord: { color: colors.brandInk },
  fine: { ...typography.small, lineHeight: 18, color: colors.textMuted, paddingTop: spacing.sm },
});
