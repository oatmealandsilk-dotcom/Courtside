import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { TownFlight } from '@/components/map/TownFlight';
import { MapCreditDot } from '@/components/map/MapCreditDot';
import { townLook } from '@/components/map/look';
import type { TownPad } from '@/components/map/townFlight';
import { PLACES } from '@/data/locations';
import { fetchCourts, isClosedCourt, type Court } from '@/features/players/courts';
import { wideOn, type LatLng } from '@/features/players/positions';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, spacing, withAlpha } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { themes, useTheme } from '@/theme/ThemeProvider';

/** A town and its edges: about 7 miles across on a phone. */
const TOWN_ZOOM = 11;
/** How far round the town's middle its courts are asked for (the map's own ring, so the answer is already here later). */
const REACH = 9000;
/** How far under the words the page melts into the map, and over the button the map into the page. */
const MELT = 96;
const RISE = 88;

/** Courts within reach of the town, one per place: rows of courts in one park are one dot. */
export function useTownCourts(at: LatLng | null): Court[] | null {
  const [got, setGot] = useState<{ key: string; courts: Court[] } | null>(null);
  const key = at ? `${at.lat.toFixed(2)},${at.lng.toFixed(2)}` : '';
  useEffect(() => {
    if (!at) return undefined;
    let on = true;
    fetchCourts(at, REACH)
      .then((all) => { if (on) setGot({ key, courts: all.filter((c) => !isClosedCourt(c)) }); })
      // No signal: the town still shows, just without its courts.
      .catch(() => undefined);
    return () => { on = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return got && got.key === key ? got.courts : null;
}

/** Which town is under a tap, asked of the map behind the page. */
export type TownPicker = React.RefObject<((x: number, y: number, got: (town: number) => void) => void) | null>;

/**
 * The map the whole page stands on, where sign-up asks where you play: the country with the towns the app knows as small
 * lights, then one flight down to the town picked, and its courts. `top` and `foot`: how much of the page the words and
 * the button take, where the map fades into the page (Dec 28, owner: "Screen could be a bit better"; it was a band
 * between them, cut off along a line at its foot).
 */
export function TownMap({ top, foot, at, courts, picker, onReady }: { onReady?: () => void; top: number; foot: number; at: LatLng | null; courts: Court[] | null; picker: TownPicker }) {
  const still = useReducedMotion();
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const lat = at?.lat;
  const lng = at?.lng;
  const spot = useMemo(() => (lat === undefined || lng === undefined ? null : { lat, lng }), [lat, lng]);
  const dots = useMemo(() => courts?.map((c) => ({ lat: c.lat, lng: c.lng, name: c.name, count: Math.max(1, c.count) })) ?? null, [courts]);
  const setup = useMemo(() => {
    const look = townLook(themes[theme]);
    return { look, wide: wideOn(width), zoom: TOWN_ZOOM, towns: PLACES.map((p) => ({ lat: p.lat, lng: p.lng })), colors: { dot: themes[theme].brand, edge: look.background?.fill ?? colors.bg, ink: colors.text, quiet: colors.textMuted }, still };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The camera keeps the room there is with the list of towns closed: the list only lies over the map for a moment.
  const rest = useRef(top);
  if (top < rest.current) rest.current = top;
  const restTop = rest.current;
  // And the foot at its tallest: "Skip for now" going as a town is picked never nudges the flight.
  const most = useRef(foot);
  if (foot > most.current) most.current = foot;
  const footMost = most.current;
  const pad = useMemo<TownPad>(() => ({ top: Math.round(restTop), bottom: Math.round(footMost) }), [restTop, footMost]);
  const [ready, setReady] = useState(false);
  const seen = useSharedValue(0);
  useEffect(() => { seen.value = ready ? withTiming(1, { duration: still ? 0 : 700, easing: EASE_OUT }) : 0; }, [ready, still, seen]);
  const shown = useAnimatedStyle(() => ({ opacity: seen.value }));
  const clear = withAlpha(colors.bg, 0);
  return (
    <View style={[StyleSheet.absoluteFill, styles.stage]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Animated.View style={[StyleSheet.absoluteFill, shown]}>
        <TownFlight setup={setup} at={spot} courts={dots} pad={pad} picker={picker} onReady={() => { setReady(true); onReady?.(); }} />
      </Animated.View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: Math.max(0, top - spacing.md), backgroundColor: colors.bg }} />
      <LinearGradient colors={[colors.bg, withAlpha(colors.bg, 0.72), withAlpha(colors.bg, 0.24), clear]} locations={[0, 0.32, 0.7, 1]} style={{ position: 'absolute', left: 0, right: 0, top: Math.max(0, top - spacing.md) - 1, height: MELT }} />
      <LinearGradient colors={[clear, withAlpha(colors.bg, 0.5), withAlpha(colors.bg, 0.94), colors.bg]} locations={[0, 0.35, 0.75, 1]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: foot + RISE }} />
    </View>
  );
}

/** The part of the page the map is seen through: a tap on one of its lights picks that town. */
export function TownTaps({ picker, asks, onPick }: { picker: TownPicker; /** The box is empty: a tap answers it. Otherwise it only puts the keyboard away, and what was typed stays. */ asks: boolean; onPick: (name: string, at: LatLng) => void }) {
  return (
    <View style={styles.taps}>
      <Pressable
        // The box above does the same by name: nothing here for a screen reader or the Tab key.
        accessible={false}
        focusable={false} tabIndex={-1}
        aria-hidden
        importantForAccessibility="no"
        style={StyleSheet.absoluteFill}
        onPress={(e) => {
          Keyboard.dismiss();
          if (!asks) return;
          // Where on the screen, which the map fills whatever has scrolled over it.
          const { pageX, pageY } = e.nativeEvent;
          picker.current?.(pageX, pageY, (i) => { const p = PLACES[i]; if (p) onPick(p.name, { lat: p.lat, lng: p.lng }); });
        }}
      />
      <MapCreditDot style={styles.credit} />
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { overflow: 'hidden' },
  taps: { flex: 1 },
  credit: { position: 'absolute', right: spacing.lg, bottom: spacing.sm },
});
