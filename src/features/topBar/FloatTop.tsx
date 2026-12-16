import React from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import Reanimated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

import { colors, withAlpha } from '@/theme';
import { themes, useTheme } from '@/theme/ThemeProvider';
import { TOP_FADE_NOW } from './topFade';

/*
 * The floating top's frost (topFade '7', Dec 15): behind the clock and the round buttons, over the page, never over
 * anything at rest. The page runs up to the top edge of the phone under it, blurred (frosted) rather than covered:
 * strongest behind the clock, falling off evenly to nothing just under the round buttons, with no line, no band and no
 * step anywhere. A little of the page's own colour goes with the blur, mostly behind the clock, so the clock reads over a
 * dark clip (light courts: about 3.5 to 1 for the black clock) or a bright photo (Night, New York: about 3.5 to 1 for the
 * white one, which takes more of the colour).
 *
 * It comes and goes by moving, never by fading (no-fade-glass: nothing here or over it ever changes its opacity): at the
 * page's top it sits just above the title, and it slides down into place as the page scrolls, the title going up into it.
 * A row docked on the buttons' line (Discover's section words) brings its own frosted pill, as the round buttons do, so
 * the frost never has to reach further down for it.
 *
 * An iPhone draws the blur as thin bands, each a little weaker than the one above (a blur on an iPhone cannot be faded
 * out by a mask without a new app build), the tint smoothing what is left of each step; a browser draws a few stacked
 * blurs, each feathered off by a mask, so it is one even fall; Android has no blur without a blur target (see Glass), so
 * there it is the tint alone, a little stronger.
 */

const IOS = Platform.OS === 'ios';
const WEB = Platform.OS === 'web';

/** How far under the round buttons' foot the frost is gone, points. */
export const FROST_GONE_BELOW = 5;
/** How far it keeps clear of the title at the page's top, points. */
const TITLE_CLEAR = 5;
/** How far the frost reaches above the top of the phone (its top edge is never seen). */
const ABOVE = 80;

/** [where, value] pairs, read straight along (points between them on a line). */
type Ramp = readonly (readonly [number, number])[];
function along(ramp: Ramp, y: number): number {
  if (y <= ramp[0][0]) return ramp[0][1];
  for (let i = 1; i < ramp.length; i++) {
    const [y1, v1] = ramp[i];
    if (y <= y1) {
      const [y0, v0] = ramp[i - 1];
      return v0 + ((v1 - v0) * (y - y0)) / Math.max(1e-6, y1 - y0);
    }
  }
  return ramp[ramp.length - 1][1];
}

/**
 * The frost's look, points from the top of the phone with the frost in place: `status` is the status bar's foot, `end`
 * where it is gone. How strong the blur is (its spread, points) and how much of the page's colour is in it.
 */
function blurRamp(status: number, end: number): Ramp {
  const r = end - status;
  return [[status - 18, 10], [status, 7.5], [status + 0.2 * r, 5], [status + 0.4 * r, 3], [status + 0.6 * r, 1.7], [status + 0.8 * r, 0.8], [end, 0]];
}
function tintRamp(status: number, end: number, dark: boolean): Ramp {
  const r = end - status;
  // A dark page needs more of its colour behind the white clock over a bright photo (court lines, sky) than a light
  // one does behind the black clock over a dark clip; both are mostly gone by the round buttons' middle.
  const v = dark ? [0.46, 0.4, 0.25, 0.12, 0.055, 0.022, 0.007] : [0.17, 0.16, 0.115, 0.07, 0.04, 0.018, 0.006];
  return [[status - 30, v[0]], [status - 18, v[1]], [status, v[2]], [status + 0.2 * r, v[3]], [status + 0.4 * r, v[4]], [status + 0.6 * r, v[5]], [status + 0.8 * r, v[6]], [end, 0]];
}

/** An iPhone's blur strength (expo-blur's intensity) per point of spread, for the thin material it uses. */
const INTENSITY_PER_PT = 4;

/**
 * The frost. `status` the status bar's height; `lineBottom` the round buttons' foot; `titleTop` where the title starts
 * at the page's top (the frost ends just above it there); `y` how far down the page is (0 at its top).
 */
export function FloatFrost(props: { status: number; lineBottom: number; titleTop: number; y: SharedValue<number> }) {
  return TOP_FADE_NOW === '7b' ? <EvenFrost {...props} /> : <BandFrost {...props} />;
}

