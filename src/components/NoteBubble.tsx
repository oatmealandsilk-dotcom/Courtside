import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';

import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale } from '@/theme/textScale';
import { colors, font, typography } from '@/theme';

const LINE = 14;
const PAD_V = 5;
const PAD_H = 9;
/** The bubble's foot and its tail reach this far down over the ring's own room, so it reads as said by the face. */
const OVER = 3;
const TAIL = 6;
/** The width of a face's slot when the note over it needs two lines. */
const SLOT = 140;
/** A note this short fits over a face's usual slot, on one line. */
const SHORT = 8;

const scaleOf = (fontScale: number) => Math.min(Math.max(fontScale, 1), TextScale.CHROME);

/** The room kept over the faces for a two-line note. */
export const noteRoom = (fontScale: number) => Math.ceil(2 * LINE * scaleOf(fontScale)) + 2 * PAD_V + TAIL;
/** How wide a face's slot must be for its note, so no bubble ever meets the next one. */
export const noteSlot = (note: string | undefined, fontScale: number) => (note && note.length > SHORT ? Math.round(SLOT * scaleOf(fontScale)) : 0);

/**
 * The short note over a face in the Up to hit row, as Instagram's notes sit (Dec 27, owner: "Maybe on the free to hit
 * thing like Instagram we can add a short note"). At most two lines; a tap opens the whole of it. With no `note`, your
 * own empty one: "+ Note".
 */
export function NoteBubble({ note, room, label, onPress }: { note?: string; /** noteRoom: the bubble stands on its floor. */ room: number; /** What a screen reader says. */ label: string; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Animated.View key={note ?? ''} entering={FadeInDown.duration(200)} exiting={FadeOut.duration(120)} pointerEvents="box-none" style={[styles.place, { height: room + OVER }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={{ top: 8, left: 4, right: 4 }} onPress={onPress} style={({ pressed }) => [styles.press, pressed && { opacity: PRESS_DIM }]}>
        <View style={styles.bubble}>
          <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={2} style={[styles.text, !note && styles.add]}>{note ?? '+ Note'}</Text>
        </View>
        <View style={styles.tail} />
      </Pressable>
    </Animated.View>
  );
}

const styleDefinitions = StyleSheet.create({
  place: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 3 },
  press: { alignItems: 'center', maxWidth: '100%' },
  bubble: { maxWidth: '100%', paddingHorizontal: PAD_H, paddingVertical: PAD_V, borderRadius: 13, backgroundColor: colors.surfaceAlt },
  text: { ...typography.caption, ...font('500'), letterSpacing: 0, lineHeight: LINE, color: colors.text, textAlign: 'center' },
  add: { color: colors.textMuted },
  // One small dot under it, toward the face.
  tail: { width: TAIL, height: TAIL, borderRadius: TAIL / 2, marginTop: 1, backgroundColor: colors.surfaceAlt },
});
