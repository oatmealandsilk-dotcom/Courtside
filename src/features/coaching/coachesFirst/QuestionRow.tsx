import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SwipePressable } from '@/components/SwipePressable';
import { Avatar } from '@/components/ui';
import { colors, font, spacing } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { ClipStill, useStill } from './ClipStill';
import { even, evenWeb } from './even';
import type { QuestionItem } from './model';
import { useLine } from './useCoaching';
import { cutToLines, MORE, widthOf } from './words';

const FACE = 20;
const STILL = 76;
const SIZE = 14;
/** Two spaces between the name and what they said. */
const GAP = '  ';

/**
 * One question, on the Coaching tab and in See all: what was asked, then the coach's face, first name and first words,
 * ending in "more"; or "You", waiting for a coach. A coach's answer you have not opened says so, with the green dot.
 * The whole row opens the question.
 */
export const QuestionRow = React.memo(function QuestionRow({ item, first }: { item: QuestionItem; first: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { width, scale } = useLine();
  const clip = useStill(item.clip);
  const fresh = item.state === 'new';
  // The lock sits a row's gap (spacing.lg) after the words, as the still does: with less taken off here, a private row's
  // words were cut a little too long and could end in the phone's own "…" in place of "more" (sweep Dec 22).
  const room = width - (FACE + spacing.sm) - (clip ? STILL + spacing.lg : 0) - (item.state === 'private' ? LOCK + spacing.lg : 0);
  // Cut here, not by measuring on screen: the row is drawn right the first time, at its full height.
  const said = useMemo(() => {
    if (!item.quote) return { text: item.words, cut: false };
    const size = SIZE * scale;
    return cutToLines(item.words, { width: room, size, lines: 2, lead: fresh ? 0 : widthOf(item.lead, size, true) + widthOf(GAP, size) });
  }, [item.quote, item.words, item.lead, fresh, room, scale]);
  const words = <>{said.text}{said.cut ? MORE : null}</>;
  return (
    <SwipePressable
      accessibilityRole="link"
      accessibilityLabel={[item.title, [item.lead, item.ago ? `${item.ago}.` : null, item.words].filter(Boolean).join(' ')].join('. ')}
      onPress={() => router.push(item.href as never)}
      style={({ pressed }) => [styles.row, !first && styles.line, pressed && styles.pressed]}
    >
      <View style={styles.words}>
        <Text {...even} maxFontSizeMultiplier={TextScale.CARD} style={[styles.title, evenWeb]} numberOfLines={3}>{item.title}</Text>
        <View style={styles.answer}>
          <View aria-hidden style={styles.face}><Avatar name={item.face.name} seed={item.face.seed} uri={item.face.uri} size={FACE} /></View>
          <View style={styles.said}>
            {fresh ? (
              <>
                <View style={styles.fresh}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.text, styles.lead]}>{item.lead}</Text>
                  <View style={styles.new}>
                    <View style={styles.dot} />
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.text}>{item.ago}</Text>
                  </View>
                </View>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.text} numberOfLines={2}>{words}</Text>
              </>
            ) : (
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.text} numberOfLines={2}><Text style={styles.lead}>{item.lead}</Text>{item.words ? GAP : null}{words}</Text>
            )}
          </View>
        </View>
      </View>
      {clip ? <View style={styles.still}><ClipStill clip={clip} /></View> : null}
      {item.state === 'private' ? <Ionicons name="lock-closed-outline" size={LOCK} color={colors.textFaint} style={styles.lock} /> : null}
    </SwipePressable>
  );
});

const LOCK = 14;
const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg, paddingVertical: spacing.lg },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { opacity: PRESS_DIM },
  words: { flex: 1, gap: 6, minWidth: 0 },
  title: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text },
  answer: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  face: { width: FACE, height: FACE },
  said: { flex: 1, minWidth: 0 },
  text: { ...font('400'), fontSize: SIZE, lineHeight: 20, color: colors.textMuted },
  lead: { ...font('500'), color: colors.text },
  fresh: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm },
  new: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand },
  still: { marginTop: spacing.xs },
  lock: { alignSelf: 'center' },
});