/** '7': the first floating frost, of stacked blur bands (kept, so going back is one line in topFade). */
function BandFrost({ status, lineBottom, titleTop, y }: {
  status: number; lineBottom: number; titleTop: number; y: SharedValue<number>;
}) {
  const { theme, dark } = useTheme();
  const bg = themes[theme]?.bg ?? colors.bg;
  const end = lineBottom + FROST_GONE_BELOW;
  // At the page's top the frost ends just above the title; it moves down with the first points of scroll (the title
  // going up into it), into place once the page has moved as far as it was held up.
  const rest = Math.min(0, titleTop - TITLE_CLEAR - end);
  const move = useAnimatedStyle(() => {
    const at = Math.max(0, y.value);
    return { transform: [{ translateY: rest + Math.min(at, -rest) }] };
  });
  const height = ABOVE + end + 2;
  // Points from the frost's own top (ABOVE above the phone's top), for its parts.
  const local = (v: number) => v + ABOVE;
  const blur = blurRamp(status, end);
  const tint = tintRamp(status, end, dark);
  const tintStops: [number, number][] = [[-ABOVE, tint[0][1]], ...tint.map(([at, v]) => [at, v] as [number, number])];
  // Android has no blur here: a little more of the colour instead.
  const tintK = IOS || WEB ? 1 : 1.35;
  const gradient = (
    <LinearGradient
      pointerEvents="none"
      colors={tintStops.map(([, v]) => withAlpha(bg, Math.min(0.6, v * tintK))) as unknown as readonly [string, string, ...string[]]}
      locations={tintStops.map(([at]) => Math.max(0, Math.min(1, local(at) / height))) as unknown as readonly [number, number, ...number[]]}
      style={StyleSheet.absoluteFill}
    />
  );
  return (
    <Reanimated.View testID="float-frost" pointerEvents="none" style={[styles.layer, { top: -ABOVE, height }, move]}>
      {IOS ? <IosBands blur={blur} status={status} end={end} dark={dark} local={local} /> : null}
      {WEB ? <WebLayers status={status} end={end} local={local} height={height} /> : null}
      {gradient}
    </Reanimated.View>
  );
}

/**
 * An iPhone's frost: thin bands that never overlap, each a touch weaker than the one above it, so no step between two
 * is more than about a fifth of the blur; the strong top as one band. Their strengths never change (nothing is
 * redrawn as the page scrolls): the whole frost only moves.
 */
function IosBands({ blur, status, end, dark, local }: { blur: Ramp; status: number; end: number; dark: boolean; local: (v: number) => number }) {
  const r = end - status;
  const edges = [-ABOVE, status - 18, status - 9, status, ...[0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84].map((f) => status + f * r), end];
  const tint = dark ? 'systemUltraThinMaterialDark' : 'systemUltraThinMaterialLight';
  return (
    <>
      {edges.slice(0, -1).map((top, i) => {
        const bottom = edges[i + 1];
        const mid = i === 0 ? top : (top + bottom) / 2;
        const intensity = Math.max(1, Math.round(along(blur, mid) * INTENSITY_PER_PT * 10) / 10);
        return <BlurView key={i} pointerEvents="none" intensity={intensity} tint={tint} style={[styles.band, { top: local(top), height: bottom - top }]} />;
      })}
    </>
  );
}

/**
 * A browser's frost: four blurs stacked from the top, each feathered off by a mask further up than the one before, so
 * together they fall evenly from strong behind the clock to nothing under the buttons (each blurs what the ones before
 * it left, so behind the clock they add up to about 10 points).
 */
function WebLayers({ status, end, local, height }: { status: number; end: number; local: (v: number) => number; height: number }) {
  const r = end - status;
  const layers: [number, number, number][] = [
    // [blur px, solid to, gone by]
    [1.6, status + 0.5 * r, end],
    [3, status + 0.25 * r, status + 0.62 * r],
    [5, status, status + 0.35 * r],
    [8, status - 18, status + 6],
  ];
  return (
    <>
      {layers.map(([px, solid, gone]) => {
        const mask = `linear-gradient(to bottom, #000 ${local(solid).toFixed(1)}px, transparent ${local(gone).toFixed(1)}px)`;
        const look = { backdropFilter: `blur(${px}px)`, WebkitBackdropFilter: `blur(${px}px)`, maskImage: mask, WebkitMaskImage: mask } as unknown as ViewStyle;
        return <View key={px} pointerEvents="none" style={[styles.band, { top: 0, height }, look]} />;
      })}
    </>
  );
}

