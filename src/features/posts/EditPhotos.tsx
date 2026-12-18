import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { PreparingRing } from '@/components/PreparingRing';
import type { Post } from '@/data/types';
import { CAROUSEL_MAX, photosOf } from '@/features/compose/carousel';
import { startPicture } from '@/features/feed/startPicture';
import { confirm } from '@/lib/confirm';
import { useUploadState } from '@/lib/uploads';
import { useApp } from '@/store/AppContext';
import { PRESS_DIM } from '@/theme/press';
import { TextScale, colors, font, radius, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { AddPhotosSpot } from './AddPhotosSpot';
import { photosPage, pickPhotosFor } from './addPhotos';
import { hasMedia } from './postMedia';

/** A photo's tile here: the feed's 4:5, small. */
const TILE_W = 64;
const TILE_H = 80;

/**
 * Edit's photos (Dec 18, owner: adding a photo to a post already up "should never be hard to find"). With none, the
 * same "Add photos" as on the post itself. With photos, them small in order (the cover marked) and a +: a tap on one
 * opens the post's photos page (app/post-photos: crop a new one, put one first, move one along, take one out, add more,
 * then Save); the + opens the picker first, as on the post. With a clip, its picture and Remove (asked first). Every
 * change goes on the same post (its likes, comments and date stay) and saves from there, on its own, not with Save here.
 */
export function EditPhotos({ post }: { post: Post }) {
  const styles = useThemedStyles(styleDefinitions);
  const { sessions, detectedActivities, actions } = useApp();
  const [busy, setBusy] = useState(false);
  const going = useUploadState(post.id) === 'uploading';
  const turning = busy || going;
  const clip = !!post.videoUrl;
  const photos = clip ? [] : photosOf(post);
  const label = clip ? 'Clip' : photos.length > 1 ? `Photos · ${photos.length}` : 'Photo';

  if (!hasMedia(post)) {
    return (
      <View style={styles.wrap}>
        <Text style={styles.label} maxFontSizeMultiplier={TextScale.CARD}>Photos</Text>
        <AddPhotosSpot post={post} compact note="A photo, several, or a clip" />
      </View>
    );
  }
  const open = () => router.push(photosPage(post.id));
  const removeClip = () => confirm({
    title: 'Take the clip off?',
    message: 'Your post stays, with its likes and comments.',
    confirmLabel: 'Take off',
    destructive: true,
    onConfirm: () => { void actions.setPostMedia(post.id, { kind: 'photos', photos: [] }); },
  });
  const cover = clip ? startPicture(post) : undefined;
  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <Text style={styles.label} maxFontSizeMultiplier={TextScale.CARD}>{label}</Text>
        {going ? <Text style={styles.going} maxFontSizeMultiplier={TextScale.CARD}>Adding to your post…</Text> : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
        {clip ? (
          <View style={styles.tile}>
            {cover ? <Image accessibilityIgnoresInvertColors source={{ uri: cover }} resizeMode="cover" style={StyleSheet.absoluteFill} /> : null}
            <Ionicons name="play" size={18} color={colors.onMedia} style={styles.play} />
          </View>
        ) : photos.map((uri, i) => (
          <Pressable
            key={`${uri}#${i}`}
            accessibilityRole="button"
            accessibilityLabel={`Edit photos. Photo ${i + 1}${i === 0 ? ', the cover' : ''}`}
            disabled={turning}
            onPress={open}
            style={({ pressed }) => [styles.tile, pressed && { opacity: PRESS_DIM }]}
          >
            <Image accessibilityIgnoresInvertColors source={{ uri }} resizeMode="cover" style={StyleSheet.absoluteFill} />
            {i === 0 && photos.length > 1 ? <View pointerEvents="none" style={styles.coverTag}><Text style={styles.coverText} maxFontSizeMultiplier={TextScale.CARD}>Cover</Text></View> : null}
          </Pressable>
        ))}
        {!clip && photos.length < CAROUSEL_MAX ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add more photos"
            accessibilityState={{ busy: turning, disabled: turning }}
            disabled={turning}
            onPress={() => pickPhotosFor(post, { sessions, activities: detectedActivities }, setBusy)}
            style={({ pressed }) => [styles.tile, styles.add, pressed && { opacity: PRESS_DIM }]}
          >
            {turning ? <PreparingRing size={20} /> : <Ionicons name="add" size={22} color={colors.textMuted} />}
          </Pressable>
        ) : null}
      </ScrollView>
      <View style={styles.actions}>
        {clip ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Remove the clip" hitSlop={8} disabled={turning} onPress={removeClip} style={({ pressed }) => [styles.action, pressed && { opacity: PRESS_DIM }]}>
            <Ionicons name="trash-outline" size={15} color={colors.danger} />
            <Text style={[styles.actionText, { color: colors.danger }]} maxFontSizeMultiplier={TextScale.CARD}>Remove clip</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="Edit photos: order, crop, remove" hitSlop={8} disabled={turning} onPress={open} style={({ pressed }) => [styles.action, pressed && { opacity: PRESS_DIM }]}>
            <Ionicons name="swap-horizontal-outline" size={15} color={colors.brand} />
            <Text style={styles.actionText} maxFontSizeMultiplier={TextScale.CARD}>Reorder or remove</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.sm },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  // Field's own label, so the photos read as one of the form's boxes.
  label: { ...typography.smallStrong, color: colors.textMuted },
  going: { ...typography.small, color: colors.textMuted },
  row: { gap: spacing.sm, paddingRight: spacing.sm },
  tile: { width: TILE_W, height: TILE_H, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  add: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  play: { position: 'absolute' },
  coverTag: { position: 'absolute', left: 4, bottom: 4, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, backgroundColor: colors.overlay },
  coverText: { ...font('600'), fontSize: 10, lineHeight: 13, color: colors.onMedia },
  actions: { flexDirection: 'row' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  actionText: { ...font('600'), fontSize: 14, lineHeight: 19, color: colors.brand },
});
