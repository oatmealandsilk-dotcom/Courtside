import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image as ExpoImage } from 'expo-image';

import type { PickedPhoto } from './bank';

/** Where a photo lies in a frame it fills, its focus as near the middle as its edges allow. */
export function placeIn(photo: Pick<PickedPhoto, 'width' | 'height' | 'focus'>, width: number, height: number) {
  const scale = photo.width && photo.height ? Math.max(width / photo.width, height / photo.height) : 1;
  const w = photo.width ? photo.width * scale : width;
  const h = photo.height ? photo.height * scale : height;
  const at = (size: number, frame: number, focus: number) => Math.min(0, Math.max(frame - size, frame / 2 - focus * size));
  return { width: w, height: h, left: at(w, width, photo.focus.x), top: at(h, height, photo.focus.y) };
}

/** A photo cut to a frame around its focus: one half of a head to head. */
export function CutPhoto({ photo, width, height, style, onLoad, onError }: { photo: PickedPhoto; width: number; height: number; style?: StyleProp<ViewStyle>; onLoad?: () => void; onError?: () => void }) {
  return (
    <View style={[{ width, height }, styles.frame, style]}>
      <ExpoImage accessibilityIgnoresInvertColors source={{ uri: photo.uri }} contentFit="cover" onLoad={onLoad} onError={onError} style={[styles.photo, placeIn(photo, width, height)]} />
    </View>
  );
}

const styles = StyleSheet.create({ frame: { overflow: 'hidden' }, photo: { position: 'absolute' } });