/*
 * '7b' (Dec 16): the even frost. What was wrong with '7' on his iPhone, and why this is made the way it is:
 *  - An iPhone's blur (expo-blur: a UIVisualEffectView whose strength is a paused animation, part way done) is one even
 *    strength over its whole box, with a hard edge, and it cannot be feathered without a new app build (a mask view is
 *    not in the app). '7' stacked eleven bands of falling strength, so every band's edge was a step: the map's lines
 *    went sharp, then blurred, in strips. The bands' own grey (the thin material's tint, also part way) stepped too.
 *  - The title faded out only as it went into those bands, so half of it was blurred into a grey smear.
 *  - Eleven blurs, each sampling the moving page behind it, cost every frame of a scroll (the "choppy").
 * So here: one blur only, from above the phone to just over the status bar's foot, and over it one smooth fall of the
 * page's own colour: nearly solid behind the clock (always readable, and the blur's edge, under 96% of the page's
 * colour, is never seen), then down to nothing just under the round buttons, its last points flat so the edge melts.
 * Under the round buttons the page shows through that fall, clear and fading, never blurred in strips. Nothing in it
 * ever changes as the page scrolls (the blur's strength, the colours): the whole frost only moves, as '7''s did.
 * The title is gone before it reaches the frost (Screen, FLOAT_TITLE_FADE_EVEN).
 */
/** The fall of the page's colour from the status bar's foot to where it is gone (0 to 1 there), smootherstep, flat at both ends. */
const EVEN_FALL = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((t) => [t, 1 - t * t * t * (t * (t * 6 - 15) + 10)] as const);
/**
 * How strong the page's colour is behind the clock (down to where the blur ends), and at the status bar's foot. At 90%
 * over the blur's edge, a dark line crossing it still showed where it started (Dec 16 pictures); at 96% it does not.
 */
const EVEN_HIGH = 0.96;
const EVEN_AT_STATUS = 0.86;
/** Where the blur ends, and the colour is still EVEN_HIGH: this far over the status bar's foot. */
const EVEN_BLUR_ABOVE = 14;
/** An iPhone's blur strength (expo-blur intensity), and a browser's (px): one even frost behind the clock. */
const EVEN_INTENSITY = 45;
const EVEN_WEB_PX = 10;

function EvenFrost({ status, lineBottom, titleTop, y }: { status: number; lineBottom: number; titleTop: number; y: SharedValue<number> }) {
  const { theme, dark } = useTheme();
  const bg = themes[theme]?.bg ?? colors.bg;
  const end = lineBottom + FROST_GONE_BELOW;
  // At the page's top the frost ends just above the title, and slides down into place with the first points of scroll
  // (as '7''s): only a transform, on the animation thread.
  const rest = Math.min(0, titleTop - TITLE_CLEAR - end);
  const move = useAnimatedStyle(() => {
    const at = Math.max(0, y.value);
    return { transform: [{ translateY: rest + Math.min(at, -rest) }] };
  });
  const height = ABOVE + end + 2;
  const local = (v: number) => v + ABOVE;
  const blurBottom = status - EVEN_BLUR_ABOVE;
  const stops: [number, number][] = [
    [-ABOVE, EVEN_HIGH],
    [blurBottom, EVEN_HIGH],
    ...EVEN_FALL.map(([t, k]) => [status + t * (end - status), EVEN_AT_STATUS * k] as [number, number]),
  ];
  const gradient = (
    <LinearGradient
      pointerEvents="none"
      colors={stops.map(([, a]) => withAlpha(bg, a)) as unknown as readonly [string, string, ...string[]]}
      locations={stops.map(([at]) => Math.max(0, Math.min(1, local(at) / height))) as unknown as readonly [number, number, ...number[]]}
      style={StyleSheet.absoluteFill}
    />
  );
  const blurBox = { top: 0, height: local(blurBottom) };
  const webBlur = { backdropFilter: `blur(${EVEN_WEB_PX}px)`, WebkitBackdropFilter: `blur(${EVEN_WEB_PX}px)` } as unknown as ViewStyle;
  return (
    <Reanimated.View testID="float-frost" pointerEvents="none" style={[styles.layer, { top: -ABOVE, height }, move]}>
      {IOS ? <BlurView pointerEvents="none" intensity={EVEN_INTENSITY} tint={dark ? 'dark' : 'light'} style={[styles.band, blurBox]} /> : null}
      {WEB ? <View pointerEvents="none" style={[styles.band, blurBox, webBlur]} /> : null}
      {gradient}
    </Reanimated.View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, right: 0 },
  band: { position: 'absolute', left: 0, right: 0 },
});
