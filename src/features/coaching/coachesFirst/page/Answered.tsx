import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { SwipePressable } from '@/components/SwipePressable';
import { relativeTime } from '@/lib/format';
import { colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { ClipStill, useStill } from '../ClipStill';
import { even, evenWeb } from '../even';
import type { AnsweredYou } from '../model';
import { useLine } from '../useCoaching';
import { cutToLines } from '../words';

const SIZE = 15;

/** What this coach answered you last on a public question of yours: three lines of it, the whole on the question's page. */
export function Answered({ first, answer }: { first: string; answer: AnsweredYou }) {
  const styles = useThemedStyles(styleDefinitions);
  const { width, scale } = useLine();
  const clip = useStill(answer.clip);
  const said = useMemo(() => cutToLines(answer.words, { width, size: SIZE * scale, lines: 3 }), [answer.words, width, scale]);
  const ago = relativeTime(answer.at);
  return (
    <SwipePressable
      accessibilityRole="link"
      accessibilityLabel={`${first} answered you, ${ago}. ${answer.question.title}. ${answer.words}`}
      onPress={() => router.push(`/coach-question/${answer.question.id}`)}
      style={({ pressed }) => [styles.block, pressed && styles.pressed]}
    >
      <View style={styles.with}>
        <View style={styles.words}>
          <View style={styles.who}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{first} answered you</Text>
            <View style={styles.new}>
              {answer.fresh ? <View style={styles.dot} /> : null}
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{ago}</Text>
            </View>
          </View>
          <Text {...even} maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.question, evenWeb]} numberOfLines={3}>{answer.question.title}</Text>
        </View>
        {clip ? <ClipStill clip={clip} /> : null}
      </View>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.said} numberOfLines={3}>{said.text}{said.cut ? <>… <Text style={styles.more}>more</Text></> : null}</Text>
    </SwipePressable>
  );
}

const styleDefinitions = StyleSheet.create({
  block: { paddingTop: 24, gap: spacing.xs },
  pressed: { opacity: PRESS_DIM },
  with: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
  words: { flex: 1, minWidth: 0 },
  who: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 9, minHeight: 22 },
  title: { ...typography.heading, lineHeight: 20, color: colors.text },
  new: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand },
  small: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  question: { marginTop: 1 },
  said: { ...font('400'), fontSize: SIZE, lineHeight: 22, color: colors.text, marginTop: 2 },
  more: { color: colors.textMuted },
});
