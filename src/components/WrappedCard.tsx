import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { SOFT, SoftGround } from '@/components/ui/SoftGround';
import type { User } from '@/data/types';
import { cardGrid, CARD, daysTop } from '@/features/wrapped/yearLayout';
import type { YearInTennis } from '@/features/wrapped/yearInTennis';
import { cardCropLayer, cropped } from '@/lib/crop';
import { font, wordmarkFont } from '@/theme';

/**
 * The year on one 9:16 picture, for Instagram Stories: your photos of it, how many days and hours. Yours alone: nobody
 * else's name or face is put on it. The same in every theme, as the pictures people share are. `bare`: without the photos,
 * for the page, which moves its own onto it.
 */
export function WrappedCard({ year, me, width, bare = false, onPhoto }: { year: YearInTennis; me?: User; width: number; bare?: boolean; /** Each photo as it is in, or cannot be. */ onPhoto?: (i: number) => void }) {
  const u = width / CARD.w;
  const days = `${year.days.toLocaleString('en-US')} ${year.days === 1 ? 'day' : 'days'}`;
  const hours = year.hours ? `${year.hours.toLocaleString('en-US')} ${year.hours === 1 ? 'hour' : 'hours'}` : '';
  const spots = cardGrid(year.photos.length);
  const big = daysTop(year.photos.length);
  const line = { ...font('400'), fontSize: 15 * u, lineHeight: 21 * u } as const;
  return (
    <View collapsable={false} style={{ width, height: CARD.h * u, overflow: 'hidden', backgroundColor: SOFT.base }}>
      <SoftGround />
      <Text style={{ position: 'absolute', left: CARD.side * u, top: 36 * u, ...font('600'), fontSize: 32 * u, lineHeight: 38 * u, letterSpacing: -0.6 * u, color: SOFT.ink }}>My {year.year} in tennis</Text>
      {bare ? null : spots.map((b, i) => (
        <View key={year.photos[i].post.id} style={{ position: 'absolute', left: b.x * u, top: b.y * u, width: b.w * u, height: b.h * u, borderRadius: 8 * u, overflow: 'hidden', backgroundColor: '#E9E7E0' }}>
          <Image source={{ uri: year.photos[i].uri }} resizeMode="cover" onLoad={() => onPhoto?.(i)} onError={() => onPhoto?.(i)} style={cropped(year.photos[i].post.crop) ? cardCropLayer(year.photos[i].post) : StyleSheet.absoluteFill} />
        </View>
      ))}
      {/* With few photos, or none, the number is the picture. */}
      {big === null ? null : (
        <View style={{ position: 'absolute', left: CARD.side * u, right: CARD.side * u, top: big * u }}>
          <Text style={{ ...font('600'), fontSize: 120 * u, lineHeight: 128 * u, letterSpacing: -6 * u, color: SOFT.ink }}>{year.days}</Text>
          <Text style={{ ...font('600'), fontSize: 24 * u, lineHeight: 31 * u, color: SOFT.ink }}>{year.days === 1 ? 'day' : 'days'} playing</Text>
        </View>
      )}
      <View style={{ position: 'absolute', left: CARD.side * u, right: CARD.side * u, bottom: 28 * u }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ ...line, ...font('600'), color: SOFT.ink }}>{big === null ? [days, hours].filter(Boolean).join(', ') : hours}</Text>
          <Text style={{ ...line, color: SOFT.words }}>{me?.handle ? `@${me.handle}` : ''}</Text>
        </View>
        <Text style={{ ...wordmarkFont('700'), fontSize: 15 * u, lineHeight: 21 * u, marginTop: 5 * u, color: SOFT.words }}>CourtSide</Text>
      </View>
    </View>
  );
}
