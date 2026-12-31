import React, { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SwipePressable } from '@/components/SwipePressable';
import { openJoinSheet } from '@/features/guest/joinAsk';
import { learned } from '@/features/tips/tips';
import { colors, font, radius, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale, oneLine } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { ASK_HINT, FIRST_HINT } from './askBox';

/**
 * The box you ask in. It stands in for the question page: a tap grows it into that page (see ask-coach, which starts
 * from this box's place and look), and the camera at its right opens the same page with your videos already up.
 * `first`: you have never asked one, so the page says what it is for above the box.
 */
export function AskField({ guest, first, lead, free }: {
  guest: boolean;
  first: boolean;
  /** The first thing on the page: closer to the title. */
  lead: boolean;
  /** There are coaches to say it of: "Real coaches, free". */
  free: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const box = useRef<View>(null);
  const hint = first ? FIRST_HINT : ASK_HINT;
  const open = (clip: boolean) => {
    // A visitor: asking needs a profile.
    if (guest) { openJoinSheet('ask a coach'); return; }
    learned('ask-coach');
    const how = { box: first ? 'first' : 'ask', ...(clip ? { clip: '1' } : null) };
    const field = box.current;
    if (!field) { router.push({ pathname: '/ask-coach', params: how }); return; }
    field.measureInWindow((x, y, w, h) => {
      router.push({ pathname: '/ask-coach', params: w && h ? { ...how, from: [x, y, w, h].map(Math.round).join(',') } : how });
    });
  };
  return (
    <>
      {first ? (
        <View style={[styles.head, lead && styles.headLead]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.section}>Ask your first question</Text>
          {free ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>Real coaches, free</Text> : null}
        </View>
      ) : null}
      <View ref={box} collapsable={false} style={[styles.box, first ? styles.underHead : lead ? styles.leadBox : null]}>
        <SwipePressable accessibilityRole="button" accessibilityLabel="Ask a coach a question" onPress={() => open(false)} style={({ pressed }) => [styles.field, pressed && styles.fieldPressed]}>
          <Text {...oneLine(TextScale.TITLE)} style={styles.hint}>{hint}</Text>
        </SwipePressable>
        <SwipePressable accessibilityRole="button" accessibilityLabel="Ask a coach with a clip" onPress={() => open(true)} style={({ pressed }) => [styles.camera, pressed && styles.pressed]}>
          <Ionicons name="videocam-outline" size={22} color={colors.text} />
        </SwipePressable>
      </View>
    </>
  );
}

const CAMERA = 50;
const styleDefinitions = StyleSheet.create({
  pressed: { opacity: PRESS_DIM },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: spacing.md, paddingTop: 24 },
  headLead: { paddingTop: spacing.sm },
  section: { ...typography.heading, lineHeight: 20, color: colors.text },
  small: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  box: { marginTop: 20 },
  leadBox: { marginTop: spacing.xs },
  underHead: { marginTop: spacing.md },
  field: { minHeight: 48, justifyContent: 'center', paddingLeft: spacing.lg, paddingRight: CAMERA, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  // A shade down under the finger: the box stays where it is, as the page grows out of it.
  fieldPressed: { backgroundColor: colors.border },
  hint: { ...font('400'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.textFaint },
  camera: { position: 'absolute', right: 0, top: 0, bottom: 0, width: CAMERA, alignItems: 'center', justifyContent: 'center' },
});
