import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Press } from '@/components/Press';
import { TileCover } from '@/components/TileCover';
import type { BankPhoto } from '@/data/types';
import { slidesOf } from '@/features/compose/carousel';
import { usePostsOf } from '@/features/posts/useLoads';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** Every photo in your own posts, newest first: never a clip, nor a video's still. */
export function useMyPostPhotos(): string[] {
  const { posts, currentUserId } = useApp();
  usePostsOf(currentUserId);
  return useMemo(() => [...new Set(posts.filter((p) => p.authorId === currentUserId && !p.removed && !p.videoUrl && p.kind !== 'clip')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .flatMap((p) => slidesOf(p).filter((s) => !s.video).map((s) => s.picture)))], [posts, currentUserId]);
}

/** The bank's photos three across (the profile grid's tiles), then the photos in your posts under their own heading. */
export function PhotoGrid({ photos, tileOf, adding = 0, fromPosts, onPhoto, onPost, onAdd }: {
  photos: BankPhoto[];
  tileOf: (p: BankPhoto) => string | null;
  /** How many are on their way in: a tile each, at the front. */
  adding?: number;
  fromPosts: string[];
  onPhoto: (p: BankPhoto) => void;
  onPost: (uri: string) => void;
  /** With it, the first tile adds from the phone (the picker, which has no button of its own). */
  onAdd?: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const [width, setWidth] = useState(0);
  const tile = { width: Math.floor(width / 3), height: Math.round((Math.floor(width / 3) * 4) / 3) };
  return (
    <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
      {!width ? null : <>
        <View style={styles.grid}>
          {onAdd ? (
            <Press accessibilityRole="button" accessibilityLabel="Add a photo from your phone" onPress={onAdd} style={[styles.tile, styles.add, tile]}>
              <Ionicons name="add" size={30} color={colors.text} />
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.addText}>Add photo</Text>
            </Press>
          ) : null}
          {Array.from({ length: adding }, (_, i) => <View key={`adding-${i}`} accessible accessibilityLabel="Adding a photo" style={[styles.tile, styles.wait, tile]}><CourtSpinner size={22} /></View>)}
          {photos.map((p, i) => {
            const uri = tileOf(p);
            return (
              <Press key={p.id} accessibilityRole="button" accessibilityLabel={`Photo ${i + 1} of ${photos.length}${p.match ? ', your head to head photo' : ''}${p.hidden ? ', hidden from others' : ''}`} onPress={() => onPhoto(p)} style={[styles.tile, tile]}>
                {uri ? <ExpoImage accessibilityIgnoresInvertColors source={{ uri }} contentFit="cover" contentPosition="top" recyclingKey={p.id} transition={120} style={StyleSheet.absoluteFill} /> : null}
                {p.hidden || p.match ? <View style={styles.mark}><Text maxFontSizeMultiplier={1.2} style={styles.markText}>{p.hidden ? 'Hidden' : 'Head to head'}</Text></View> : null}
              </Press>
            );
          })}
        </View>
        {fromPosts.length ? <>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={[styles.heading, !photos.length && !adding && !onAdd && styles.headingFirst]}>From your posts</Text>
          <View style={styles.grid}>
            {fromPosts.map((uri, i) => (
              <Press key={uri} accessibilityRole="button" accessibilityLabel={`Photo ${i + 1} from your posts`} onPress={() => onPost(uri)} style={[styles.tile, tile]}>
                <TileCover accessibilityIgnoresInvertColors uri={uri} contentFit="cover" contentPosition="top" recyclingKey={uri} transition={120} style={StyleSheet.absoluteFill} />
              </Press>
            ))}
          </View>
        </> : null}
      </>}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { borderWidth: 1, borderColor: colors.bg, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  add: { alignItems: 'center', justifyContent: 'center', gap: 4 },
  addText: { ...typography.smallStrong, color: colors.text },
  wait: { alignItems: 'center', justifyContent: 'center' },
  heading: { ...typography.bodyStrong, color: colors.text, marginTop: spacing.xl, marginBottom: spacing.sm },
  headingFirst: { marginTop: 0 },
  mark: { position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 7, backgroundColor: '#FFFFFF' },
  markText: { ...font('600'), fontSize: 11, color: '#141414' },
});
