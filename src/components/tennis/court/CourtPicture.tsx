import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { ShadeGradient } from '@/components/ui/ShadeGradient';
import type { CourtPhoto } from '@/features/players/court/courtLook';
import { barEdges } from '@/lib/barTint';
import { colors, pageIsDark, withAlpha } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** How far the photo takes to become the page at its foot. */
const FADE = 84;

/** The court's photo, `height` tall, melting into the page at its foot; on a dark page it is evening there. */
export function CourtPicture({ photo, at, height }: { photo: CourtPhoto; at: { left: number; top: number; width: number; height: number }; height: number }) {
  useTheme();
  const ground = colors.bg;
  return (
    <View aria-hidden pointerEvents="none" {...barEdges(photo.top, photo.top)} style={[styles.window, { height, backgroundColor: photo.top }]}>
      <Image source={photo.source} contentFit="fill" transition={200} style={[styles.photo, at]} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${pageIsDark() ? 0.5 : photo.shade})` }]} />
      <ShadeGradient colors={[withAlpha(ground, 0), withAlpha(ground, 0.7), ground, ground]} locations={[0, 0.45, 0.88, 1]} style={styles.fade} />
    </View>
  );
}

const styles = StyleSheet.create({
  window: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  photo: { position: 'absolute' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: FADE },
});
