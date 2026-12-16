import React from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import Reanimated, { useAnimatedProps, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

import { colors, withAlpha } from '@/theme';
import { themes, useTheme } from '@/theme/ThemeProvider';
import { FROST, frostBands, frostEnd, frostTintStops } from './frost';

/*
 * The see-through top's ground on a phone (TOP_FADE '9', see ./frost): over the page, under the title, the buttons and
 * Feed's section words, from the very top of the phone to a few points past the top's end. Never takes a touch.
 *
 * An iPhone: Apple's blur, in strips (it can't be faded by a mask, so the thinning under the words is cut into thin
 * strips each a little weaker than the one above), and over it a veil in the page's own colour. Android has no blur
 * without a blur target (see Glass): the veil alone, nearly solid.
 *
 * Both come in as the page leaves its top (`cover`, 0 to 1), so a page at rest is drawn exactly as today. The blur
 * comes and goes by its own strength and the veil by its opacity; nothing that holds the blur ever changes its opacity
 * (no-fade-glass: Apple's blur under a fading parent can turn see-through and stay so).
 */

const IOS = Platform.OS === 'ios';
const AnimatedBlur = Reanimated.createAnimatedComponent(BlurView);
/** On a pixel edge, so two strips meet with no gap between them. */
const px = (v: number) => PixelRatio.roundToNearestPixel(v);

export function TopFrost({ status, top, cover }: { status: number; top: number; cover: SharedValue<number> }) {
  const { theme, dark } = useTheme();
  const bg = themes[theme]?.bg ?? colors.bg;
  const end = frostEnd(top);
  const stops = frostTintStops(status, top, IOS ? (dark ? 'dark' : 'light') : 'flat');
  const veil = useAnimatedStyle(() => ({ opacity: cover.value }));
  return (
    <View pointerEvents="none" style={[styles.layer, { height: end }]}>
      {IOS ? frostBands(top).map((band) => {
        const y0 = px(band.y);
        const y1 = px(band.y + band.h);
        return y1 > y0 ? <FrostBand key={y0} top={y0} height={y1 - y0} strength={band.k} cover={cover} dark={dark} /> : null;
      }) : null}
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

/** One strip of blur, at its share of the full strength once the page is under it. */
function FrostBand({ top, height, strength, cover, dark }: { top: number; height: number; strength: number; cover: SharedValue<number>; dark: boolean }) {
  const full = FROST.ios * strength;
  const blur = useAnimatedProps(() => ({ intensity: full * cover.value }));
  return (
    <AnimatedBlur
      pointerEvents="none"
      animatedProps={blur}
      tint={dark ? 'systemUltraThinMaterialDark' : 'systemUltraThinMaterialLight'}
      style={[styles.band, { top, height }]}
    />
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0, right: 0 },
  band: { position: 'absolute', left: 0, right: 0 },
});
