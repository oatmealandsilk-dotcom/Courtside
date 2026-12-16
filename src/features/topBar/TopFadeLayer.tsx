import React from 'react';
import { StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import type { SharedValue } from 'react-native-reanimated';
import { themes, useTheme } from '@/theme/ThemeProvider';
import { withAlpha } from '@/theme';
import { TOP_FADE_NOW, TOP_FADE_RECIPES, fadeY, type TopFadeVersion } from './topFade';
import { TopFrost } from './TopFrost';

/**
 * The faded top's ground (topFade): over the page, under the title and words. One gradient of the page's own colour
 * (Night and the city courts follow), and for '4' one blur under it. Never takes a touch; nothing in it animates.
 * `status` is the status bar's height, `top` where today's top ends (both from the very top of the phone).
 *
 * '9', the see-through top, is TopFrost's instead (./frost): it comes in as the page leaves its top (`cover`, 0 to 1).
 */
export function TopFade({ status, top, cover }: { status: number; top: number; cover: SharedValue<number> }) {
  const theme = useTheme();
  const version: TopFadeVersion = TOP_FADE_NOW;
  if (version === 'off' || top <= 0) return null;
  if (version === '9') return <TopFrost status={status} top={top} cover={cover} />;
  const recipe = TOP_FADE_RECIPES[version];
  const bg = themes[theme.theme]?.bg ?? '#FFFFFE';
  const ys = recipe.stops.map((stop) => fadeY(stop.y, status, top));
  const height = Math.max(1, ys[ys.length - 1] ?? top);
  const colors = recipe.stops.map((stop) => withAlpha(bg, stop.a));
  const locations = ys.map((y) => Math.min(1, Math.max(0, y / height)));
  const blurH = recipe.blur ? fadeY(recipe.blur.height, status, top) : 0;
  return (
    <View pointerEvents="none" style={[styles.layer, { height }]}>
      {recipe.blur ? (
        <BlurView pointerEvents="none" intensity={recipe.blur.intensity} tint={theme.dark ? 'dark' : 'light'} style={[styles.layer, { height: blurH }]} />
      ) : null}
      <LinearGradient
        pointerEvents="none"
        colors={colors as unknown as readonly [string, string, ...string[]]}
        locations={locations as unknown as readonly [number, number, ...number[]]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0, right: 0 },
});
