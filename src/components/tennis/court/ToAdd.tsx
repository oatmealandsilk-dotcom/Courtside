import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { colors, font } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { useMonthTones } from '@/components/tennis/month/tones';

export interface AddItem { key: string; label: string; spoken: string; onPress: () => void }

/** Everything you have not filled in yet, together in one small place: a word each. One that is filled in leaves here for a part of its own. */
export function ToAdd({ items }: { items: AddItem[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const tones = useMonthTones();
  return (
    <View style={styles.all}>
      {items.map((i) => (
        <Press key={i.key} accessibilityRole="button" accessibilityLabel={i.spoken} hitSlop={4} onPress={i.onPress} style={styles.chip}>
          <Ionicons name="add" size={18} color={tones.link} />
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.word}>{i.label}</Text>
        </Press>
      ))}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  all: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 6 },
  chip: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 3, paddingLeft: 8, paddingRight: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.brandDim },
  word: { ...font('500'), fontSize: 14, lineHeight: 20, color: colors.text },
});
