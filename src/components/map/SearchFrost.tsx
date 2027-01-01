import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import Reanimated, { runOnJS, useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { ShadeGradient } from '@/components/ui/ShadeGradient';
import { colors, spacing } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * How much of the page's own colour lies over the blurred map. The results are read straight off it (Jan 1: one calm list,
 * no boxes over it), so it is most of the way to the page, with the map's shapes still faintly there.
 */
const VEIL = { light: 'D6', dark: 'D1' } as const;
/** The veil eases into the page at the map's top and foot, so its edges never show as lines. */
const EDGE_TOP = 24;
const EDGE_FOOT = 96;
const BLUR = 32;
const IN_MS = 240;
const OUT_MS = 200;

const MovingBlur = Reanimated.createAnimatedComponent(BlurView);

/**
 * The iPhone's Community map while you search (Dec 28, owner: "make it kinda like Liquid Glass when you search so you
 * can see faint background"): the map stays where it was, softly blurred, under a veil of the page's colour. It comes up as
 * the box is tapped and clears as the search is cancelled (Jan 1, owner: "And smoother"); it used to be there, and gone,
 * from one frame to the next. Only the veil fades: iOS blur under a part-way opacity can turn see-through and stay that way
 * (Glass), so the blur itself goes from none to full instead.
 */
export function SearchFrost({ on }: { on: boolean }) {
  const { dark } = useTheme();
  const [up, setUp] = useState(on);
  // Landed: its look is said plainly as well, for an iPhone that drops a settled animation's values on a later draw (Fold).
  const [rested, setRested] = useState(false);
  const shown = useSharedValue(0);
  useEffect(() => {
    if (on) {
      setUp(true);
      shown.value = withTiming(1, { duration: IN_MS, easing: EASE_OUT }, (done) => { 'worklet'; if (done) runOnJS(setRested)(true); });
    } else {
      setRested(false);
      shown.value = withTiming(0, { duration: OUT_MS, easing: EASE_OUT }, (done) => { 'worklet'; if (done) runOnJS(setUp)(false); });
    }
  }, [on, shown]);
  const veilLook = useAnimatedStyle(() => ({ opacity: shown.value }));
  const blurLook = useAnimatedProps(() => ({ intensity: BLUR * shown.value }));
  if (!up && !on) return null;
  const ground = colors.bg.slice(0, 7);
  return (
    <View pointerEvents="none" style={styles.frost}>
      {Platform.OS === 'ios' ? <MovingBlur intensity={rested ? BLUR : 0} animatedProps={blurLook} tint={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} /> : null}
      <Reanimated.View style={[StyleSheet.absoluteFill, Platform.OS === 'web' && styles.webBlur, veilLook, rested && styles.whole]}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: `${ground}${dark ? VEIL.dark : VEIL.light}` }]} />
        <ShadeGradient colors={[ground, `${ground}00`]} style={[styles.edge, { top: 0, height: EDGE_TOP }]} />
        <ShadeGradient colors={[`${ground}00`, ground]} style={[styles.edge, { bottom: 0, height: EDGE_FOOT }]} />
      </Reanimated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  frost: { position: 'absolute', top: 0, bottom: 0, left: -spacing.lg, right: -spacing.lg },
  // The browser's own blur, ignored by engines without it.
  webBlur: { backdropFilter: 'blur(11px)', WebkitBackdropFilter: 'blur(11px)' } as unknown as ViewStyle,
  whole: { opacity: 1 },
  edge: { position: 'absolute', left: 0, right: 0 },
});
