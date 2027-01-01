import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { OwnPhoto } from '@/features/posts/ownPhoto';
import { cardCropLayer, cropped } from '@/lib/crop';
import { CUTS, CutPhoto } from './CutPhoto';
import { PLACES } from './month';

/** The beige it lies on and its empty places, the same in every theme: it is a picture people share. */
export const PAPER = { base: '#F1EEE4', empty: '#E2DCCB', ink: '#0F1419', words: '#46535F', green: '#1C5835' } as const;

/** The mark in its own units: two by three places leaning 9.3°, and the sideline. */
const W = 920;
const H = 1220;
const LEAN = 0.164;
const PLACE = { w: 296, h: 392, across: 312, down: 410 };
export const markHeight = (width: number) => (width * H) / W;

/**
 * The CourtSide mark made of a month's photos (Dec 31, owner, of number 140: good "for smth in the app"). Each place is a
 * leaning window with the photo standing straight in it. `next`: a plus in the first empty place.
 */
export const MonthMark = React.memo(function MonthMark({ photos, width, next = false, cut = false, onPhoto }: { photos: OwnPhoto[]; width: number; next?: boolean; /** For the picture Share makes: a browser's drawing kit cannot draw a leaning window with a straight photo in it, so there each photo comes cut to its place. */ cut?: boolean; /** Each photo as it is in, or cannot be. */ onPhoto?: (i: number) => void }) {
  const u = width / W;
  const lean = `-${(Math.atan(LEAN) * 180) / Math.PI}deg`;
  const back = `${(Math.atan(LEAN) * 180) / Math.PI}deg`;
  const h = PLACE.h * u;
  const slide = PLACE.h * LEAN * u;
  return (
    <View style={{ width, height: H * u }}>
      {Array.from({ length: PLACES }, (_, i) => {
        const y = Math.floor(i / 2) * PLACE.down;
        const photo = photos[i];
        // Where the middle of its left edge falls: the lean turns it about its own middle.
        const x = 200 - (y + PLACE.h / 2) * LEAN + (i % 2) * PLACE.across;
        if (cut && CUTS && photo) return <CutPhoto key={photo.post.id} photo={photo} lean={slide / h} onDone={() => onPhoto?.(i)} style={{ position: 'absolute', left: x * u - slide / 2, top: y * u, width: PLACE.w * u + slide, height: h }} />;
        return (
          <View key={photo?.post.id ?? i} style={{ position: 'absolute', left: x * u, top: y * u, width: PLACE.w * u, height: h, overflow: 'hidden', backgroundColor: PAPER.empty, transform: [{ skewX: lean }] }}>
            {photo ? (
              // Wider than its place by the lean, so the corners are filled.
              <View style={{ position: 'absolute', left: -slide / 2, width: PLACE.w * u + slide, top: 0, height: h, overflow: 'hidden', transform: [{ skewX: back }] }}>
                <Image source={{ uri: photo.uri }} resizeMode="cover" onLoad={() => onPhoto?.(i)} onError={() => onPhoto?.(i)} style={cropped(photo.post.crop) ? cardCropLayer(photo.post) : StyleSheet.absoluteFill} />
              </View>
            ) : next && i === photos.length ? (
              <View style={[styles.plus, { transform: [{ skewX: back }] }]}><Ionicons name="add" size={Math.max(18, 130 * u)} color={PAPER.green} /></View>
            ) : null}
          </View>
        );
      })}
      <View style={{ position: 'absolute', left: (862 - (H * LEAN) / 2) * u, top: 0, width: 58 * u, height: H * u, backgroundColor: PAPER.green, transform: [{ skewX: lean }] }} />
    </View>
  );
});

const styles = StyleSheet.create({
  plus: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
