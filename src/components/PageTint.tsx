import React, { useEffect, useId, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTheme, type ThemeName } from '@/theme/ThemeProvider';

/*
 * The tint at the top of a page (PAGE_TINT in theme/look.ts). Its level is YouTube's, measured off the owner's screenshot
 * (Dec 31, 2026): about 14% of the colour in the top left corner, half of that at the middle of the top edge and at 30% of
 * the way down, nothing left by 64%. The colours are CourtSide's: green in the corner, a breath of peach across from it.
 */
type Tint = readonly [r: number, g: number, b: number, alpha: number];
const GREEN: Tint = [46, 140, 84, 0.15];
const PEACH: Tint = [217, 138, 91, 0.08];
const TINTS: Record<ThemeName, readonly [corner: Tint, across: Tint]> = {
  default: [GREEN, PEACH],
  clean: [GREEN, PEACH],
  night: [[111, 180, 131, 0.13], [201, 138, 106, 0.06]],
  ao: [[30, 122, 196, 0.15], [52, 190, 205, 0.08]],
  'roland-garros': [[198, 116, 67, 0.16], [240, 190, 60, 0.08]],
  wimbledon: [[78, 138, 74, 0.15], [79, 38, 131, 0.06]],
  'us-open': [[208, 138, 94, 0.15], [245, 212, 96, 0.07]],
};
/** How much of the page's height the tint runs down. */
const REACH = '64%';
/** From full to nothing on a cosine, so it shows no line where it stops. */
const FALL = Array.from({ length: 13 }, (_, i) => ({ at: i / 12, a: 0.5 + 0.5 * Math.cos((Math.PI * i) / 12) }));
/** An oval: phones draw rx/ry as one, browsers draw a circle, so the web gets the same oval by a transform. */
const oval = (cx: number, cy: number, rx: number, ry: number) => (Platform.OS === 'web'
  ? { cx: 0, cy: 0, r: 1, gradientTransform: `translate(${cx} ${cy}) scale(${rx} ${ry})` }
  : { cx, cy, rx, ry });
const rgb = (t: Tint) => `rgb(${t[0]}, ${t[1]}, ${t[2]})`;

/** The page's colour under the tint near the top of a page, on average across it: for an edge that eases into the page there. */
export function tintedGround(ground: string, theme: ThemeName): string {
  const [r, g, b, a] = (TINTS[theme] ?? TINTS.clean)[0];
  const n = parseInt(ground.slice(1, 7), 16);
  const mix = (from: number, to: number) => Math.round(from + (to - from) * a * 0.5);
  return `#${[mix(n >> 16, r), mix((n >> 8) & 255, g), mix(n & 255, b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export const PageTint = React.memo(function PageTint({ theme: given }: { theme?: ThemeName }) {
  const { theme: current } = useTheme();
  const theme = given ?? current;
  const [corner, across] = TINTS[theme] ?? TINTS.clean;
  // An iPhone keeps a gradient by its id: two courts never share one.
  const id = `${useId().replace(/[^a-zA-Z0-9]/g, '')}${theme.replace(/-/g, '')}`;
  return (
    <View pointerEvents="none" style={styles.wrap}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={`c${id}`} {...oval(0, 0, 100, 100)} gradientUnits="userSpaceOnUse">
            {FALL.map((s) => <Stop key={s.at} offset={s.at} stopColor={rgb(corner)} stopOpacity={s.a * corner[3]} />)}
          </RadialGradient>
          <RadialGradient id={`a${id}`} {...oval(100, 0, 80, 55)} gradientUnits="userSpaceOnUse">
            {FALL.map((s) => <Stop key={s.at} offset={s.at} stopColor={rgb(across)} stopOpacity={s.a * across[3]} />)}
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#c${id})`} />
        <Rect x="0" y="0" width="100" height="100" fill={`url(#a${id})`} />
      </Svg>
    </View>
  );
});

/**
 * In a browser: keeps the tint moving with whatever scrolls the page (the page itself, or the section on show), by one
 * transform put straight on its layer, with nothing drawn again. `strip`: the pull strip above the page's top.
 */
export function useTintScroll(on: boolean, strip: number) {
  const layer = useRef<View>(null);
  useEffect(() => {
    if (!on || Platform.OS !== 'web') return undefined;
    const el = layer.current as unknown as HTMLElement | null;
    const page = el?.parentElement;
    if (!el || !page) return undefined;
    const moved = (e: Event) => {
      const t = e.target as HTMLElement;
      // Only the page's own scroller: not a row that goes sideways, nor a small box inside it.
      if (!t.clientHeight || t.scrollHeight <= t.clientHeight + 1 || t.clientHeight < page.clientHeight / 2) return;
      el.style.transform = `translateY(${-Math.max(0, t.scrollTop - strip)}px)`;
    };
    page.addEventListener('scroll', moved, { capture: true, passive: true });
    return () => page.removeEventListener('scroll', moved, { capture: true });
  }, [on, strip]);
  return layer;
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, height: REACH },
});
