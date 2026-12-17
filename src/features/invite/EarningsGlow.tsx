import React, { useId } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { colors, pageIsDark, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * The light behind "Your earnings" on the page (look A; Dec 17, owner: "a no
 * card is good, add tiny graident"): one soft pool of the court's light tint
 * (brandDim: pale green on Clean, pale blue in Melbourne, blush in Paris, dim
 * green on Night), strongest behind the figure and gone to nothing before
 * every side, so it has no edge and never reads as a box. Nothing to press,
 * nothing to read.
 */
// The tint itself at the pool's middle on a light page; a little under it on a dark one, where it is the lighter colour.
const PEAK = { light: 1, dark: 0.75 } as const;

/**
 * An oval pool. Phones draw an SVG radial gradient's rx/ry as an oval; browsers ignore rx/ry and draw a
 * circle, so on the web the same oval is drawn with a gradientTransform (as the Wash does).
 */
const oval = (cx: number, cy: number, rx: number, ry: number) => (Platform.OS === 'web'
  ? { cx: 0, cy: 0, r: 1, gradientTransform: `translate(${cx} ${cy}) scale(${rx} ${ry})` }
  : { cx, cy, rx, ry });

export function EarningsGlow() {
  const { theme } = useTheme();
  // The court's name is in the gradient's id: iOS keeps a gradient by its id and would not repaint a new court's.
  const id = `earn${useId().replace(/[^a-zA-Z0-9]/g, '')}${theme.replace(/-/g, '')}`;
  const peak = pageIsDark() ? PEAK.dark : PEAK.light;
  const tint = colors.brandDim;
  return (
    <View pointerEvents="none" style={styles.wrap}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          {/* Behind the figure; nothing by the top (cy = ry), the left, the right and three quarters of the way down. */}
          <RadialGradient id={id} {...oval(34, 38, 44, 38)} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={tint} stopOpacity={peak} />
            <Stop offset="0.3" stopColor={tint} stopOpacity={peak * 0.85} />
            <Stop offset="0.55" stopColor={tint} stopOpacity={peak * 0.5} />
            <Stop offset="0.78" stopColor={tint} stopOpacity={peak * 0.18} />
            <Stop offset="1" stopColor={tint} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  // Out to the sheet's sides (its padding and the block's own) and down into the gap before Rewards, so the pool
  // has room to fade; its top is the block's own, so nothing of it reaches the sheet's header.
  wrap: { position: 'absolute', top: 0, left: -(spacing.lg + spacing.xs), right: -(spacing.lg + spacing.xs), bottom: -spacing.lg },
});
