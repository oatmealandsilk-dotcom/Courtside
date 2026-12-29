import { Image } from 'expo-image';
import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { HitRequest, SurfacePreference } from '@/data/types';
import { COURT_FOCUS, COURT_PHOTOS } from '@/features/onboarding/ask/courtPhotos';
import { useLoadedSurface } from '@/features/players/courts';
import { spacing } from '@/theme';
import { PRESS_DIM } from '@/theme/press';

/** Which of the four court photos stands for a surface as the map writes it ("clay", "artificial_turf", "grass"…): hard unless it says otherwise. */
const photoFor = (surface?: string): SurfacePreference => (/clay/i.test(surface ?? '') ? 'clay' : /grass|turf/i.test(surface ?? '') ? 'grass' : 'hard');

/**
 * The top of Schedule a hit and Edit your hit: a court like the one picked, photographed from above, edge to edge, with the
 * close on it (Dec 28, owner, of three looks: "B. Black and white (like Nike)"). It is the only color on the sheet. It shows
 * the kind of court, never that very court, so nothing on it says it is.
 */
export function CourtTop({ title, place, onClose }: { /** For a screen reader ("Schedule a hit"): the photo stands where a title would. */ title: string; place?: HitRequest['place'] | null; onClose: () => void }) {
  const { height } = useWindowDimensions();
  const kind = photoFor(useLoadedSurface(place?.flexible ? undefined : place?.id));
  return (
    <View style={{ height: height < 700 ? 120 : 196 }}>
      <View accessible accessibilityRole="header" accessibilityLabel={title} style={StyleSheet.absoluteFill}>
        <Image source={COURT_PHOTOS[kind]} contentFit="cover" contentPosition={{ top: COURT_FOCUS[kind], left: '50%' }} transition={240} style={StyleSheet.absoluteFill} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={onClose} style={({ pressed }) => [styles.close, pressed && { opacity: PRESS_DIM }]}>
        <Ionicons name="close" size={22} color="#000000" />
      </Pressable>
    </View>
  );
}

// On a photo, which is the same in every theme: so its button is too.
const styles = StyleSheet.create({
  close: { position: 'absolute', left: spacing.lg, top: 18, width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
});
