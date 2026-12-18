import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { PreparingRing } from '@/components/PreparingRing';
import type { Post } from '@/data/types';
import { useUploadState } from '@/lib/uploads';
import { useApp } from '@/store/AppContext';
import { TextScale, colors, font, radius, spacing, withAlpha } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { pickPhotosFor } from './addPhotos';
import { canAddPhotos } from './postMedia';

/** A frame's corner: as long as the New post page's photo place draws them (SessionPhotoTop A), a size down to fit. */
const ARM = 14;
const INSET = 8;

/**
 * "Add photos" on your own post that has no photo or clip (Dec 18, owner: "this should be super super intuitive like it
 * should never be hard to find"): right where its picture would be, on the post itself, in the feed and on its page.
 * The New post page's place for a photo (SessionPhotoTop's A, his pick: a frame's four corners, the camera mark) made
 * small: one tap opens the picker. Only its author ever sees it; nobody else's copy of the post has it.
 * A session that logged itself opens its composer (posting it adds the photo). While photos are going up: the ring.
 */
export function AddPhotosSpot({ post, compact = false, note = 'Only you see this' }: { post: Post; /** Tighter above it: a card with nothing between its numbers and here. */ compact?: boolean; /** The small line under it. */ note?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const { posts, currentUserId, sessions, detectedActivities } = useApp();
  const [busy, setBusy] = useState(false);
  const going = useUploadState(post.id) === 'uploading';
  // A post in the store (never the New post page's own preview of one), yours, with no picture.
  if (!canAddPhotos(post, currentUserId) || !posts.some((p) => p.id === post.id)) return null;
  const turning = busy || going;
  return (
    <Pressable
      testID="add-photos-spot"
      accessibilityRole="button"
      accessibilityLabel="Add photos"
      accessibilityHint={`Adds a photo or clip to this post. ${note}.`}
      accessibilityState={{ busy: turning, disabled: turning }}
      disabled={turning}
      onPress={() => pickPhotosFor(post, { sessions, activities: detectedActivities }, setBusy)}
      style={({ pressed }) => [styles.spot, compact && styles.compact, pressed && styles.pressed]}
    >
      <View pointerEvents="none" style={[styles.corner, styles.cornerTL]} />
      <View pointerEvents="none" style={[styles.corner, styles.cornerTR]} />
      <View pointerEvents="none" style={[styles.corner, styles.cornerBL]} />
      <View pointerEvents="none" style={[styles.corner, styles.cornerBR]} />
      <View style={styles.mark}>
        {turning ? <PreparingRing size={22} /> : <Ionicons name="camera-outline" size={21} color={colors.brand} />}
      </View>
      <View style={styles.words}>
        <Text style={styles.title} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>{going ? 'Adding to your post…' : 'Add photos'}</Text>
        <Text style={styles.note} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>{note}</Text>
      </View>
    </Pressable>
  );
}

/**
 * The same way in, made small, for the rows your own sessions with no photo are in the feed (Community's quiet row of
 * yours, and yours in a week's drop-down): a camera with "Photo" beside its •••, in the app's quiet green. Only yours.
 */
export function AddPhotoChip({ post }: { post: Post }) {
  const styles = useThemedStyles(styleDefinitions);
  const { posts, currentUserId, sessions, detectedActivities } = useApp();
  const [busy, setBusy] = useState(false);
  const going = useUploadState(post.id) === 'uploading';
  if (!canAddPhotos(post, currentUserId) || !posts.some((p) => p.id === post.id)) return null;
  const turning = busy || going;
  return (
    <Pressable
      testID="add-photo-chip"
      accessibilityRole="button"
      accessibilityLabel="Add photos"
      accessibilityHint="Adds a photo or clip to this post. Only you see this."
      accessibilityState={{ busy: turning, disabled: turning }}
      disabled={turning}
      hitSlop={6}
      onPress={() => pickPhotosFor(post, { sessions, activities: detectedActivities }, setBusy)}
      style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
    >
      {turning ? <PreparingRing size={14} /> : <Ionicons name="camera-outline" size={15} color={colors.brand} />}
      <Text style={styles.chipText} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>Photo</Text>
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  chip: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 4, height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: colors.brandDim },
  chipPressed: { backgroundColor: withAlpha(colors.brand, 0.2) },
  chipText: { ...font('600'), fontSize: 13, lineHeight: 17, color: colors.brand },
  // The photo's own grey (the feed's picture frame), inside the card's margins, as tall as a row.
  spot: {
    marginTop: spacing.md,
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
  },
  compact: { marginTop: spacing.sm },
  pressed: { backgroundColor: withAlpha(colors.text, 0.08) },
  corner: { position: 'absolute', width: ARM, height: ARM, borderColor: colors.borderStrong },
  cornerTL: { top: INSET, left: INSET, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 4 },
  cornerTR: { top: INSET, right: INSET, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 4 },
  cornerBL: { bottom: INSET, left: INSET, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: 4 },
  cornerBR: { bottom: INSET, right: INSET, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: 4 },
  // The page's own colour, so the disc shows on the grey in every palette (as the New post page's mark).
  mark: { width: 40, height: 40, borderRadius: 20, marginLeft: spacing.xs, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 1 },
  title: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.15, color: colors.text },
  note: { ...font('500'), fontSize: 13, lineHeight: 17, color: colors.textMuted },
});
