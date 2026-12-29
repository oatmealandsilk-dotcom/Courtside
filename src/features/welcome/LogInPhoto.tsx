import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Path } from 'react-native-svg';

import { OPENING_PHOTO } from '@/features/onboarding/ask/openingPhoto';
import { ASK_PAGES } from '@/features/onboarding/ask/switch';
import { barEdges } from '@/lib/barTint';
import { colors, radius } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** The welcome's photo, carried on to the log in page; null while the welcome has none. */
const PHOTO = ASK_PAGES ? OPENING_PHOTO : null;

/** A window at least this wide and this tall, and wider than it is tall, has the photo down its left half. */
const WIDE = 860;
const TALL = 500;
/** Clear picture between the top of the screen (or the status bar) and the hats. */
const ABOVE_HATS = 16;
/** Court left under their shoes, as a share of the photo's height: the page's rounded top lies on it. */
const UNDER_SHOES = 0.075;
/** How much of the width the two of them may take before they stop growing. */
const MOST = 0.86;

export type LogInPhotoPlace =
  | { kind: 'beside' }
  | { kind: 'above'; height: number; drawn: number; up: number };

/**
 * Where the log in page's photo goes: down the left half on a computer, across the top on a phone, or nowhere (null)
 * when the screen is too short for both players, whole, and the form, which needs `form` points.
 */
export function logInPhotoPlace(w: number, h: number, insetTop: number, form: number): LogInPhotoPlace | null {
  if (!PHOTO) return null;
  if (w >= WIDE && h >= TALL && w > h) return { kind: 'beside' };
  const foot = PHOTO.feet + UNDER_SHOES;
  const head = insetTop + ABOVE_HATS;
  const room = h - form;
  // Sky above the hats is cut to `head` once the photo is tall enough to have more than that.
  const tight = (room - head) / (foot - PHOTO.hats);
  const drawn = Math.min(tight * PHOTO.hats >= head ? tight : room / foot, (w * MOST) / (PHOTO.wide * PHOTO.span));
  if (drawn < w / PHOTO.wide) return null;
  const up = Math.max(0, drawn * PHOTO.hats - head);
  return { kind: 'above', height: Math.round(drawn * foot - up), drawn, up };
}

/** The photo `drawn` tall, slid so the two players are in the middle of a space `w` wide. */
function Players({ w, drawn, up = 0, style }: { w: number; drawn: number; up?: number; style: ViewStyle }) {
  if (!PHOTO) return null;
  const across = drawn * PHOTO.wide;
  const left = -Math.max(0, Math.min(across - w, across * PHOTO.players - w / 2));
  return (
    <View pointerEvents="none" style={[styles.clip, { backgroundColor: PHOTO.ground }, style]} accessible accessibilityRole="image" accessibilityLabel={PHOTO.says}>
      <Image source={PHOTO.source} style={{ position: 'absolute', top: -up, left, width: across, height: drawn }} contentFit="cover" priority="high" />
    </View>
  );
}

/** A phone: across the top of the page, which begins under it with rounded corners. */
export function PhotoAbove({ w, place }: { w: number; place: Extract<LogInPhotoPlace, { kind: 'above' }> }) {
  const page = useThemedStyles(pageStyles);
  return (
    <View style={{ height: place.height }} {...(PHOTO ? barEdges(PHOTO.sky, PHOTO.ground) : null)}>
      <Players w={w} drawn={place.drawn} up={place.up} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={page.edge} />
    </View>
  );
}

/** A computer: the left half of the window, top to bottom. */
export function PhotoBeside({ w, h }: { w: number; h: number }) {
  if (!PHOTO) return null;
  return <Players w={w / 2} drawn={Math.max(h, w / 2 / PHOTO.wide)} style={styles.half} />;
}

/** Google's own G in its four colors, as its sign-in rules ask for. */
export function GoogleMark({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  half: { position: 'absolute', left: 0, top: 0, bottom: 0, width: '50%' },
});

const pageStyles = StyleSheet.create({
  edge: { position: 'absolute', left: 0, right: 0, bottom: -1, height: radius.xl + 1, backgroundColor: colors.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
});
