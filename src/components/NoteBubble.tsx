import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';

import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale } from '@/theme/textScale';
import { colors, font, lift, typography } from '@/theme';
import { Press } from '@/components/Press';

const FONT = 10;
const LINE = 12;
const PAD_V = 4;
const PAD_H = 6;
/** The most lines a note takes in the row. The whole of it is a tap away. */
const MOST_LINES = 3;
/** How far the bubble lies over the top of the face. */
const OVER = 11;
/**
 * How far every bubble sits right of its slot, so it is on the face's top right corner (Dec 27, owner: "a bit more to the
 * right"). All move by the same, so they never meet; the next face's ring starts further in than this.
 */
export const NOTE_SHIFT = 10;
const DOT = 8;
/** What your own says while it is empty. */
export const EMPTY_NOTE = '+ Note';

/** About how wide these words are at this size, a little over rather than under. */
function widthOf(words: string): number {
  let w = 0;
  for (const c of words) w += /[\sil.,'’!:;|()]/.test(c) ? 3 : /[jtfr\-]/.test(c) ? 4 : /[mwMW@]/.test(c) ? 9 : /[A-Z0-9?+]/.test(c) ? 6.6 : c.length > 1 ? 13 : 5.7;
  // A little over: a line guessed to fit that didn't broke again on its own, leaving one word alone in the middle.
  return w * 1.06;
}
/**
 * The note broken into the lines it takes inside a face's own slot (`item`), so the bubble hugs its words (left to
 * itself, wrapped text takes all the width it may) and the room over the row is known.
 */
function linesOf(words: string, item: number): string[] {
  const most = item - 2 * PAD_H - 2;
  const lines: string[] = [];
  for (const word of words.split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && widthOf(`${last} ${word}`) <= most) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** The room kept over the faces for the part of the tallest of these notes that stands above them. */
export const noteRoom = (notes: string[], item: number) => {
  const lines = Math.max(1, ...notes.map((n) => Math.min(MOST_LINES, linesOf(n, item).length)));
  return lines * LINE + 2 * PAD_V - OVER + 4;
};

/**
 * The short note on the top corner of a face in the Up to hit row, as Instagram's notes sit (Dec 27, owner: "like
 * instagrams more in corner and maybe smaller"): a small raised bubble lying a little over the face, a dot trailing to
 * it. It is never wider than the face's own slot, so the faces stay evenly spaced with or without notes (same day: "orient it
 * so it does not have to be more spread out"): a short one on the right corner, a longer one reaching back over the
 * top. A tap opens the whole of it. With no `note`, your own empty one: "+ Note".
 */
export function NoteBubble({ note, item, room, label, onPress }: { note?: string; /** The face's own slot, the face in its middle. */ item: number; /** noteRoom, the same for the whole row. */ room: number; /** What a screen reader says. */ label: string; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const words = note ?? EMPTY_NOTE;
  return (
    // Its foot OVER below the faces' top (the ring's own box starts 2 under the room).
    <Animated.View key={words} entering={FadeInDown.duration(200)} exiting={FadeOut.duration(120)} pointerEvents="box-none" style={[styles.place, { width: item, height: room + 2 + OVER }]}>
      <Press accessibilityRole="button" accessibilityLabel={label} hitSlop={{ top: 10 }} onPress={onPress} style={[{ maxWidth: item, minWidth: item / 2 + 4 }]}>
        <View style={[styles.dot, { right: item / 2 - 6 }]} />
        <View style={styles.bubble}>
          <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={MOST_LINES} style={[styles.text, !note && styles.add]}>{linesOf(words, item).join('\n')}</Text>
        </View>
      </Press>
    </Animated.View>
  );
}

const styleDefinitions = StyleSheet.create({
  place: { position: 'absolute', top: 0, left: NOTE_SHIFT, zIndex: 1, justifyContent: 'flex-end', alignItems: 'flex-end' },
  bubble: { paddingHorizontal: PAD_H, paddingVertical: PAD_V, borderRadius: 11, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, ...lift },
  text: { ...typography.caption, ...font('500'), fontSize: FONT, letterSpacing: 0, lineHeight: LINE, color: colors.text, textAlign: 'center' },
  add: { color: colors.textMuted },
  // Under the bubble, over the face.
  dot: { position: 'absolute', bottom: -3, width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
});
