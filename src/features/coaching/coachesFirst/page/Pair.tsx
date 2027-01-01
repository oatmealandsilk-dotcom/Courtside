import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Tappable } from '@/components/Tappable';
import { buttonShape, colors, font, spacing, typography } from '@/theme';
import { TextScale, oneLine } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { even, evenWeb } from '../even';
import { useLine } from '../useCoaching';
import { widthOf } from '../words';

const SIZE = 16;
const SIDE = 8;

/**
 * The two ways to reach a coach: the free public question, and a message. The line under them says the question is for
 * every coach (the app has no way to ask only one). `messaging`: Message is checking with the server, as a player's
 * page's Message shows it (its spinner, in the word's colour), and a tap meanwhile does nothing.
 */
export function Pair({ first, onAsk, onMessage, messaging = false, quiet = false }: { first: string; onAsk: () => void; onMessage: () => void; messaging?: boolean; /** The page's one green button is another (Book a lesson), so Ask stands beside Message in grey. */ quiet?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { width, scale } = useLine();
  // A long first name would not fit beside the word; the page's title has it.
  const named = `Message ${first}`;
  const fits = widthOf(named, SIZE * Math.min(scale, TextScale.TITLE), true) * 1.03 <= (width - spacing.sm) / 2 - SIDE * 2;
  return (
    <>
      <View style={styles.pair}>
        <View style={styles.half}>
          <Tappable accessibilityLabel="Ask for free" onPress={onAsk} style={[styles.button, !quiet && styles.go]}>
            <Text {...oneLine(TextScale.TITLE)} style={[styles.word, !quiet && styles.goWord]}>Ask for free</Text>
          </Tappable>
        </View>
        <View style={styles.half}>
          <Tappable accessibilityLabel={named} onPress={onMessage} disabled={messaging} style={styles.button}>
            <View style={styles.inner}>
              {messaging ? <CourtSpinner size={15} ink={colors.text} /> : null}
              <Text {...oneLine(TextScale.TITLE)} {...(messaging ? { numberOfLines: 1 } : null)} style={[styles.word, styles.shrink]}>{fits ? named : 'Message'}</Text>
            </View>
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
  button: { height: buttonShape.height, borderRadius: buttonShape.radius, ...buttonShape.curve, paddingHorizontal: SIDE, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  go: { backgroundColor: colors.brand },
  inner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, maxWidth: '100%' },
  shrink: { flexShrink: 1 },
  word: { ...font('600'), fontSize: SIZE, letterSpacing: -0.2, color: colors.text },
  goWord: { color: colors.brandInk },
  fine: { ...typography.small, lineHeight: 18, color: colors.textMuted, paddingTop: spacing.sm },
});
