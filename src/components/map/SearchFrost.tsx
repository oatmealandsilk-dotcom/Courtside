import React from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';

import { Glass } from '@/components/ui/Glass';
import { ShadeGradient } from '@/components/ui/ShadeGradient';
import { colors, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** How much of the page's own colour lies over the blurred map: enough to read by, the map's shapes still faintly there. */
const VEIL = { light: '38', dark: '59' } as const;
/** The veil eases into the page at the map's top and foot, so its edges never show as lines. */
const EDGE_TOP = 24;
const EDGE_FOOT = 96;

/**
 * The iPhone's Community map while you search (Dec 28, owner: "make it kinda like Liquid Glass when you search so you
 * can see faint background"): the map stays where it was, softly blurred, under a thin veil of the page's colour.
 * Never faded in: iOS blur under a part-way opacity can turn see-through and stay that way (Glass).
 */
export function SearchFrost() {
  const { dark } = useTheme();
  const ground = colors.bg.slice(0, 7);
  const veil = { backgroundColor: `${ground}${dark ? VEIL.dark : VEIL.light}` };
  return (
    <View pointerEvents="none" style={styles.frost}>
      {Platform.OS === 'ios'
        ? <BlurView intensity={32} tint={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
        : <View style={[StyleSheet.absoluteFill, styles.webBlur]} />}
      <View style={[StyleSheet.absoluteFill, veil]} />
      <ShadeGradient colors={[ground, `${ground}00`]} style={[styles.edge, { top: 0, height: EDGE_TOP }]} />
      <ShadeGradient colors={[`${ground}00`, ground]} style={[styles.edge, { bottom: 0, height: EDGE_FOOT }]} />
    </View>
  );
}

/** One group of results on a faintly see-through panel over the frosted map: Apple's Liquid Glass where the phone has it. Off, a plain holder. */
export function SearchPanel({ on, gap = 0, children }: { on: boolean; gap?: number; children: React.ReactNode }) {
  const { dark } = useTheme();
  // (Its rows run 16 past their holder on both sides, as on the plain page: the panel's own padding takes that up.)
  if (!on) return gap ? <>{children}</> : <View>{children}</View>;
  return <Glass clear light behind radius={22} tint={dark ? colors.surfaceAlt : colors.surface} style={[styles.panel, { borderColor: colors.border }]}><View style={{ gap }}>{children}</View></Glass>;
}

const styles = StyleSheet.create({
  frost: { position: 'absolute', top: 0, bottom: 0, left: -spacing.lg, right: -spacing.lg },
  // The browser's own blur, ignored by engines without it.
  webBlur: { backdropFilter: 'blur(11px)', WebkitBackdropFilter: 'blur(11px)' } as unknown as ViewStyle,
  edge: { position: 'absolute', left: 0, right: 0 },
  panel: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: 2 },
});
