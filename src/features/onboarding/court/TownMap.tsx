import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { CourtMapThumb } from '@/components/map/CourtMapThumb';
import { MapCreditDot } from '@/components/map/MapCreditDot';
import { fetchCourts, isClosedCourt, type Court } from '@/features/players/courts';
import { wideOn, type LatLng } from '@/features/players/positions';
import { colors, spacing } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { LAP } from './CourtStage';

/** A town and its edges: about 7 miles across on a phone. */
const TOWN_ZOOM = 11;
/** How far round the town's middle its courts are asked for (the map's own ring, so the answer is already here later). */
const REACH = 9000;
/** How far the wide map moves in before the town's own map takes over. */
const CLOSER = 3;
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
 * The map over setup's sheet, on the page that asks where you play: your part of the world until a town is picked, then
 * that town, with its courts coming up one after another. It lies over the court (CourtStage), so the next page has the
 * court back where it was. Its pictures are drawn by the page's own CourtMapSnapshots, under everything. Pictures of the app's own map (CourtMapThumb), the same on a phone and in a browser.
 */
export function TownMap({ height, at, courts, onUp }: { height: number; at: LatLng | null; courts: Court[] | null; /** Told once a map is really showing: until then (a slow signal, no signal) the court stays in view. */ onUp: (up: boolean) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const { width } = useWindowDimensions();
  // The keyboard makes a browser's window shorter: the map keeps the size it opened with, so it is not drawn again.
  const [tall, setTall] = useState({ width, height });
  if (tall.width !== width) setTall({ width, height });
  const h = tall.height;
  const wide = useMemo(() => wideOn(width), [width]);
  // Nothing made up while a picture is on its way (the thumb's stand-in streets): each map fades in once it is really there.
  const key = at ? `${at.lat},${at.lng}` : '';
  const [wideUp, setWideUp] = useState(false);
  const [townUp, setTownUp] = useState('');
  const up = wideUp || (!!at && townUp === key);
  useEffect(() => { onUp(up); }, [up]); // eslint-disable-line react-hooks/exhaustive-deps
  // The town picked: the wide map moves in on it until the town's own takes over, and pulls back out if it is cleared.
  const fly = useSharedValue(0);
  useEffect(() => { fly.value = still ? 0 : withTiming(at ? 1 : 0, { duration: at ? 900 : 420, easing: EASE_OUT }); }, [key, still]); // eslint-disable-line react-hooks/exhaustive-deps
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
      .filter((d) => d.x > 12 && d.x < width - 12 && d.y > 12 && d.y < h - LAP - 12)
      .slice(0, MOST);
  }, [at, courts, width, h]);
  return (
    <Animated.View entering={FadeIn.duration(320)} exiting={FadeOut.duration(220)} style={[styles.stage, { height: h }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Animated.View style={[StyleSheet.absoluteFill, flyStyle]}>
        <Shown on={wideUp}>
          <CourtMapThumb lat={wide.center.lat} lng={wide.center.lng} width={width} height={h} zoom={wide.zoom} names onShown={setWideUp} />
        </Shown>
      </Animated.View>
      {at ? (
        <Animated.View key={key} exiting={FadeOut.duration(260)} style={StyleSheet.absoluteFill}>
          <Shown on={townUp === key}>
            <CourtMapThumb lat={at.lat} lng={at.lng} width={width} height={h} zoom={TOWN_ZOOM} names onShown={(up) => { if (up) setTownUp(key); }} />
          </Shown>
          {townUp === key ? dots.map((d, i) => (
            <Animated.View key={d.id} entering={still ? undefined : ZoomIn.delay(260 + i * 28).duration(240).easing(EASE_OUT)} style={[styles.dot, { left: d.x - 6, top: d.y - 6 }]} />
          )) : null}
        </Animated.View>
      ) : null}
      {up ? <MapCreditDot style={{ position: 'absolute', right: spacing.md, bottom: LAP + spacing.sm }} /> : null}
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
  dot: { position: 'absolute', width: 12, height: 12, borderRadius: 6, backgroundColor: colors.brand, borderWidth: 2, borderColor: colors.surface },
});
