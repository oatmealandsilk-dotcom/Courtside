import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Reanimated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

import { colors, withAlpha } from '@/theme';
import { themes, useTheme } from '@/theme/ThemeProvider';
import { frostEnd, frostTintStops, frostWebLayers } from './frost';

/*
 * The see-through top's ground in a browser (TOP_FADE '9', see ./frost; the phone's is TopFrost.tsx). A browser can
 * fade a blur out with a mask, so the frost is a few stacked blurs, each faded off a little lower than the stronger
 * one before it, which thins the blur out smoothly at the top's end; over them the veil in the page's own colour.
 *
 * Both come in as the page leaves its top (`cover`): the veil by its strength, the blur by its size (never by fading a
 * blur, which Safari on an iPhone can show unblurred), so a page at rest has nothing over it. Never takes a touch.
 */

export function TopFrost({ status, top, cover }: { status: number; top: number; cover: SharedValue<number> }) {
  const { theme, dark } = useTheme();
  const bg = themes[theme]?.bg ?? colors.bg;
  const end = frostEnd(top);
  const stops = frostTintStops(status, top, dark ? 'dark' : 'light');
  const veil = useAnimatedStyle(() => ({ opacity: cover.value }));
  return (
    <View pointerEvents="none" style={[styles.layer, { height: end }]}>
      {frostWebLayers().map(([blur, whole, gone, more], i) => {
        const a = Math.max(0, Math.min(end, top + whole));
        const b = Math.max(a + 1, Math.min(end, top + gone));
        return <FrostLayer key={i} blur={blur} more={more} whole={a} gone={b} cover={cover} />;
      })}
      <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, veil]}>
        <LinearGradient
          pointerEvents="none"
          colors={stops.map(([, a]) => withAlpha(bg, a)) as unknown as readonly [string, string, ...string[]]}
          locations={stops.map(([y]) => Math.min(1, Math.max(0, y / end))) as unknown as readonly [number, number, ...number[]]}
          style={StyleSheet.absoluteFill}
        />
      </Reanimated.View>
    </View>
  );
}

/** One blur, whole down to `whole` and faded out by `gone` (points from the top of the phone), its size following `cover`. */
function FrostLayer({ blur, more, whole, gone, cover }: { blur: number; more: string; whole: number; gone: number; cover: SharedValue<number> }) {
  const mask = `linear-gradient(to bottom, #000 0px, #000 ${whole}px, transparent ${gone}px)`;
  const masked = { maskImage: mask, WebkitMaskImage: mask } as unknown as ViewStyle;
  const sized = useAnimatedStyle(() => {
    const px = Math.round(blur * cover.value * 10) / 10;
    const f = px > 0 ? `blur(${px}px)${more}` : 'none';
    return { backdropFilter: f, WebkitBackdropFilter: f } as unknown as ViewStyle;
  });
  return <Reanimated.View pointerEvents="none" style={[styles.layer, { height: gone }, masked, sized]} />;
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0, right: 0 },
});
