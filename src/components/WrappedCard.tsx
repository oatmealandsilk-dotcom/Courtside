import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import type { User } from '@/data/types';
import { BALL } from '@/features/wrapped/YearBall';
import { courtOf } from '@/features/players/court/courtLook';
import { ballSize, layYear, onCourt, scatter, yearPhoto, yearShade } from '@/features/wrapped/yearCourt';
import type { YearInTennis } from '@/features/wrapped/yearInTennis';
import { font, wordmarkFont } from '@/theme';

const BASE = 360;
const HIGH = 640;

/**
 * The year on one 9:16 picture, for Instagram Stories: your own court from above with a ball for every day you played, as
 * the page ends on. Yours alone: nobody else's name or face goes on it. The same in every theme, as the photo is.
 */
export function WrappedCard({ year, me, width }: { year: YearInTennis; me?: User; width: number }) {
  const u = width / BASE;
  const height = Math.round((width * 16) / 9);
  const photo = yearPhoto(me ? courtOf(me) : undefined);
  const { stage, size, spots } = useMemo(() => {
    // The whole court, under the words. (A photo with little over its court, the grass one, starts a little higher.)
    const foot = HIGH - 40;
    const laid = layYear(photo, BASE, HIGH, Math.min(146, (photo.court.top * foot) / photo.court.foot), foot);
    return { stage: laid, size: ballSize(year.played.length, laid.court.right - laid.court.left), spots: scatter(year.played, (laid.court.net - laid.court.top) / (laid.court.foot - laid.court.top)).map((s) => onCourt(laid, s)) };
  }, [photo, year]);
  const box = size * (48 / 39);
  return (
    <View collapsable={false} style={{ width, height, overflow: 'hidden', backgroundColor: '#0B120E' }}>
      <Image source={photo.source as number} resizeMode="stretch" style={{ position: 'absolute', left: stage.photo.left * u, top: stage.photo.top * u, width: stage.photo.width * u, height: stage.photo.height * u }} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: yearShade(me ? courtOf(me) : undefined) }]} />
      {spots.map((s, i) => <Image key={i} source={BALL} style={{ position: 'absolute', left: (s.x - box / 2) * u, top: (s.y - box / 2) * u, width: box * u, height: box * u, transform: [{ rotate: `${(i * 137) % 360}deg` }] }} />)}
      <View style={{ position: 'absolute', left: 26 * u, right: 26 * u, top: 32 * u }}>
        <Text style={{ ...font('600'), fontSize: 52 * u, lineHeight: 57 * u, color: '#FFFFFF' }}>{year.days} {year.days === 1 ? 'day' : 'days'}</Text>
        <Text style={{ ...font('600'), fontSize: 17 * u, lineHeight: 23 * u, color: '#FFFFFF' }}>of tennis in {year.year}{year.hours ? `, ${year.hours.toLocaleString('en-US')} ${year.hours === 1 ? 'hour' : 'hours'}` : ''}</Text>
      </View>
      <View style={{ position: 'absolute', left: 26 * u, right: 26 * u, bottom: 12 * u, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text style={{ ...wordmarkFont('700'), fontSize: 16 * u, color: '#FFFFFF' }}>CourtSide</Text>
        <Text style={{ ...font('600'), fontSize: 14 * u, color: '#FFFFFF' }}>{me?.handle ? `@${me.handle}` : 'courtsidebase.com'}</Text>
      </View>
    </View>
  );
}
