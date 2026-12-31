import { LinearGradient } from 'expo-linear-gradient';
import { isAppleMobileBrowser } from '@/lib/browserDevice';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { colors, pageIsDark } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** Phones draw an SVG radial gradient's rx/ry as an oval; browsers draw a circle, so there the oval is a transform. */
const oval = (cx: number, cy: number, rx: number, ry: number) => (Platform.OS === 'web'
  ? { cx: 0, cy: 0, r: 1, gradientTransform: `translate(${cx} ${cy}) scale(${rx} ${ry})` }
  : { cx, cy, rx, ry });

/** How far down the page the glow reaches before it is gone. */
const HEIGHT = 300;

/**
 * The soft green and peach of sign-up (Dec 25, owner: "Keep some of the gradient though"), as light falling on the top of the
 * page: gone before the answers start, so what is read and tapped sits on the plain page. Light pages only.
 */
export function AskGlow({ strength = 1 }: { /** Times as strong: a page that is mostly this light (the first day's, Groups') takes a little more of it than a question does. */ strength?: number }) {
  const { theme } = useTheme();
  if (pageIsDark()) return null;
  // The theme's name is in the ids: iOS keeps a gradient by id and would not repaint one whose colours changed.
  const id = theme.replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View pointerEvents="none" style={styles.top}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={`ask-green-${id}`} {...oval(92, -6, 88, 100)} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors.brand} stopOpacity={0.17 * strength} />
            <Stop offset="0.5" stopColor={colors.brand} stopOpacity={0.055 * strength} />
            <Stop offset="1" stopColor={colors.brand} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`ask-peach-${id}`} {...oval(0, -6, 74, 84)} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors.clay} stopOpacity={0.2 * strength} />
            <Stop offset="0.5" stopColor={colors.clay} stopOpacity={0.065 * strength} />
            <Stop offset="1" stopColor={colors.clay} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#ask-peach-${id})`} />
        <Rect x="0" y="0" width="100" height="100" fill={`url(#ask-green-${id})`} />
      </Svg>
      {/* An iPhone's browser has the plain page's colour behind its clock: the light starts from that, not at a line. */}
      {isAppleMobileBrowser() ? <LinearGradient colors={[colors.bg, `${colors.bg}00`]} style={styles.start} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ top: { position: 'absolute', top: 0, left: 0, right: 0, height: HEIGHT }, start: { position: 'absolute', top: 0, left: 0, right: 0, height: 72 } });
