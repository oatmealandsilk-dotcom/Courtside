import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { useTheme } from '@/theme/ThemeProvider';
import { colors, radius, withAlpha } from '@/theme';

/**
 * The soft tint behind a special alert while it is new (features/notifications/special): green at the left, thinning into a
 * touch of warm gold. The green courts wear their fresher green (their brand's deep one greys out this pale); a city's
 * court wears its own brand colour. See-through, so the row's held colour still shows under it.
 */
export function SpecialTint() {
  const { theme } = useTheme();
  const lead = theme === 'clean' || theme === 'default' || theme === 'night' ? colors.open : colors.brand;
  // Gold over Melbourne's blue goes grey: there it thins into the court's aqua.
  const tail = theme === 'ao' ? withAlpha(colors.cardGlowBottom, 0.3) : withAlpha(colors.sun, 0.12);
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[withAlpha(lead, 0.2), withAlpha(lead, 0.09), tail]}
      locations={[0, 0.45, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0.35 }}
      style={[StyleSheet.absoluteFill, { borderRadius: radius.md }]}
    />
  );
}
