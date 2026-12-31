import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, BackHandler, Platform, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Reanimated, { Easing, ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { FullWindowOverlay } from 'react-native-screens';

import { Avatar } from '@/components/ui';
import { clearPhotoZoom, closePhotoZoom, photoZoomState, subscribePhotoZoom, type PhotoZoom } from '@/features/profile/photoZoom';
import { useWindowBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { useStandsAside } from '@/lib/modalOpen';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors } from '@/theme';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';

/**
 * The profile picture, held (features/profile/photoZoom; Dec 17, owner: "if you hold it it shuold zoom in"): a big
 * round copy of it in the middle of the screen over the theme's own dim, grown out of the small picture's spot on a
 * quick spring. It stays once the finger lifts (Dec 30, as on Instagram); a tap anywhere shrinks it back there and it goes.
 *
 * Drawn once, at the app's root, above every page: on an iPhone on the window's own overlay (as the toasts and "are
 * you sure?" are), so it covers the tab bar and any sheet; on Android and the website in the app's own layer, last, so
 * the finger that is holding the picture keeps holding it (a Modal is a window of its own on Android, and could take
 * the finger away). On a computer it covers the sidebar too.
 *
 * Only this layer's own dim and photo move. It is never a parent of the tab bar's glass or any blur (Oct 17).
 */

/** How much of the screen the big picture takes: about four fifths of a phone's width; on a computer, no bigger than this. */
const SHARE_OF_WIDTH = 0.78;
const SHARE_OF_HEIGHT = 0.62;
const MAX_SIDE = 440;

// Timed by hand, so Reduce Motion is honoured here (a fade instead of the grow), not by Reanimated skipping it.
const NEVER = ReduceMotion.Never;
/** Out of the small picture: quick, with only the faintest settle at the end. */
const GROW = { damping: 26, stiffness: 300, mass: 0.9, reduceMotion: NEVER } as const;
/** Back to it: a little quicker than it came, and no settle, so it lands exactly on the small one. */
const SHRINK = { duration: 190, easing: Easing.out(Easing.cubic), reduceMotion: NEVER } as const;
const DIM_IN = { duration: 180, easing: Easing.out(Easing.quad), reduceMotion: NEVER } as const;
const DIM_OUT = { duration: 170, easing: Easing.in(Easing.quad), reduceMotion: NEVER } as const;
/** In case a browser tab in the background never finishes the shrink: the layer goes anyway, this long after. */
const GONE_BY_MS = 600;

export function PhotoZoomHost() {
  const { zoom, closing } = useSyncExternalStore(subscribePhotoZoom, photoZoomState, photoZoomState);
  if (!zoom) return null;
  // One layer per opening, so each grows from its own start.
  return <ZoomLayer key={zoom.id} zoom={zoom} closing={closing} />;
}

function ZoomLayer({ zoom, closing }: { zoom: PhotoZoom; closing: boolean }) {
  useTheme();
  const styles = useThemedStyles(styleDefinitions);
  const reduce = useReducedMotion();
  const screen = useWindowDimensions();
  // The layer's own size and where it starts in the window (both the window itself, but for an app layer that does not start at its top).
  const [box, setBox] = useState({ x: 0, y: 0, w: screen.width, h: screen.height });
  const layerRef = useRef<View>(null);
  const photoRef = useRef<View>(null);

  const side = Math.round(Math.min(box.w * SHARE_OF_WIDTH, box.h * SHARE_OF_HEIGHT, MAX_SIDE));
  const left = (box.w - side) / 2;
  const top = (box.h - side) / 2;
  // From the middle of the screen to the middle of the small picture, and how much smaller that one is.
  const dx = zoom.from.x - box.x + zoom.from.width / 2 - box.w / 2;
  const dy = zoom.from.y - box.y + zoom.from.height / 2 - box.h / 2;
  const small = side > 0 ? zoom.from.width / side : 1;

  // 0 at the small picture, 1 in the middle; Reduce Motion keeps it in the middle and fades it instead.
  const grow = useSharedValue(reduce ? 1 : 0);
  const shown = useSharedValue(reduce ? 0 : 1);
  const dim = useSharedValue(0);

  // In: felt as well as seen, the one light tap.
  useEffect(() => {
    haptics.tap();
    dim.value = withTiming(1, DIM_IN);
    if (reduce) shown.value = withTiming(1, DIM_IN);
    else grow.value = withSpring(1, GROW);
    // Opened by a screen reader's action: it starts on the big picture, which says how to close it.
    if (!zoom.spoken || Platform.OS === 'web') return undefined;
    const t = setTimeout(() => {
      if (photoRef.current) AccessibilityInfo.sendAccessibilityEvent(photoRef.current as unknown as Parameters<typeof AccessibilityInfo.sendAccessibilityEvent>[0], 'focus');
    }, 120);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Out: back into the small picture, then gone.
  useEffect(() => {
    if (!closing) return undefined;
    const id = zoom.id;
    const done = () => clearPhotoZoom(id);
    const finish = (finished?: boolean) => { 'worklet'; if (finished) runOnJS(done)(); };
    dim.value = withTiming(0, DIM_OUT);
    if (reduce) shown.value = withTiming(0, DIM_OUT, finish);
    else grow.value = withTiming(0, SHRINK, finish);
    const t = setTimeout(done, GONE_BY_MS);
    return () => clearTimeout(t);
  }, [closing]); // eslint-disable-line react-hooks/exhaustive-deps

  // A keyboard on a computer: Escape puts it back. Android's back button does the same, and so does the browser's.
  useWindowBack(!closing, () => closePhotoZoom());
  // An alert tapped while it is up opens its page with this put away first.
  useStandsAside(!closing, () => closePhotoZoom());
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return undefined;
      const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closePhotoZoom(); } };
      window.addEventListener('keydown', onKey, true);
      return () => window.removeEventListener('keydown', onKey, true);
    }
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { closePhotoZoom(); return true; });
    return () => sub.remove();
  }, []);

  const dimStyle = useAnimatedStyle(() => ({ opacity: dim.value }));
  const photoStyle = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [
      { translateX: dx * (1 - grow.value) },
      { translateY: dy * (1 - grow.value) },
      { scale: small + (1 - small) * grow.value },
    ],
  }));

  const measure = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const node = layerRef.current;
    if (!node) return;
    node.measureInWindow((x, y) => {
      setBox((was) => (was.x === x && was.y === y && was.w === width && was.h === height ? was : { x, y, w: width, h: height }));
    });
  };

  const layer = (
    <View
      ref={layerRef}
      onLayout={measure}
      // While it shrinks back the page is already the page's again: a tap goes straight to it. Not in a browser, which
      // sends a tap's click a moment after the finger lifts: it would press whatever is under the picture just closed.
      pointerEvents={closing && Platform.OS !== 'web' ? 'none' : 'auto'}
      style={[styles.layer, Platform.OS === 'web' && webFixed]}
      // A tap anywhere puts it back (the finger that held it lifting still belongs to the small picture, not to this).
      onStartShouldSetResponder={() => true}
      onResponderRelease={() => closePhotoZoom()}
      accessibilityViewIsModal={!closing}
      onAccessibilityEscape={() => closePhotoZoom()}
    >
      {/* The theme's own dim, twice over: the page stays a shape behind the photo, not something to read. */}
      <Reanimated.View style={[styles.dim, dimStyle]}><View style={styles.dim} /></Reanimated.View>
      <Reanimated.View
        ref={photoRef}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${zoom.name} profile photo`}
        accessibilityHint="Double tap to close"
        onAccessibilityTap={() => closePhotoZoom()}
        style={[styles.photo, { left, top, width: side, height: side }, photoStyle]}
      >
        <Avatar name={zoom.name} seed={zoom.seed} uri={zoom.uri} quiet={zoom.quiet} grey={zoom.grey} size={side} style={zoom.fill ? { backgroundColor: zoom.fill } : undefined} />
      </Reanimated.View>
    </View>
  );

  if (Platform.OS === 'ios') {
    return <FullWindowOverlay unstable_accessibilityContainerViewIsModal={!closing}>{layer}</FullWindowOverlay>;
  }
  return layer;
}

/** The website: fixed to the browser's window, over the sidebar and any page that scrolls. */
const webFixed = { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 } as unknown as object;

const styleDefinitions = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000, elevation: 24 },
  dim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay },
  photo: { position: 'absolute' },
});
