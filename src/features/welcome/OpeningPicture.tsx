import React from 'react';
import { Image } from 'expo-image';
import type { ImageStyle } from 'react-native';

import type { OPENING_PHOTO } from '@/features/onboarding/ask/openingPhoto';

/** The welcome's photo, `across` wide and `drawn` tall, where its page puts it: soft until it is in, on the website. */
export function OpeningPicture({ photo, top, left, across, drawn }: { photo: NonNullable<typeof OPENING_PHOTO>; top: number; left: number; across: number; drawn: number }) {
  const place: ImageStyle = { position: 'absolute', top, left, width: across, height: drawn };
  return (
    <>
      {photo.soft ? <Image source={{ uri: photo.soft }} style={place} contentFit="cover" /> : null}
      <Image source={photo.source} style={place} contentFit="cover" priority="high" />
    </>
  );
}
