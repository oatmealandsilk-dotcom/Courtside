import { Image } from 'expo-image';
import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { runOnJS, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { HitRequest, SurfacePreference } from '@/data/types';
import { COURT_TOPS } from '@/components/hits/courtTopPhotos';
import { COURT_FOCUS } from '@/features/onboarding/ask/courtPhotos';
import { useLoadedSurface } from '@/features/players/courts';
import { spacing } from '@/theme';
import { PRESS_DIM } from '@/theme/press';

/** Which of the four court photos stands for a surface as the map writes it ("clay", "artificial_turf", "grass"…): hard unless it says otherwise. */
export const photoFor = (surface?: string): Exclude<SurfacePreference, 'indoor'> => (/clay/i.test(surface ?? '') ? 'clay' : /grass|turf/i.test(surface ?? '') ? 'grass' : 'hard');

/** What stays of the photo however far the page scrolls: room for the close and the grabber. It is all the sheet counts as its header. */
const BAR = 74;

/**
 * The photo goes up with the page, so what is under it (the time, first) is never cut by it (Dec 28, owner: "The top is
 * kinda cut off"). `lead` is the room the page leaves for it at its top; `onScroll` goes on the page's Animated.ScrollView.
 */
export function useCourtTop(onY?: (y: number) => void) {
  const { height } = useWindowDimensions();
  // A phone on its side has no height to spare: the photo is a strip there from the start, and the words get the rest.
  const tall = height < 500 ? BAR : height < 700 ? 120 : 196;
  const scroll = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => { scroll.value = e.contentOffset.y; if (onY) runOnJS(onY)(e.contentOffset.y); },
  }, [onY]);
  return { scroll, tall, lead: tall - BAR, onScroll };
}

/**
 * The top of Schedule a hit and Edit your hit: a court like the one picked, photographed from above, edge to edge, with the
 * close on it (Dec 28, owner, of three looks: "B. Black and white (like Nike)"). It is the only color on the sheet. It shows
 * the kind of court, never that very court, so nothing on it says it is.
 */
export function CourtTop({ title, place, scroll, tall, onClose }: { /** For a screen reader ("Schedule a hit"): the photo stands where a title would. */ title: string; place?: HitRequest['place'] | null; /** Both from useCourtTop. */ scroll: SharedValue<number>; tall: number; onClose: () => void }) {
  const kind = photoFor(useLoadedSurface(place?.flexible ? undefined : place?.id));
  // Pulled down past its top (an iPhone's bounce), the photo grows to stay on the words.
  const window = useAnimatedStyle(() => ({ height: Math.max(BAR, tall - scroll.value) }));
  const photo = useAnimatedStyle(() => ({ height: Math.max(tall, tall - scroll.value) }));
  return (
    <View style={{ height: BAR }}>
      <Animated.View accessible accessibilityRole="header" accessibilityLabel={title} style={[styles.window, window]}>
        <Animated.View style={[styles.photo, photo]}>
          <Image source={COURT_TOPS[kind]} contentFit="cover" contentPosition={{ top: COURT_FOCUS[kind], left: '50%' }} transition={240} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </Animated.View>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={onClose} style={({ pressed }) => [styles.close, pressed && { opacity: PRESS_DIM }]}>
        <Ionicons name="close" size={22} color="#000000" />
      </Pressable>
    </View>
  );
}

// On a photo, which is the same in every theme: so its button is too.
const styles = StyleSheet.create({
  window: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  photo: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  close: { position: 'absolute', left: spacing.lg, top: 18, width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
});
