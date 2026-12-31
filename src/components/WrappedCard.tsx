import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { SOFT, SoftGround } from '@/components/ui/SoftGround';
import type { User } from '@/data/types';
import { CARD, cardLay } from '@/features/wrapped/yearLayout';
import type { YearInTennis } from '@/features/wrapped/yearInTennis';
import { cardCropLayer, cropped } from '@/lib/crop';
import { font, wordmarkFont } from '@/theme';

/**
 * The year on one picture: your photos of it, how many days and hours. 9:16, for Instagram Stories. Yours alone: nobody
 * else's name or face is put on it. The same in every theme, as the pictures people share are. `page`: the shorter card the
 * page ends on, without its photos, as the page moves its own onto it. `wide`: most of the photos are on their side.
 */
export function WrappedCard({ year, me, width, wide, page = false, onPhoto }: { year: YearInTennis; me?: User; width: number; wide: boolean; page?: boolean; /** Each photo as it is in, or cannot be. */ onPhoto?: (i: number) => void }) {
  const u = width / CARD.w;
  const high = page ? CARD.h : CARD.shared;
  const days = `${year.days.toLocaleString('en-US')} ${year.days === 1 ? 'day' : 'days'}`;
  const hours = year.hours ? `${year.hours.toLocaleString('en-US')} ${year.hours === 1 ? 'hour' : 'hours'}` : '';
  const lay = cardLay(year.photos.length, wide, high);
  const line = { ...font('400'), fontSize: 15 * u, lineHeight: 21 * u, color: SOFT.ink } as const;
  return (
    <View collapsable={false} style={{ width, height: high * u, overflow: 'hidden', backgroundColor: SOFT.base }}>
      <SoftGround />
      <Text style={{ position: 'absolute', left: CARD.side * u, top: lay.title * u, ...font('600'), fontSize: 31 * u, lineHeight: 37 * u, letterSpacing: -0.6 * u, color: SOFT.ink }}>My {year.year}</Text>
      {page ? null : lay.spots.map((b, i) => (
        <View key={year.photos[i].post.id} style={{ position: 'absolute', left: b.x * u, top: b.y * u, width: b.w * u, height: b.h * u, borderRadius: 7 * u, overflow: 'hidden', backgroundColor: '#E9E7E0' }}>
          <Image source={{ uri: year.photos[i].uri }} resizeMode="cover" onLoad={() => onPhoto?.(i)} onError={() => onPhoto?.(i)} style={cropped(year.photos[i].post.crop) ? cardCropLayer(year.photos[i].post) : StyleSheet.absoluteFill} />
        </View>
      ))}
      {lay.days === null ? null : (
        <View style={{ position: 'absolute', left: CARD.side * u, right: CARD.side * u, top: lay.days * u }}>
          <Text style={{ ...font('600'), fontSize: 112 * u, lineHeight: 120 * u, letterSpacing: -5 * u, color: SOFT.ink }}>{year.days}</Text>
          <Text style={{ ...font('600'), fontSize: 22 * u, lineHeight: 29 * u, color: SOFT.ink }}>{year.days === 1 ? 'day' : 'days'} on court</Text>
        </View>
      )}
      <View style={{ position: 'absolute', left: CARD.side * u, right: CARD.side * u, bottom: lay.foot * u, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={line}>{lay.days === null ? <><Text style={font('600')}>{days}</Text>{hours ? `, ${hours}` : ''}</> : hours}</Text>
        <Text style={{ ...line, color: SOFT.words }}>{me?.handle ? `@${me.handle}` : ''}</Text>
      </View>
      {page ? null : <Text style={{ position: 'absolute', left: CARD.side * u, bottom: 30 * u, ...wordmarkFont('700'), fontSize: 15 * u, lineHeight: 21 * u, color: SOFT.words }}>CourtSide</Text>}
    </View>
  );
}
