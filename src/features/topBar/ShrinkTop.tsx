import React, { createContext, useContext, useState } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import Reanimated, { runOnJS, useAnimatedProps, useAnimatedReaction, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

import { withAlpha } from '@/theme';
import { themes, useTheme } from '@/theme/ThemeProvider';

/*
 * The slim line (topFade '8'; Screen draws it on the four tabs, on a phone).
 *
 * At the top of a page it is today's top exactly, with nothing under it: no band, no hairline, no veil. As the page
 * scrolls, point for point with the finger, the title shrinks from its 30-point size into one slim line right under the
 * clock and the page's buttons rise into the line with it (same icons, same order, same places across); Profile's
 * @handle goes up with the page; Feed's words follow, a size smaller, just under the line, with the green line. The top
 * shrinks exactly as far as the page has moved, so the page's first row stays right under it the whole way.
 *
 * Only once the page runs on under the slim line does a short frost come in behind it (ShrinkFrost): the page blurred,
 * with a soft tint of the page's own colour so the clock and the line read over a dark clip, strongest behind the clock
 * and gone 20 points under the line. Nothing in here ever fades a view that holds blur or glass (Oct 17): the blur comes
 * in by its own strength on an iPhone, the tint is a plain gradient beside it.
 */

const WEB = Platform.OS === 'web';
const IOS = Platform.OS === 'ios';

/** The slim line: this tall, right under the clock (a 44-point row, so every button in it keeps its 44 to aim at). */
export const LINE = 44;
/** The title's size in the line (the 30-point title scaled down, never re-laid out). */
export const SLIM_TITLE = 17;
/** Feed's words in the line's row: 16 points at the top of the page, this at the slim line. */
export const SLIM_WORD_SCALE = 14 / 16;
/** Above Feed's words, under the line; and from the words' foot to the green line, once slim. */
export const ROW_GAP_TOP = 4;
export const ROW_GAP_LINE = 8;
/** How far under the slim top the frost runs out (to nothing). */
export const RAMP = 20;
/** Points of page running under the slim top over which the frost comes in. */
export const FROST_IN = 12;

/**
 * What Feed's words need of the slim line (Screen hands it to the row drawn in the top, its `fadeRow`): how far into the
 * change the top is (`p`, 0 at the page's top, 1 slim), and how far each word drops inside the row as it shrinks
 * (`drop`, points at 1) so the row ends compact, the words close over the green line.
 */
export interface ShrinkRow { p: SharedValue<number>; drop: number; scale: number }
export const ShrinkRowContext = createContext<ShrinkRow | null>(null);
export function useShrinkRow(): ShrinkRow | null {
  return useContext(ShrinkRowContext);
}

/** Feed's words, shrinking with the top (none outside the slim line). */
export function useShrinkWordStyle() {
  const row = useShrinkRow();
  const p = row?.p;
  const drop = row?.drop ?? 0;
  const scale = row?.scale ?? 1;
  return useAnimatedStyle(() => {
    if (!p) return {};
    const v = Math.max(0, Math.min(1, p.value));
    return { transform: [{ translateY: drop * v }, { scale: 1 + (scale - 1) * v }] };
  });
}

/**
 * The page colour's tint over the frost, [points from the top of the phone, opacity]: strongest behind the clock, enough
 * all the way down the slim top that the line's words read over a night clip, then gone 20 points under it on a soft
 * curve (no step where it ends). `status` the clock's foot, `foot` the slim top's foot. A dark page (Night, New York)
 * and a phone with no blur (Android) lean on it a little more.
 */
export function tintStops(status: number, foot: number, more: number): [number, number][] {
  const mid = status + LINE / 2;
  const a = (v: number) => Math.min(0.92, v + more);
  const stops: [number, number][] = [[0, a(0.66)], [status, a(0.6)], [mid, a(0.55)]];
  // From 8 points above the foot to 20 under it, eased at both ends (no line where it starts or ends).
  const from = foot - 8;
  const to = foot + RAMP;
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    const eased = t * t * (3 - 2 * t);
    stops.push([from + (to - from) * t, i === 7 ? 0 : a(0.5) * (1 - eased)]);
  }
  return stops;
}

/**
 * The browser's frost: three blurs, each fading out on a feathered mask a little lower than the one before, so the page
 * is frosted all the way down the slim top (nothing under its words or buttons can be read) and goes from frosted to
 * sharp over the 20 points under it, with no line. [blur px, solid to (points under the slim top's foot), gone by].
 */
