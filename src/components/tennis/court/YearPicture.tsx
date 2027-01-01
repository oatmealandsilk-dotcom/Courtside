import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import type { SurfacePreference } from '@/data/types';
import { COURT_DAYS } from '@/features/players/court/courtLook';
import { font } from '@/theme';
import { TextScale } from '@/theme/textScale';

/** Your year in tennis (December and early January only), on a strip of your own court. White on the photo in every theme. */
export function YearPicture({ year, surface, onPress }: { year: number; surface: SurfacePreference; onPress: () => void }) {
  return (
    <Press accessibilityRole="link" accessibilityLabel={`Your ${year} in tennis`} onPress={onPress} style={styles.card}>
      <Image source={COURT_DAYS[surface].source} contentFit="cover" contentPosition={{ top: '44%', left: '50%' }} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, styles.shade]} />
      <View style={styles.grow}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>Your {year} in tennis</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>See your year</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 112, flexDirection: 'row', alignItems: 'flex-end', gap: 12, padding: 16, borderRadius: 16, borderCurve: 'continuous', overflow: 'hidden' },
  shade: { backgroundColor: 'rgba(0,0,0,0.38)' },
  grow: { flex: 1, minWidth: 0 },
  title: { ...font('600'), fontSize: 20, lineHeight: 25, letterSpacing: -0.4, color: '#FFFFFF' },
  line: { fontSize: 14, lineHeight: 19, color: 'rgba(255,255,255,0.88)' },
});
