import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, FadeOut, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { CourtMapThumb } from '@/components/map/CourtMapThumb';
import { MapCreditDot } from '@/components/map/MapCreditDot';
import { fetchCourts, isClosedCourt, type Court } from '@/features/players/courts';
import { wideOn, type LatLng } from '@/features/players/positions';
import { colors, spacing, withAlpha } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** A town and its edges: about 7 miles across on a phone. */
const TOWN_ZOOM = 11;
/** How far round the town's middle its courts are asked for (the map's own ring, so the answer is already here later). */
const REACH = 9000;
/** How far the wide map moves in before the town's own map takes over. */
const CLOSER = 3;
/** A court on the map. */
const DOT = 15;
/** The most courts dotted on the map: past this they only cover the town. */
const MOST = 40;

/** Where a spot falls on a map picture `w` × `h` centred on `at` (the map's own flat projection, 512-point tiles). */
function spotOn(p: LatLng, at: LatLng, zoom: number, w: number, h: number) {
  const world = 512 * 2 ** zoom;
  const y = (lat: number) => { const s = Math.sin((lat * Math.PI) / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
  return { x: w / 2 + ((p.lng - at.lng) / 360) * world, y: h / 2 + (y(p.lat) - y(at.lat)) * world };
}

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

/**
 * The map on the page that asks where you play, under the box: your part of the world until a town is picked, then
 * that town, with its courts coming up one after another. Its pictures are drawn by the page's own CourtMapSnapshots, under everything. Pictures of the app's own map (CourtMapThumb), the same on a phone and in a browser.
 */
export function TownMap({ height, at, courts }: { height: number; at: LatLng | null; courts: Court[] | null }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const { width } = useWindowDimensions();
  // The keyboard, or the list of towns, makes its room shorter: the map keeps the tallest it has been, so it is not drawn again.
  const [tall, setTall] = useState({ width, height });
  if (tall.width !== width || height > tall.height) setTall({ width, height });
  const h = tall.height;
  const wide = useMemo(() => wideOn(width), [width]);
  // Nothing made up while a picture is on its way (the thumb's stand-in streets): each map fades in once it is really there.
  const key = at ? `${at.lat},${at.lng}` : '';
  const [wideUp, setWideUp] = useState(false);
  const [townUp, setTownUp] = useState('');
  const up = wideUp || (!!at && townUp === key);
  // The town's own map drawn: the wide one moves in on it as it takes over, and pulls back out if it is cleared. Never
  // before then: on a slow signal the wide map would sit there blown up and soft.
  const fly = useSharedValue(0);
  const landing = !!at && townUp === key;
  useEffect(() => { fly.value = still ? 0 : withTiming(landing ? 1 : 0, { duration: landing ? 900 : 420, easing: EASE_OUT }); }, [landing, still, fly]);
  const to = useMemo(() => {
    if (!at) return null;
    const spot = spotOn(at, wide.center, wide.zoom, width, h);
    // Never so far that the picture's own edge comes into view.
    const hold = (d: number, side: number) => Math.max(-1, Math.min(1, d / ((side / 2) * (1 - 1 / CLOSER)))) * (side / 2) * (CLOSER - 1);
    return { x: -hold(spot.x - width / 2, width), y: -hold(spot.y - h / 2, h) };
  }, [at, wide, width, h]);
  // Kept while it pulls back out, so the way out is the way in.
  const aim = useRef({ x: 0, y: 0 });
  if (to) aim.current = to;
  const { x: aimX, y: aimY } = aim.current;
  const flyStyle = useAnimatedStyle(() => ({ transform: [{ translateX: aimX * fly.value }, { translateY: aimY * fly.value }, { scale: 1 + (CLOSER - 1) * fly.value }] }), [aimX, aimY]);
  const dots = useMemo(() => {
    if (!at || !courts) return [];
    return courts
      .map((c) => ({ id: c.id, ...spotOn(c, at, TOWN_ZOOM, width, h) }))
      .filter((d) => d.x > 12 && d.x < width - 12 && d.y > 12 && d.y < h - 12)
      .slice(0, MOST);
  }, [at, courts, width, h]);
  return (
    <Animated.View entering={FadeIn.duration(320)} exiting={FadeOut.duration(220)} style={[styles.stage, { height: h }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Animated.View style={[StyleSheet.absoluteFill, flyStyle]}>
        <Shown on={wideUp}>
          <CourtMapThumb lat={wide.center.lat} lng={wide.center.lng} width={width} height={h} zoom={wide.zoom} names="town" onShown={setWideUp} />
        </Shown>
      </Animated.View>
      {at ? (
        <Animated.View key={key} exiting={FadeOut.duration(260)} style={StyleSheet.absoluteFill}>
          <Shown on={townUp === key}>
            <CourtMapThumb lat={at.lat} lng={at.lng} width={width} height={h} zoom={TOWN_ZOOM} names="town" onShown={(up) => { if (up) setTownUp(key); }} />
          </Shown>
          {townUp === key ? dots.map((d, i) => (
            <Animated.View key={d.id} entering={still ? undefined : ZoomIn.delay(260 + i * 28).duration(240).easing(EASE_OUT)} style={[styles.dot, { left: d.x - DOT / 2, top: d.y - DOT / 2 }]} />
          )) : null}
        </Animated.View>
      ) : null}
      {/* The page runs into the map with no edge between them. */}
      <LinearGradient pointerEvents="none" colors={[colors.bg, withAlpha(colors.bg, 0)]} style={styles.melt} />
      {up ? <MapCreditDot style={{ position: 'absolute', right: spacing.md, top: 60 }} /> : null}
    </Animated.View>
  );
}

/** Its child, fading in once `on`. */
function Shown({ on, children }: { on: boolean; children: React.ReactNode }) {
  const seen = useSharedValue(on ? 1 : 0);
  useEffect(() => { seen.value = withTiming(on ? 1 : 0, { duration: on ? 380 : 0, easing: EASE_OUT }); }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({ opacity: seen.value }));
  return <Animated.View style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>;
}

const styleDefinitions = StyleSheet.create({
  stage: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  dot: { position: 'absolute', width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.brand, borderWidth: 2.5, borderColor: '#FFFFFF', boxShadow: '0 1px 4px rgba(0,0,0,0.28)' },
  melt: { position: 'absolute', left: 0, right: 0, top: 0, height: 56 },
});
