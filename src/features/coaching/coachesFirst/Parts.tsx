import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SwipePressable } from '@/components/SwipePressable';
import { colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** The small pieces the new Coaching pages are made of: a section's heading, a row that leads somewhere, a quiet line. */

/** "Questions" with "See all" at its right. `first`: straight after a row with a hairline, so a little closer. */
export function Head({ title, close = false, action }: { title: string; close?: boolean; action?: { label: string; spoken: string; onPress: () => void } }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.head, close && styles.headClose]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.section}>{title}</Text>
      {action ? (
        <SwipePressable accessibilityRole="button" accessibilityLabel={action.spoken} onPress={action.onPress} hitSlop={SLOP} style={({ pressed }) => pressed && styles.pressed}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.action}>{action.label}</Text>
        </SwipePressable>
      ) : null}
    </View>
  );
}
/** The words are 18 points tall: 44 to the finger. */
const SLOP = 13;

/** A row that opens a page: its name (`lines` at most), a line under it, an arrow, a hairline below. */
export function LinkRow({ title, line, lines, href, spoken, testID }: { title: string; line?: string; lines?: number; href: string; spoken?: string; testID?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <SwipePressable testID={testID} accessibilityRole="link" accessibilityLabel={spoken ?? (line ? `${title}. ${line}` : title)} onPress={() => router.push(href as never)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={lines}>{title}</Text>
        {line ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{line}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
    </SwipePressable>
  );
}

/** A state of the page in two plain lines ("No coaches yet"). */
export function Note({ title, line, action }: { title: string; line: string; action?: { label: string; onPress: () => void } }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.note}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>{title}</Text>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{line}</Text>
      {action ? (
        <SwipePressable accessibilityRole="button" onPress={action.onPress} hitSlop={SLOP} style={({ pressed }) => [styles.noteAction, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.action}>{action.label}</Text>
        </SwipePressable>
      ) : null}
    </View>
  );
}

/** "Are you a coach? Apply to get listed": the last line of the page. */
export function ApplyLine({ lead, link }: { lead: string; link: string }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <SwipePressable accessibilityRole="link" accessibilityLabel={`${lead} ${link}`} onPress={() => router.push('/coach-apply?from=app')} hitSlop={SLOP} style={({ pressed }) => [styles.apply, pressed && styles.pressed]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{lead} <Text style={styles.applyWord}>{link}</Text></Text>
    </SwipePressable>
  );
}

const styleDefinitions = StyleSheet.create({
  pressed: { opacity: PRESS_DIM },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md, paddingTop: 24 },
  headClose: { paddingTop: 20 },
  section: { ...typography.heading, lineHeight: 20, color: colors.text, flexShrink: 1 },
  action: { ...typography.smallStrong, lineHeight: 18, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 66, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  words: { flex: 1, gap: 1, minWidth: 0 },
  name: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text },
  small: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  note: { gap: 2, paddingTop: 20, paddingBottom: spacing.xs, alignItems: 'flex-start' },
  noteAction: { marginTop: spacing.sm },
  apply: { alignSelf: 'flex-start', marginTop: 20, marginBottom: spacing.sm },
  applyWord: { ...font('500'), color: colors.text },
});
