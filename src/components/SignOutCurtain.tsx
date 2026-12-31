import React, { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, interpolateColor, runOnJS, runOnUI, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/theme/ThemeProvider';
import { colors } from '@/theme';

let trigger: ((go: () => void, first?: () => void) => void) | null = null;

/** How long the curtain, while down, takes to glide to the next page's colour (it holds 260 ms before lifting). */
const GLIDE_MS = 240;

/**
 * Logging out, switching or adding an account without a cut: the whole app
 * settles into the page colour, the change happens behind it, and the
 * curtain lifts onto the sign-in page. Without the curtain mounted it just goes.
 * `first`: what can't wait for it to come down, done as it begins to (Log out: actions.loginOff).
 */
export function leaveGently(go: () => void, first?: () => void) {
  if (trigger) trigger(go, first);
  else go();
}

/** Rendered once, above everything, by the root layout. */
export function SignOutCurtainHost() {
  useTheme();
  const shade = useSharedValue(0);
  const busy = useRef(false);
  // The page colour it came down in, gliding to the next page's when that changes under it (the account left had a
  // court of its own, or the signed-out look): it took the new colour in one frame, a flash over the whole screen
  // (sweep Dec 15). Not down, it simply takes the new colour.
  const from = useSharedValue(colors.bg);
  const to = useSharedValue(colors.bg);
  const glide = useSharedValue(1);
  const bg = colors.bg;
  const lastBg = useRef(bg);
  useEffect(() => {
    if (lastBg.current === bg) return;
    lastBg.current = bg;
    runOnUI((next: string, down: boolean) => {
      'worklet';
      // From the colour on show now, a glide part way included.
      from.value = down ? interpolateColor(glide.value, [0, 1], [from.value, to.value]) : next;
      to.value = next;
      glide.value = down ? 0 : 1;
      if (down) glide.value = withTiming(1, { duration: GLIDE_MS, easing: Easing.inOut(Easing.quad) });
    })(bg, busy.current);
  }, [bg, from, to, glide]);
  useEffect(() => {
    const release = () => { busy.current = false; };
    const run = (go: () => void) => {
      go();
      // A moment for the next page to draw under the curtain, then it lifts.
      setTimeout(() => {
        shade.value = withTiming(0, { duration: 380, easing: Easing.out(Easing.cubic) }, () => runOnJS(release)());
      }, 260);
    };
    trigger = (go, first) => {
      if (busy.current) return;
      busy.current = true;
      first?.();
      shade.value = withTiming(1, { duration: 240, easing: Easing.in(Easing.quad) }, (done) => { if (done) runOnJS(run)(go); });
    };
    return () => { trigger = null; };
  }, [shade]);
  const style = useAnimatedStyle(() => ({ opacity: shade.value, backgroundColor: interpolateColor(glide.value, [0, 1], [from.value, to.value]) }));
  return <Animated.View pointerEvents="none" style={[styles.curtain, style]} />;
}

const styles = StyleSheet.create({
  curtain: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9999, elevation: 9999 },
});
