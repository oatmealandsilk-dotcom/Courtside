import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { mixHex } from '@/features/activity/zones';
import { colors, font, pageIsDark, readsOn, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale, useLargeText } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

export interface TileItem { key: string; icon: keyof typeof Ionicons.glyphMap; figure: string; line: string; onPress: () => void }

/** What else there is of your tennis, two to a row on the court's pale tint: a figure or a word, and what it is. Each opens its page. */
export function Tiles({ items }: { items: TileItem[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const large = useLargeText();
  const ground = mixHex(colors.bg, colors.brandDim, pageIsDark() ? 0.7 : 0.6);
  // The court's own color where it reads on its tint; the page's ink where it is too light to (Melbourne).
  const ink = readsOn(colors.brand, ground) ? colors.brand : colors.text;
  return (
    <View style={styles.tiles}>
      {items.map((t) => (
        <Pressable key={t.key} accessibilityRole="link" accessibilityLabel={`${t.figure}, ${t.line}`} onPress={t.onPress} style={({ pressed }) => [styles.tile, large && styles.wide, { backgroundColor: ground }, pressed && styles.pressed]}>
          <Ionicons name={t.icon} size={22} color={ink} />
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={[styles.figure, { color: ink }]}>{t.figure}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.line}>{t.line}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: '45%', minWidth: 0, borderRadius: 16, borderCurve: 'continuous', padding: 14 },
  wide: { flexBasis: '100%' },
  pressed: { opacity: PRESS_DIM },
  figure: { ...font('600'), fontSize: 19, lineHeight: 24, letterSpacing: -0.4, marginTop: 10 },
  line: { ...typography.small, lineHeight: 18, color: colors.textMuted, marginTop: 1 },
});
