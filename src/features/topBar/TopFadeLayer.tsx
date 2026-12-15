import React from 'react';
import { StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Reanimated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { themes, useTheme } from '@/theme/ThemeProvider';
import { withAlpha } from '@/theme';
import { RECIPE_TOP, TOP_FADE_NOW, TOP_FADE_RECIPES, fadeY, type FadeStop, type TopFadeVersion } from './topFade';

/**
 * The faded top's ground (topFade): over the page, under the title and words. One gradient of the page's own colour
 * (Night and the city courts follow), and for '4' one blur under it. Never takes a touch.
 * `status` is the status bar's height, `top` where today's top ends (both from the very top of the phone).
 * A `scrolled` version ('6') draws its `rest` stops always, and over them the rest of its drawing (the band: from the
 * last of `rest`'s solid stops down) only as far as `shown` says (0 with the page at its top, 1 once it has moved
 * TOP_FADE_RAMP points under the top). The band's own layer is the only thing that animates, and nothing is inside it
 * but its gradient (never a glass or a blur under a fading parent). Every other version is drawn exactly as before,
 * and nothing in it animates.
 */
export function TopFade({ status, top, shown }: { status: number; top: number; shown?: SharedValue<number> }) {
  const theme = useTheme();
  const version: TopFadeVersion = TOP_FADE_NOW;
  if (version === 'off' || top <= 0) return null;
  const recipe = TOP_FADE_RECIPES[version];
  const bg = themes[theme.theme]?.bg ?? '#FFFFFE';
  const ys = recipe.stops.map((stop) => fadeY(stop.y, status, top));
  const height = Math.max(1, ys[ys.length - 1] ?? top);
  if (recipe.scrolled && shown) {
    const rest = recipe.rest ?? recipe.stops.filter((stop) => stop.y <= RECIPE_TOP);
    // The band starts where the resting top stops being solid, solid there itself, so the two together are the whole drawing.
    const from = [...rest].reverse().find((stop) => stop.a >= 1)?.y ?? RECIPE_TOP;
    const band = [{ y: from, a: 1 }, ...recipe.stops.filter((stop) => stop.y > from)];
    return (
      <View pointerEvents="none" style={[styles.layer, { height }]}>
        <Ground stops={rest} status={status} top={top} from={0} bg={bg} />
        {band.length > 1 ? <FadeBand stops={band} status={status} top={top} bg={bg} shown={shown} /> : null}
      </View>
    );
  }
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

/**
 * One run of a recipe's stops, from its first stop to its last, drawn from `from` (points from the top of the phone)
 * inside its parent: a plain sheet of the page's colour when every stop is as strong, otherwise a gradient.
 */
function Ground({ stops, status, top, from, bg }: { stops: FadeStop[]; status: number; top: number; from: number; bg: string }) {
  const ys = stops.map((stop) => fadeY(stop.y, status, top) - from);
  const height = Math.max(1, ys[ys.length - 1] ?? 1);
  if (stops.every((stop) => stop.a === stops[0].a)) {
    return <View pointerEvents="none" style={[styles.layer, { height, backgroundColor: withAlpha(bg, stops[0].a) }]} />;
  }
  return (
    <LinearGradient
      pointerEvents="none"
      colors={stops.map((stop) => withAlpha(bg, stop.a)) as unknown as readonly [string, string, ...string[]]}
      locations={ys.map((y) => Math.min(1, Math.max(0, y / height))) as unknown as readonly [number, number, ...number[]]}
      style={[styles.layer, { height }]}
    />
  );
}

/** The band: the drawing a page that has moved adds to the resting top, from its first stop down, drawn as far as `shown` says. */
function FadeBand({ stops, status, top, bg, shown }: { stops: FadeStop[]; status: number; top: number; bg: string; shown: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: shown.value }));
  const from = fadeY(stops[0].y, status, top);
  const end = fadeY(stops[stops.length - 1].y, status, top);
  return (
    <Reanimated.View pointerEvents="none" style={[styles.layer, { top: from, height: Math.max(1, end - from) }, style]}>
      <Ground stops={stops} status={status} top={top} from={from} bg={bg} />
    </Reanimated.View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0, right: 0 },
});
