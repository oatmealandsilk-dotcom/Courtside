import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { catchSecondTap } from '@/components/ConfirmHost';
import { RisingSheet, SheetGrabber } from '@/components/RisingSheet';
import { useModalSheetBottom } from '@/lib/modalSheet';
import { colors, radius, spacing, typography } from '@/theme';
import { SHEET_CLOSE_MS } from '@/theme/motion';
import { useThemedStyles } from '@/theme/ThemeProvider';

export interface MenuSheetItem {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  /** A few words under the label, only where the label alone would not say what happens. */
  note?: string;
  /** Red, for what reports, blocks or can't be taken back. */
  danger?: boolean;
  onPress: () => void;
}

/**
 * The "…" menu a page opens from its header: the same sheet a player's
 * profile and a coach question already open (a grabber, an optional small
 * title, one row per choice on hairlines, red for Report and Block). It
 * closes before a row's action runs, so a question asked next should use
 * confirmAfterMenu (or confirmReport / confirmBlock with fromMenu).
 * A row may carry a short note under its label.
 */
export function MenuSheet({ visible, onClose, title, items }: { visible: boolean; onClose: () => void; title?: string; items: MenuSheetItem[] }) {
  const styles = useThemedStyles(styleDefinitions);
  // Clears Android's navigation bar, and a message meanwhile shows as the phone's own alert (modalSheet).
  const bottom = useModalSheetBottom(visible, spacing.xxl);
  return (
    // Rises from the bottom as the dim fades in, and drops away on close (RisingSheet, Oct 22).
    <RisingSheet visible={visible} onClose={onClose} closeLabel="Close menu" pullWhole sheetStyle={[styles.sheet, { paddingBottom: bottom }]}>
      <SheetGrabber style={styles.grabber} />
      {title ? <Text style={styles.title} numberOfLines={1}>{title}</Text> : null}
      {items.map((item, index) => (
        <Pressable
          key={item.label}
          accessibilityRole="button"
          accessibilityLabel={item.note ? `${item.label}. ${item.note}` : undefined}
          // The second tap of a double tap on a row lands on nothing once the sheet has gone (catchSecondTap).
          onPress={() => { onClose(); item.onPress(); catchSecondTap(SHEET_CLOSE_MS); }}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <Ionicons name={item.icon} size={21} color={item.danger ? colors.danger : colors.text} />
          {/* The words own the hairline, so it starts at the label, past the icon, as the phone's own lists do. */}
          <View style={[styles.words, index > 0 && styles.border]}>
            <Text style={[styles.label, item.danger && styles.danger]}>{item.label}</Text>
            {item.note ? <Text style={styles.note}>{item.note}</Text> : null}
          </View>
        </Pressable>
      ))}
    </RisingSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingBottom: spacing.xxl,
    paddingTop: spacing.sm,
  },
  grabber: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing.md },
  title: { ...typography.caption, color: colors.textFaint, textAlign: 'center', paddingBottom: spacing.sm, paddingHorizontal: spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingLeft: spacing.xl },
  border: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surfaceAlt },
  label: { ...typography.body, color: colors.text },
  // The row's padding is the words', so their hairline runs from the label to the sheet's edge; at least the icon's
  // height (21) inside it, so a row stands exactly as tall as it did.
  words: { flex: 1, minWidth: 0, minHeight: 21 + spacing.lg * 2, justifyContent: 'center', gap: 2, paddingVertical: spacing.lg, paddingRight: spacing.xl },
  note: { ...typography.small, color: colors.textMuted },
  danger: { color: colors.danger },
});
