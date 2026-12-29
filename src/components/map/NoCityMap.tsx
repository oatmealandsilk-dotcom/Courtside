import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';

import { CourtMapSnapshots, CourtMapThumb } from '@/components/map/CourtMapThumb';
import { MapCreditDot } from '@/components/map/MapCreditDot';
import { InkButton } from '@/components/plain/Plain';
import { wideOn } from '@/features/players/positions';
import { colors, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * Community's map for a player with no city (Dec 25, owner: "if they don't pick a city. The map should just be like still
 * there just no city, instead of a smaller card in the top"): the same card, the same size, in the same place, on their
 * part of the world with nobody and no court guessed at, and one button that adds the city. A tap on the map still opens
 * the full one. `cardStyle` is the map card's own look and height, from whoever draws the card (WebMap, NearbyMap).
 */
export function NoCityMap({ cardStyle, onOpenMap }: { cardStyle: StyleProp<ViewStyle>; onOpenMap?: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  // A town on the profile that the search couldn't place: said, never asked for as if there were none.
  const town = useApp().currentUser?.location?.split(',')[0]?.trim();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const wide = size ? wideOn(size.w) : null;
  return (
    <View style={cardStyle} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; const w = Math.round(width); const h = Math.round(height); if (w > 0 && h > 0 && (w !== size?.w || h !== size?.h)) setSize({ w, h }); }}>
      <CourtMapSnapshots />
      {size && wide ? (
        <View style={StyleSheet.absoluteFill}>
          <CourtMapThumb lat={wide.center.lat} lng={wide.center.lng} width={size.w} height={size.h} zoom={wide.zoom} names />
        </View>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Open the map" disabled={!onOpenMap} onPress={onOpenMap} style={StyleSheet.absoluteFill} />
      <MapCreditDot style={styles.credit} />
      <View pointerEvents="box-none" style={styles.foot}>
        <View style={styles.ask}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.words} numberOfLines={3}>{town ? `We couldn’t find ${town} on the map.` : 'See the courts and players in your town.'}</Text>
          <InkButton small label={town ? 'Change my city' : 'Add my city'} onPress={() => router.push('/edit-profile')} />
        </View>
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  credit: { position: 'absolute', right: spacing.md, top: spacing.md },
  foot: { position: 'absolute', left: spacing.md, right: spacing.md, bottom: spacing.md, alignItems: 'center' },
  ask: { width: '100%', maxWidth: 440, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.lg, paddingRight: spacing.md, paddingVertical: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface },
  words: { ...typography.small, color: colors.text, flex: 1 },
});
