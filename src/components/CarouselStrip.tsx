import { PRESS_DIM } from '@/theme/press';
import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { PickedMedia } from '@/components/MediaPicker';
import { PreparingRing } from '@/components/PreparingRing';
import { SEVERAL_PHOTOS_EVERYWHERE } from '@/features/compose/carousel';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, radius, spacing, typography } from '@/theme';

/**
 * The composer's carousel (Oct 15): every chosen photo small, in the order
 * it will swipe, the first marked Cover. ✕ on one takes it out (taking the
 * cover out makes the next one the cover); + adds more, up to `max`.
 *
 * With one photo (Dec 14, owner: "you should be able to post multiple photos
 * like Instagram carousel") it is only the +, with its words beside it: the
 * photo is on the page already, so it is never drawn a second time.
 */
export function CarouselStrip({ photos, max, onRemove, onAdd, adding = false }: {
  photos: PickedMedia[];
  max: number;
  onRemove: (index: number) => void;
  onAdd: () => void;
  /** The photos just picked are still being got ready: the app's ring turns in the +. */
  adding?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const full = photos.length >= max;
  const plus = adding ? <PreparingRing size={22} /> : <Ionicons name="add" size={22} color={colors.textMuted} />;
  if (photos.length < 2) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="Add more photos" accessibilityState={{ busy: adding }} onPress={onAdd} style={({ pressed }) => [styles.first, pressed && { opacity: PRESS_DIM }]}>
        <View style={[styles.tile, styles.add]}>{plus}</View>
        <Text style={styles.firstText}>Add more photos</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.wrap}>
      <Text style={styles.count}>{`${photos.length} photos · swipes like a carousel`}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
        {photos.map((photo, i) => (
          // Named by its photo, not its place: taking one out only moves the ones after it along, never draws them again.
          <View key={photo.uri ?? i} style={styles.tile}>
            <Image accessibilityIgnoresInvertColors source={{ uri: photo.thumbnailUrl ?? photo.uri }} resizeMode="cover" style={StyleSheet.absoluteFill} accessibilityLabel={i === 0 ? 'Photo 1, the cover' : `Photo ${i + 1}`} />
            {i === 0 ? <View pointerEvents="none" style={styles.coverTag}><Text style={styles.coverText}>Cover</Text></View> : null}
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove photo ${i + 1}`} hitSlop={8} onPress={() => onRemove(i)} style={styles.remove}>
              <Ionicons name="close" size={13} color={colors.onMedia} />
            </Pressable>
          </View>
        ))}
        {full ? null : (
          <Pressable accessibilityRole="button" accessibilityLabel="Add more photos" accessibilityState={{ busy: adding }} onPress={onAdd} style={({ pressed }) => [styles.tile, styles.add, SEVERAL_PHOTOS_EVERYWHERE ? null : styles.addDashed, pressed && { opacity: PRESS_DIM }]}>
            {plus}
          </Pressable>
        )}
      </ScrollView>
      {full ? <Text style={styles.note}>{`${max} photos is the most a post can hold.`}</Text> : null}
    </View>
  );
}

const TILE_W = 56;

const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.sm, marginTop: spacing.md },
  count: { ...typography.small, color: colors.textMuted },
  row: { gap: spacing.sm, paddingRight: spacing.sm },
  // The post's own 4:5 shape, small.
  tile: { width: TILE_W, height: Math.round(TILE_W * 5 / 4), borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  // The +: a plain tile the size of the photos beside it, where the next one will go.
  add: { alignItems: 'center', justifyContent: 'center' },
  addDashed: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong, backgroundColor: 'transparent' },
  first: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.md, marginTop: spacing.md, paddingRight: spacing.md },
  firstText: { ...typography.body, color: colors.textMuted, flexShrink: 1 },
  remove: { position: 'absolute', top: 3, right: 3, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.overlay },
  coverTag: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingVertical: 2, alignItems: 'center', backgroundColor: colors.overlay },
  coverText: { ...typography.small, fontSize: 10, lineHeight: 13, color: colors.onMedia },
  note: { ...typography.small, color: colors.textFaint },
});
