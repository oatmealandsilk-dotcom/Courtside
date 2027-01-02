import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Platform, StyleSheet, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, State } from 'react-native-gesture-handler';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** As the phone's own pages move: quick away, long to settle. */
const RUN = { duration: 420, easing: Easing.bezier(0.2, 0.8, 0.2, 1) };
/** Let go past this share of the width, or flicked this fast (points a second), and the page goes back. */
const COMMIT_AT = 0.35;
/** How far a finger goes before the drag is the page's (as PageSwipeBack). */
const SLOP = 12;
const FLICK = 450;

type Way = { /** The page's own way back, for a swipe; none and the page stays put. */ onBack: (back: (() => void) | undefined) => void; /** The page is still arriving, so its words come with it rather than after it. */ arriving: () => boolean };
const Slide = createContext<Way | null>(null);

/** A page inside tells the slide how it goes back. */
export function useSlideBack(back: (() => void) | undefined) {
  const slide = useContext(Slide);
  useEffect(() => { slide?.onBack(back); });
}
export const useSlideArriving = () => useContext(Slide)?.arriving() ?? false;

/**
 * A page of the first day over the one it was opened from: in from the right, and back out the same way with the arrow, or
 * under a finger dragged to the right from anywhere on it. The page below stays as it was (owner, Dec 31: "Animation to go
 * back isn't good": it was swapped at once, and a swipe did nothing). `x`: how far off it is, for the page below to move with.
 */
export function SlideOver({ open, x, children }: { open: boolean; x: SharedValue<number>; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const [here, setHere] = useState(open);
  // On its way in, from the very first drawing of what is on it.
  const fresh = useRef(true);
  if (open && !here) { fresh.current = true; setHere(true); }
  const last = useRef<React.ReactNode>(null);
  if (open) last.current = children;

  const isOpen = useRef(open);
  isOpen.current = open;
  const gone = useCallback(() => { if (!isOpen.current) { last.current = null; setHere(false); } }, []);
  useEffect(() => {
    if (!here) return;
    if (still) { x.value = open ? 0 : 1; if (!open) gone(); return; }
    x.value = withTiming(open ? 0 : 1, RUN, (done) => { 'worklet'; if (done && !open) runOnJS(gone)(); });
  }, [open, here, still, x, gone]);

  const back = useRef<(() => void) | undefined>(undefined);
  const can = useSharedValue(false);
  useEffect(() => {
    if (!here) return undefined;
    const t = setTimeout(() => { fresh.current = false; }, RUN.duration);
    return () => clearTimeout(t);
  }, [here]);
  const way = useMemo<Way>(() => ({ onBack: (to) => { back.current = to; can.value = !!to; }, arriving: () => fresh.current }), [can]);

  const goBack = useCallback(() => {
    back.current?.();
    // A step back inside the page, and not off it: it comes back into place.
    setTimeout(() => { if (isOpen.current) x.value = withTiming(0, RUN); }, 60);
  }, [x]);
  // Taken by hand and measured from where the finger went down, as PageSwipeBack does: with Gesture Handler's own offsets a
  // swipe that began on a photo did not go back on a simulated iPhone (Dec 31). On a view that stays still, so the page
  // moving under the finger changes nothing it reads.
  const sx = useSharedValue(0);
  const sy = useSharedValue(0);
  const pan = useMemo(() => {
    const hush = () => Keyboard.dismiss();
    return Gesture.Pan().enabled(Platform.OS === 'ios').manualActivation(true)
      .onTouchesDown((e, state) => {
        'worklet';
        if (e.state === State.ACTIVE) return;
        if (e.numberOfTouches > 1) { state.fail(); return; }
        const t = e.changedTouches[0];
        if (!t) return;
        sx.value = t.absoluteX;
        sy.value = t.absoluteY;
      })
      .onTouchesMove((e, state) => {
        'worklet';
        if (e.state === State.ACTIVE) return;
        const t = e.allTouches[0];
        if (!t) return;
        const dx = t.absoluteX - sx.value;
        const dy = Math.abs(t.absoluteY - sy.value);
        if (dx > SLOP && dx > dy * 1.4) { if (can.value) state.activate(); else state.fail(); }
        else if (dy > SLOP || dx < -SLOP) state.fail();
      })
      .onStart(() => { 'worklet'; runOnJS(hush)(); })
      .onUpdate((e) => { 'worklet'; x.value = Math.min(1, Math.max(0, (e.absoluteX - sx.value) / width)); })
      .onEnd((e, ok) => {
        'worklet';
        const went = e.absoluteX - sx.value;
        if (ok && (went > width * COMMIT_AT || (e.velocityX > FLICK && went > 30))) runOnJS(goBack)();
        else x.value = withTiming(0, RUN);
      });
  }, [can, goBack, sx, sy, width, x]);
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * width }] }));
  if (!here) return null;
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} pointerEvents={open ? 'auto' : 'none'} accessibilityViewIsModal style={StyleSheet.absoluteFill}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.page, moved]}>
          <Slide.Provider value={way}>{open ? children : last.current}</Slide.Provider>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

/** The page below: a little to the left and a little darker while another is over it, as the phone's own pages are. */
export function SlideUnder({ x, away, children }: { x: SharedValue<number>; /** Something is over it: not read aloud, not tapped. */ away: boolean; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  const { width } = useWindowDimensions();
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: -0.28 * width * (1 - x.value) }] }));
  const shade = useAnimatedStyle(() => ({ opacity: 0.16 * (1 - x.value) }));
  return (
    <Animated.View pointerEvents={away ? 'none' : 'auto'} accessibilityElementsHidden={away} importantForAccessibility={away ? 'no-hide-descendants' : 'auto'} aria-hidden={away} style={[styles.fill, moved]}>
      {children}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shade as ViewStyle, shade]} />
    </Animated.View>
  );
}

const styleDefinitions = StyleSheet.create({
  fill: { flex: 1 },
  page: { backgroundColor: colors.bg, boxShadow: '-6px 0px 24px rgba(0, 0, 0, 0.12)' },
  shade: { backgroundColor: '#000000' },
});
