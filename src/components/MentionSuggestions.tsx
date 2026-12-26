import { useThemedStyles } from '@/theme/ThemeProvider';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/Avatar';
import type { MentionCandidate } from '@/features/mentions/useMentionCandidates';
import { TextScale, colors, font, radius, spacing, typography } from '@/theme';

/**
 * The list that drops under a text box while an @handle is being typed.
 * Tapping a row hands the handle back; the box does the inserting.
 * `maxHeight` makes it shorter (it scrolls for the rest), for a box that
 * has little room between the top of the screen and the keyboard.
 */
export function MentionSuggestions({ candidates, onPick, maxHeight }: { candidates: MentionCandidate[]; onPick: (handle: string) => void; maxHeight?: number }) {
  const styles = useThemedStyles(styleDefinitions);
  if (!candidates.length) return null;
  return (
    <ScrollView style={[styles.list, maxHeight ? { maxHeight } : null]} keyboardShouldPersistTaps="always" nestedScrollEnabled>
      {candidates.map((candidate, i) => (
        <MentionRow key={candidate.user.id} candidate={candidate} onPick={onPick} first={i === 0} />
      ))}
    </ScrollView>
  );
}

/**
 * One person to mention: face, name and @handle, and quietly at the right why they are near the top. `typed` is what
 * has been typed after the @: the part of the handle it matches is inked. `flush`: on the page itself, with no box
 * around the list (New post), so the face lines up with the words above it.
 */
export function MentionRow({ candidate: { user, reason }, onPick, first, typed = '', flush = false }: { candidate: MentionCandidate; onPick: (handle: string) => void; first: boolean; typed?: string; flush?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const matched = typed && user.handle.toLowerCase().startsWith(typed.toLowerCase()) ? typed.length : 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Mention ${user.name}`}
      onPress={() => onPick(user.handle)}
      style={({ pressed }) => [styles.row, flush && styles.rowFlush, pressed && styles.rowPressed]}
    >
      <Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={36} />
      {/* The hairline starts at the words, not under the face. */}
      <View style={[styles.words, !first && styles.wordsRule]}>
        <View style={styles.who}>
          <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>{user.name}</Text>
          <Text style={styles.handle} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>
            @{matched ? <Text style={styles.matched}>{user.handle.slice(0, matched)}</Text> : null}{user.handle.slice(matched)}
          </Text>
        </View>
        {reason ? <Text style={styles.reason} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>{reason}</Text> : null}
      </View>
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  list: { maxHeight: 232, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md },
  rowFlush: { paddingHorizontal: spacing.sm, marginHorizontal: -spacing.sm, borderRadius: radius.md },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  words: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm },
  wordsRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  who: { flex: 1, gap: 1 },
  name: { ...typography.bodyStrong, color: colors.text },
  handle: { ...typography.small, color: colors.textFaint },
  matched: { ...font('600'), color: colors.text },
  reason: { ...typography.small, color: colors.textFaint },
});
