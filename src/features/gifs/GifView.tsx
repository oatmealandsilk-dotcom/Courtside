import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image as ExpoImage } from 'expo-image';

import { colors, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import type { GifLink } from './gifLink';

/** The size a GIF is drawn at: its own shape, within `maxWidth` and `maxHeight`. */
export function gifSize(ratio: number, maxWidth: number, maxHeight = 260): { width: number; height: number } {
  const width = Math.min(maxWidth, maxHeight * ratio);
  return { width: Math.round(width), height: Math.round(width / ratio) };
}

/** A GIF playing, in room kept for it before it arrives. One that will not load says so quietly. */
export function GifView({ gif, style }: { gif: GifLink; style?: StyleProp<ViewStyle> }) {
  const styles = useThemedStyles(styleDefinitions);
  // One that failed is tried twice more by itself, a little later each time (a tunnel, a lift).
  const [tries, setTries] = useState(0);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (!broken || tries >= 2) return undefined;
    const t = setTimeout(() => { setTries((n) => n + 1); setBroken(false); }, 5000 * (tries + 1));
    return () => clearTimeout(t);
  }, [broken, tries]);
  return (
    <View style={[styles.room, style]}>
      {broken
        ? <Text style={styles.gone}>GIF not available</Text>
        : <ExpoImage accessibilityIgnoresInvertColors source={{ uri: gif.uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" onError={() => setBroken(true)} />}
    </View>
  );
}

/** The word on the button that opens the picker: GIF, in a small outlined box, as every other app draws it. */
export function GifGlyph({ size = 22, color }: { size?: number; color?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const ink = color ?? colors.textMuted;
  return (
    <View style={[styles.glyph, { height: Math.round(size * 0.82), minWidth: Math.round(size * 1.18), borderColor: ink }]}>
      <Text allowFontScaling={false} style={[styles.glyphWord, { color: ink, fontSize: Math.round(size * 0.46), lineHeight: Math.round(size * 0.58) }]}>GIF</Text>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  room: { overflow: 'hidden', backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  gone: { ...typography.small, color: colors.textMuted, textAlign: 'center', padding: 8 },
  glyph: { borderWidth: 1.6, borderRadius: 5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  glyphWord: { ...typography.smallStrong, letterSpacing: 0.2 },
});
