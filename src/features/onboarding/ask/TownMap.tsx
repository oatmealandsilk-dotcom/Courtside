import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { TownFlight } from '@/components/map/TownFlight';
import { MapCreditDot } from '@/components/map/MapCreditDot';
import { townLook } from '@/components/map/look';
import type { TownPad } from '@/components/map/townFlight';
import { courtRows, fetchCourts, isClosedCourt } from '@/features/players/courts';
import { wideOn, type LatLng } from '@/features/players/positions';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, spacing, withAlpha } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { themes, useTheme } from '@/theme/ThemeProvider';

/** A town and its edges: about 7 miles across on a phone. */
const TOWN_ZOOM = 11;
/** How far round the town's middle its courts are asked for (the map's own ring, so the answer is already here later). */
const REACH = 9000;
/** How far under the words the page melts into the map, and over the foot the map into the page. */
const MELT = 96;
const RISE = 72;
/** The page's new words and foot are measured by then. */
const SETTLE_MS = 90;

/** A place to play near the town: the courts of one park are one place. `top`: one of the few the page lists. */
export interface TownPlace { id: string; name: string; lat: number; lng: number; count: number; top: boolean }
/** How far from the town's middle a listed place may be, side to side, so the map shows it: in points. */
const LISTED_X = 150;
/** A point of the map in degrees, at the town's zoom. */
const POINT = 360 / (512 * 2 ** TOWN_ZOOM);

/** The places to play within reach of the town, its few biggest marked `top` (`most` at most, none further up or down than `reach` points). Null while they are on their way. */
export function useTownPlaces(at: LatLng | null, most: number, reach: number): { places: TownPlace[] | null; failed: boolean } {
  const [got, setGot] = useState<{ key: string; all: Omit<TownPlace, 'top'>[] | null } | null>(null);
  const key = at ? `${at.lat.toFixed(2)},${at.lng.toFixed(2)}` : '';
  useEffect(() => {
    if (!at) return undefined;
    let on = true;
    fetchCourts(at, REACH)
      .then((all) => { if (on) setGot({ key, all: courtRows(all.filter((c) => !isClosedCourt(c)), at).map(({ c }) => ({ id: c.id, name: c.name === 'Tennis courts' ? '' : c.name, lat: c.lat, lng: c.lng, count: Math.max(1, c.count) })) }); })
      // No signal: the town still shows, just without its courts.
      .catch(() => { if (on) setGot({ key, all: null }); });
    return () => { on = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = got && got.key === key ? got : null;
  const places = useMemo(() => {
    if (!now?.all || !at) return null;
    const tops = new Set(now.all.filter((p) => p.name && Math.abs(p.lng - at.lng) < LISTED_X * POINT && Math.abs(p.lat - at.lat) < reach * POINT * Math.cos((at.lat * Math.PI) / 180)).sort((a, b) => b.count - a.count).slice(0, most).map((p) => p.id));
    return now.all.map((p) => ({ ...p, top: tops.has(p.id) }));
  }, [now, most, reach]); // eslint-disable-line react-hooks/exhaustive-deps
  return { places, failed: !!now && !now.all };
}

/** Which place is under a tap, asked of the map behind the page. */
export type PlacePicker = React.RefObject<((x: number, y: number, got: (place: number) => void) => void) | null>;

/**
 * The map the whole page stands on, where sign-up asks where you play: the country, then one flight down to the town, and
 * its courts. `top` and `foot`: how much of the page the words and the buttons take, where the map fades into the page.
 * `covered`: a town is being typed, on the plain page (Dec 31, owner: "This experience and screen could be better"; the
 * keyboard and the buttons stood on the map).
 */
export function TownMap({ top, foot, at, near, places, picked, covered, picker }: { top: number; foot: number; at: LatLng | null; near: LatLng | null; places: TownPlace[] | null; picked: string | null; covered: boolean; picker: PlacePicker }) {
  const still = useReducedMotion();
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const setup = useMemo(() => {
    const look = townLook(themes[theme]);
    return { look, wide: wideOn(width), zoom: TOWN_ZOOM, colors: { dot: themes[theme].brand, edge: look.background?.fill ?? colors.bg, ink: colors.text, quiet: colors.textMuted }, still };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The flight sets off once the page has laid out its new words and foot, so it lands in the middle of the room they leave.
  const lat = at?.lat;
  const lng = at?.lng;
  const [spot, setSpot] = useState(at);
  useEffect(() => {
    if (covered) return undefined;
    const go = setTimeout(() => setSpot(lat === undefined || lng === undefined ? null : { lat, lng }), SETTLE_MS);
    return () => clearTimeout(go);
  }, [lat, lng, covered]);
  // Behind the typing the map keeps the room it had.
  const [pad, setPad] = useState<TownPad>({ top, bottom: foot });
  useEffect(() => { if (!covered) setPad({ top, bottom: foot }); }, [top, foot, covered]);
  // The courts belong to the town flown to, never to one still to set off for.
  const there = !!spot && spot.lat === lat && spot.lng === lng;
  const courts = there ? places : null;
  const [ready, setReady] = useState(false);
  const seen = useSharedValue(0);
  useEffect(() => { seen.value = ready && !covered ? withTiming(1, { duration: still ? 0 : 600, easing: EASE_OUT }) : withTiming(0, { duration: still ? 0 : 180 }); }, [ready, covered, still, seen]);
  const shown = useAnimatedStyle(() => ({ opacity: seen.value }));
  const clear = withAlpha(colors.bg, 0);
  return (
    <View style={[StyleSheet.absoluteFill, styles.stage]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Animated.View style={[StyleSheet.absoluteFill, shown]}>
        <TownFlight setup={setup} at={spot} near={near} courts={courts} look={courts && picked ? courts.findIndex((p) => p.id === picked) : -1} pad={pad} picker={picker} onReady={() => setReady(true)} />
      </Animated.View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: Math.max(0, top - spacing.md), backgroundColor: colors.bg }} />
      <LinearGradient colors={[colors.bg, withAlpha(colors.bg, 0.72), withAlpha(colors.bg, 0.24), clear]} locations={[0, 0.32, 0.7, 1]} style={{ position: 'absolute', left: 0, right: 0, top: Math.max(0, top - spacing.md) - 1, height: MELT }} />
      <LinearGradient colors={[clear, withAlpha(colors.bg, 0.55), colors.bg]} locations={[0, 0.5, 1]} style={{ position: 'absolute', left: 0, right: 0, bottom: foot - 1, height: RISE }} />
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: foot, backgroundColor: colors.bg }} />
    </View>
  );
}

/** The part of the page the map is seen through: a tap on one of its courts looks at it closer, anywhere else steps back out. */
export function TownTaps({ picker, onPick }: { picker: PlacePicker; onPick: (place: number) => void }) {
  return (
    <View style={styles.taps}>
      <Pressable
        // The list under it does the same by name: nothing here for a screen reader or the Tab key.
        accessible={false}
        focusable={false} tabIndex={-1}
        aria-hidden
        importantForAccessibility="no"
        style={StyleSheet.absoluteFill}
        // Where on the screen, which the map fills whatever has scrolled over it.
        onPress={(e) => picker.current?.(e.nativeEvent.pageX, e.nativeEvent.pageY, onPick)}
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
