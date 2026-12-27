import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';

import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale } from '@/theme/textScale';
import { colors, font, lift, typography } from '@/theme';

const LINE = 13;
const PAD_V = 4;
const PAD_H = 8;
/** The widest a bubble gets, two lines. The whole note is a tap away. */
const WIDEST = 120;
/** Up to this many letters stay on one line. */
const ONE_LINE = 12;
/** A letter's width at this size, and a little over, so the slot is never too narrow for the bubble. */
const LETTER = 5.8;
/** How far the bubble lies over the top of the face. */
const OVER = 11;
/** Between one bubble and the next face's slot. */
const GAP = 4;
/** What your own says while it is empty. */
export const EMPTY_NOTE = '+ Note';

/** The room kept over the faces for the part of a two-line note that stands above them. */
export const NOTE_ROOM = 2 * LINE + 2 * PAD_V - OVER + 4;
/** A longer note in two lines as even as its words allow, so the bubble is no wider than it needs (left to itself, wrapped text takes all the width it may). */
function inLines(words: string): string {
  if (words.length <= ONE_LINE) return words;
  let best = -1;
  for (let i = words.indexOf(' '); i > 0; i = words.indexOf(' ', i + 1)) {
    if (best < 0 || Math.max(i, words.length - i - 1) < Math.max(best, words.length - best - 1)) best = i;
  }
  return best < 0 ? words : `${words.slice(0, best)}\n${words.slice(best + 1)}`;
}
const widthOf = (words: string) => Math.min(WIDEST, Math.ceil(Math.max(...inLines(words).split('\n').map((l) => l.length)) * LETTER) + 2 * PAD_H);
/** Where the bubble starts: the middle of the face, so it covers only its top right corner. */
const startOf = (item: number) => Math.round(item / 2);
/** How wide a face's slot (`item`) must be with its note, so no bubble ever meets the next one. */
export const noteSlot = (note: string | undefined, item: number) => (note ? Math.max(item, startOf(item) + widthOf(note) + GAP) : item);

/**
 * The short note on the top corner of a face in the Up to hit row, as Instagram's notes sit (Dec 27, owner: "like
 * instagrams more in corner and maybe smaller"): a small raised bubble lying a little over the face, a dot trailing
 * to it. At most two lines; a tap opens the whole of it. With no `note`, your own empty one: "+ Note".
 */
export function NoteBubble({ note, item, label, onPress }: { note?: string; /** The face's own slot, the face in its middle. */ item: number; /** What a screen reader says. */ label: string; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const words = note ?? EMPTY_NOTE;
  return (
    <Animated.View key={words} entering={FadeInDown.duration(200)} exiting={FadeOut.duration(120)} pointerEvents="box-none" style={[styles.place, { left: startOf(item) }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={{ top: 10, right: 6 }} onPress={onPress} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
        <View style={styles.dot} />
        <View style={styles.bubble}>
          <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={2} style={[styles.text, !note && styles.add]}>{inLines(words)}</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styleDefinitions = StyleSheet.create({
  // Its foot OVER below the faces' top (the ring's own box starts 2 under the room).
  place: { position: 'absolute', top: 0, height: NOTE_ROOM + 2 + OVER, zIndex: 1, justifyContent: 'flex-end', alignItems: 'flex-start' },
  bubble: { maxWidth: WIDEST, paddingHorizontal: PAD_H, paddingVertical: PAD_V, borderRadius: 12, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, ...lift },
  text: { ...typography.caption, ...font('500'), fontSize: 10.5, letterSpacing: 0, lineHeight: LINE, color: colors.text },
  add: { color: colors.textMuted },
  // At the bubble's own corner, toward the face.
  dot: { position: 'absolute', left: -2, bottom: -3, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
});
