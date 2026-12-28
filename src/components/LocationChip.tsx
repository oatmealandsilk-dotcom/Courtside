import { useThemedStyles } from '@/theme/ThemeProvider';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Press } from '@/components/Press';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { webHitArea } from '@/lib/webHitArea';

import { colors, typography } from '@/theme';

/** "Add location" is one 16pt line of small words: this much more above and below makes it 44 to tap. */
const ADD_SLOP = { top: 14, bottom: 14, left: 8, right: 8 };

/**
 * Where a post was, kept small: a link at the right end of the caption's
 * label ("Add location"), which becomes the place once one is picked, with
 * an × to take it off. Tapping it opens the Add location page.
 */
export function LocationLink({ value, onPress, onClear, court = false }: { value: string; onPress: () => void; onClear: () => void; /** The location is a tagged court: the court mark instead of the pin. */ court?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  if (!value) {
    return (
      // 44 tall to a finger: the slop on an iPhone, padding taken back by margins on the website (it ignores hitSlop).
      <Press reach={false} accessibilityRole="button" accessibilityLabel="Add location" hitSlop={ADD_SLOP} onPress={onPress} style={[styles.link, webHitArea(ADD_SLOP.top, ADD_SLOP.left)]}>
        <Ionicons name="location-outline" size={14} color={colors.brand} />
        <Text style={styles.linkText}>Add location</Text>
      </Press>
    );
  }
  return (
    <View style={styles.link}>
      <Press accessibilityRole="button" accessibilityLabel={`Location: ${value}. Tap to change it`} hitSlop={8} onPress={onPress} style={styles.set}>
        {court ? <CourtGlyph size={13} color={colors.brand} /> : <Ionicons name="location" size={14} color={colors.brand} />}
        <Text style={styles.setText} numberOfLines={1}>{value}</Text>
      </Press>
      <Press accessibilityRole="button" accessibilityLabel="Remove location" hitSlop={10} onPress={onClear}>
        <Ionicons name="close-circle" size={16} color={colors.textFaint} />
      </Press>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  linkText: { ...typography.small, color: colors.brand },
  set: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  setText: { ...typography.smallStrong, color: colors.text, flexShrink: 1 },
  // One small panel: the search line, then the places under it.
});
