import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Bone, Breathing } from '@/components/Skeleton';
import { colors, lift, spacing, typography, TextScale } from '@/theme';
import { corner } from '@/theme/look';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * A chat on its way, drawn as its own shape (CHATLOAD_LOOK in ./chatload): grey shapes where the messages will be
 * (who it is with, a day line, a photo, three bubbles, theirs on the left and yours on the right), breathing gently,
 * and the message box's outline at the foot, the same size and place as the real one, so nothing jumps when the chat
 * comes in. The shapes sit at the bottom, on the box, where a chat's newest messages land (Dec 15 sweep loop, #5: at
 * the top, the page seemed to drop when the chat came in). The header (back, name, face) is drawn by the chat page
 * itself, with its own styles.
 *
 * `bottom` is the room under the box (the page's own: the home bar, or 12 with none).
 */
export function ChatShape({ bottom }: { bottom: number }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <>
      {/* A screen reader hears one thing here, that the messages are on their way, never the grey shapes. */}
      <View style={styles.body} accessible accessibilityRole="progressbar" accessibilityLabel="Loading messages">
        <Breathing style={styles.column}>
          <View style={styles.intro}>
            <Bone w={72} h={72} r={36} />
            <Bone w={132} h={18} r={8} />
            <Bone w={84} h={13} r={7} />
          </View>
          <Bone w={96} h={12} r={6} style={styles.day} />
          <Bone w="62%" h={250} r={18} style={styles.next} />
          <Bone w="48%" h={40} r={20} style={[styles.next, styles.mine]} />
          <Bone w="44%" h={40} r={20} style={styles.next} />
          <Bone w="58%" h={40} r={20} style={[styles.next, styles.mine]} />
        </Breathing>
      </View>
      {/* Only the box's outline: nothing to type in yet, so a screen reader never hears a "Message…" box. */}
      <View style={[styles.composer, { paddingBottom: bottom + spacing.sm }]} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.field}>
          <Bone w={34} h={34} r={17} style={styles.camera} />
          <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.placeholder} numberOfLines={1}>Message…</Text>
        </View>
      </View>
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  // From the bottom up, as the chat itself is (an upside-down list): too short a window loses the top, never the newest.
  body: { flex: 1, minHeight: 0, overflow: 'hidden', justifyContent: 'flex-end' },
  // The messages' own column: 16 in from each side, no wider than a computer's 700; the last shape as high over the box
  // as the newest message sits (app/messages/[id] listBottom: 22 with the shape's own 8).
  column: { maxWidth: 700, width: '100%', alignSelf: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.lg - 2 },
  intro: { alignItems: 'center', gap: 10, marginTop: 28, marginBottom: 36 },
  day: { alignSelf: 'center', marginBottom: 14 },
  next: { marginBottom: spacing.sm },
  mine: { alignSelf: 'flex-end' },
  // The message box as it is drawn when the chat is in (app/messages/[id] composer and field), without its buttons.
  composer: { paddingHorizontal: spacing.md, paddingTop: 6, maxWidth: 700, width: '100%', alignSelf: 'center' },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    borderRadius: corner(23),
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: `${colors.borderStrong}77`,
    paddingHorizontal: 3,
    gap: spacing.sm,
    ...lift,
  },
  camera: { marginLeft: 3 },
  placeholder: { ...typography.body, fontSize: 16, color: colors.textFaint, flexShrink: 1 },
});
