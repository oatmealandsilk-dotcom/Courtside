import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { openAppPage, type AppPage } from '@/features/search/appPages';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';

/**
 * CourtSide's own pages among what a search found (features/search/appPages): Settings' rows, each with the way there by
 * hand under it. Rows run edge to edge in a page with the usual side room (`inset`, on by default).
 */
export function AppPageRows({ pages, inset = true, onOpen }: { pages: AppPage[]; inset?: boolean; onOpen?: (page: AppPage) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={inset ? styles.edge : undefined}>
      {pages.map((page, i) => (
        <Pressable
          key={page.key}
          accessibilityRole="link"
          accessibilityLabel={`${page.label}. ${page.where}`}
          onPress={() => { onOpen?.(page); openAppPage(page); }}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <View style={styles.lead}><Ionicons name={page.icon} size={20} color={colors.textMuted} /></View>
          <View style={[styles.body, i > 0 && styles.line]}>
            <View style={styles.words}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label} numberOfLines={2}>{page.label}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.where} numberOfLines={1}>{page.where}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  edge: { marginHorizontal: -spacing.lg },
  row: { flexDirection: 'row', alignItems: 'stretch', paddingLeft: spacing.lg },
  pressed: { backgroundColor: colors.surfaceAlt },
  lead: { width: 26, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 56, paddingVertical: 10, paddingRight: spacing.lg },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  words: { flex: 1, gap: 1 },
  label: { ...typography.body, color: colors.text },
  where: { ...typography.small, color: colors.textMuted },
});
