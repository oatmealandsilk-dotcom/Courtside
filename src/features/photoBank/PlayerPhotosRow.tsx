import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import type { ID } from '@/data/types';
import { colors, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

import { usePlayerPhotos } from './bank';

const SHOWN = 4;

/** A player's photo bank on their profile: its newest four in a row, and the whole of it a tap away. Nothing when there is none to see. */
export function PlayerPhotosRow({ userId, name }: { userId: ID; name: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const { photos, tileOf } = usePlayerPhotos(userId, SHOWN);
  const [width, setWidth] = useState(0);
  if (!photos.length) return null;
  const side = Math.floor((width - spacing.xs * (SHOWN - 1)) / SHOWN);
  return (
    <Press accessibilityRole="link" accessibilityLabel={`${name}’s photos, ${photos.length}`} onPress={() => router.push({ pathname: '/player-photos', params: { userId } })} style={styles.box}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>Photos</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.count}>{photos.length}</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
      </View>
      <View style={styles.row} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
        {width ? photos.slice(0, SHOWN).map((p) => {
          const uri = tileOf(p);
          return <View key={p.id} style={[styles.tile, { width: side, height: Math.round((side * 4) / 3) }]}>{uri ? <ExpoImage accessibilityIgnoresInvertColors source={{ uri }} contentFit="cover" contentPosition="top" recyclingKey={p.id} transition={120} style={StyleSheet.absoluteFill} /> : null}</View>;
        }) : null}
      </View>
    </Press>
  );
}

const styleDefinitions = StyleSheet.create({
  box: { marginTop: spacing.md, marginBottom: spacing.lg, gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  title: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  count: { ...typography.body, color: colors.textMuted },
  row: { flexDirection: 'row', gap: spacing.xs },
  tile: { borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
});