const WEB_BLURS = [[10, -4, 10], [5, 3, 15], [2, 9, 20]] as const;

/**
 * An iPhone's frost (a blur there cannot be feathered): one blur from the top of the phone down the whole slim top, then
 * thin bands of falling strength under it, side by side (never stacked), so each step from one to the next is small and
 * sits under the tint. [ends at (points under the slim top's foot), strength]; each band starts where the one before ends.
 */
const IOS_BANDS = [[1, 34], [6, 22], [11, 12], [16, 5]] as const;

const AnimatedBlur = Reanimated.createAnimatedComponent(BlurView);

function IosBand({ u, top, height, strength, dark }: { u: SharedValue<number>; top: number; height: number; strength: number; dark: boolean }) {
  const props = useAnimatedProps(() => ({ intensity: strength * Math.max(0, Math.min(1, u.value)) }));
  // (The thinnest material: the page-coloured tint beside it does the rest, so the two never add up to a band.)
  return <AnimatedBlur pointerEvents="none" animatedProps={props} tint={dark ? 'systemUltraThinMaterialDark' : 'systemUltraThinMaterialLight'} style={[styles.abs, { top, height }]} />;
}

function WebBlur({ u, px, solidTo, goneBy }: { u: SharedValue<number>; px: number; solidTo: number; goneBy: number }) {
  // (A browser's blur has no glass to break: it may fade itself.)
  const shown = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, u.value)) }));
  const mask = `linear-gradient(to bottom, #000 0px, #000 ${Math.max(0, solidTo)}px, transparent ${Math.max(solidTo + 1, goneBy)}px)`;
  const look = { backdropFilter: `blur(${px}px)`, WebkitBackdropFilter: `blur(${px}px)`, maskImage: mask, WebkitMaskImage: mask } as unknown as ViewStyle;
  return <Reanimated.View pointerEvents="none" style={[styles.abs, { top: 0, height: goneBy }, look, shown]} />;
}

/**
 * Behind the slim top, over the page: the blur and the page-coloured tint, there as far as the page runs under the top
 * (`u`, 0 to 1). `status` the clock's foot, `foot` the slim top's foot.
 * `lift`: how far below its slim place the top still is (a swipe from a section at its top to one further down), so the
 * frost follows the top's foot down; it reaches up past the phone's top by `reach` to stay over the clock as it does.
 */
export function ShrinkFrost({ u, lift, reach, status, foot }: {
  u: SharedValue<number>; lift: SharedValue<number>; reach: number; status: number; foot: number;
}) {
  const { theme, dark } = useTheme();
  const bg = themes[theme]?.bg ?? themes.clean.bg;
  // On an iPhone the blur is there only while the page is under the top: nothing drawn (and nothing to pay for) at rest.
  const [blurOn, setBlurOn] = useState(false);
  useAnimatedReaction(() => u.value > 0.001, (on, was) => { if (on !== was) runOnJS(setBlurOn)(on); }, [u]);
  const follow = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));
  const tintShown = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, u.value)) }));
  const more = (dark ? 0.08 : 0) + (!IOS && !WEB ? 0.1 : 0);
  const stops = tintStops(status, foot, more).map(([y, a]) => [y + reach, a] as [number, number]);
  const height = foot + RAMP + reach;
  const colors = stops.map(([, a]) => withAlpha(bg, a));
  const locations = stops.map(([y]) => Math.max(0, Math.min(1, y / height)));
  // (Held from the top down to `reach` above the phone: the tint's first stop repeated there.)
  colors.unshift(colors[0]);
  locations.unshift(0);
  return (
    <Reanimated.View testID="shrink-frost" pointerEvents="none" style={[styles.abs, { top: -reach, height }, follow]}>
      {IOS && blurOn ? IOS_BANDS.map(([end, strength], i) => {
        const top = i === 0 ? 0 : foot + IOS_BANDS[i - 1][0] + reach;
        return <IosBand key={strength} u={u} top={top} height={foot + end + reach - top} strength={strength} dark={dark} />;
      }) : null}
      {WEB ? WEB_BLURS.map(([px, solid, gone]) => <WebBlur key={px} u={u} px={px} solidTo={foot + solid + reach} goneBy={foot + gone + reach} />) : null}
      <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, tintShown]}>
        <LinearGradient
          pointerEvents="none"
          colors={colors as unknown as readonly [string, string, ...string[]]}
          locations={locations as unknown as readonly [number, number, ...number[]]}
          style={StyleSheet.absoluteFill}
        />
      </Reanimated.View>
    </Reanimated.View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0, right: 0 },
});
