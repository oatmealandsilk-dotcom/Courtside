import React, { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { PreparingRing } from '@/components/PreparingRing';
import type { Post } from '@/data/types';
import { CAROUSEL_MAX, slidesOf } from '@/features/compose/carousel';
import { startPicture } from '@/features/feed/startPicture';
import { confirm } from '@/lib/confirm';
import { tileCropLayer } from '@/lib/crop';
import { useUploadState } from '@/lib/uploads';
import { useApp } from '@/store/AppContext';
import { TextScale, colors, font, radius, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { photosPage, pickPhotosFor, sayNeedsWords } from './addPhotos';
import { hasMedia, hasMoreThanMedia } from './postMedia';

/** A photo's tile here: the feed's 4:5, small. */
const TILE_W = 64;
const TILE_H = 80;

/**
 * Edit's photos (Dec 18, owner: adding a photo to a post already up "should never be hard to find"). With none, a quiet
 * Add photo button, the one ••• → Add photo opens (a post without a photo is complete as it is). With photos, them small in order (the cover marked) and a +: a tap on one
 * opens the post's photos page (app/post-photos: crop a new one, put one first, move one along, take one out, add more,
 * then Save); the + opens the picker first. With a clip, its picture and Remove (asked first). Every
 * change goes on the same post (its likes, comments and date stay) and saves from there, on its own, not with Save here.
 */
export function EditPhotos({ post }: { post: Post }) {
  const styles = useThemedStyles(styleDefinitions);
  const { sessions, detectedActivities, actions } = useApp();
  const [busy, setBusy] = useState(false);
  const going = useUploadState(post.id) === 'uploading';
  const turning = busy || going;
  const clip = !!post.videoUrl;
  const photos = clip ? [] : slidesOf(post);
  const label = clip ? 'Clip' : photos.some((p) => p.video) ? `Photos and videos · ${photos.length}` : photos.length > 1 ? `Photos · ${photos.length}` : 'Photo';

  const add = () => pickPhotosFor(post, { sessions, activities: detectedActivities }, setBusy);
  // None yet: the quiet way in, the form's own button (Tag players' look), never a box asking to be filled.
  if (!hasMedia(post)) {
    return (
      <View style={styles.wrap}>
        <Text style={styles.label} maxFontSizeMultiplier={TextScale.CARD}>Photo</Text>
        <Press
          testID="edit-add-photo"
          accessibilityRole="button"
          accessibilityLabel="Add photo"
          accessibilityHint="A photo, several, or a clip. It goes on this post."
          accessibilityState={{ busy: turning, disabled: turning }}
          disabled={turning}
          hitSlop={2}
          onPress={add}
          style={styles.addButton}
        >
          {turning ? <PreparingRing size={18} /> : <Ionicons name="camera-outline" size={18} color={colors.brand} />}
          <Text style={styles.addButtonText} maxFontSizeMultiplier={TextScale.CARD}>{going ? 'Adding to your post…' : 'Add photo'}</Text>
        </Press>
      </View>
    );
  }
  const open = () => router.push(photosPage(post.id));
  const removeClip = () => (!hasMoreThanMedia(post) ? sayNeedsWords() : confirm({
    title: 'Take the clip off?',
    message: 'Your post stays, with its likes and comments.',
    confirmLabel: 'Take off',
    destructive: true,
    onConfirm: () => { void actions.setPostMedia(post.id, { kind: 'photos', photos: [] }); },
  }));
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
            {cover ? <Image accessibilityIgnoresInvertColors source={{ uri: cover }} resizeMode="cover" style={tileCropLayer(post, TILE_W / TILE_H)} /> : null}
            <Ionicons name="play" size={18} color={cover ? colors.onMedia : colors.textMuted} style={styles.play} />
          </View>
        ) : photos.map(({ picture: uri, video }, i) => (
          <Press
            key={`${uri}#${i}`}
            accessibilityRole="button"
            accessibilityLabel={`Edit photos. ${video ? 'Video' : 'Photo'} ${i + 1}${i === 0 ? ', the cover' : ''}`}
            disabled={turning}
            onPress={open}
            style={styles.tile}
          >
            <Image accessibilityIgnoresInvertColors source={{ uri }} resizeMode="cover" style={StyleSheet.absoluteFill} />
            {video ? <Ionicons name="play" size={18} color={colors.onMedia} style={styles.play} /> : null}
            {i === 0 && photos.length > 1 ? <View pointerEvents="none" style={styles.coverTag}><Text style={styles.coverText} maxFontSizeMultiplier={TextScale.CARD}>Cover</Text></View> : null}
          </Press>
        ))}
        {!clip && photos.length < CAROUSEL_MAX ? (
          <Press
            accessibilityRole="button"
            accessibilityLabel="Add more photos"
            accessibilityState={{ busy: turning, disabled: turning }}
            disabled={turning}
            onPress={add}
            style={[styles.tile, styles.add]}
          >
            {turning ? <PreparingRing size={20} /> : <Ionicons name="add" size={22} color={colors.textMuted} />}
          </Press>
        ) : null}
      </ScrollView>
      <View style={styles.actions}>
        {clip ? (
          <Press accessibilityRole="button" accessibilityLabel="Remove the clip" hitSlop={8} disabled={turning} onPress={removeClip} style={styles.action}>
            <Ionicons name="trash-outline" size={15} color={colors.danger} />
            <Text style={[styles.actionText, { color: colors.danger }]} maxFontSizeMultiplier={TextScale.CARD}>Remove clip</Text>
          </Press>
        ) : (
          <Press accessibilityRole="button" accessibilityLabel="Edit photos: order, crop, remove" hitSlop={8} disabled={turning} onPress={open} style={styles.action}>
            <Ionicons name="swap-horizontal-outline" size={15} color={colors.brand} />
            <Text style={styles.actionText} maxFontSizeMultiplier={TextScale.CARD}>Reorder or remove</Text>
          </Press>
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
  // 44 to a finger, the words where they were (the margin takes the extra height back).
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, marginVertical: -6 },
  // Tag players' button (components/TagPlayers), so the form's two "add" buttons are one kind.
  addButton: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.sm, minHeight: 42, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.brand, backgroundColor: colors.brandDim },
  addButtonText: { ...typography.smallStrong, color: colors.brand },
  actionText: { ...font('600'), fontSize: 14, lineHeight: 19, color: colors.brand },
});
