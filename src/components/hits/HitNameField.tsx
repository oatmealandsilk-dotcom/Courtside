import React from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { HIT_NAME_MAX } from '@/features/hits/hitName';
import { TextScale, colors, font } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** What the hit is called, typed straight onto the top of the sheet: always there, never needed, nothing to open. */
export function HitNameField({ value, onChange, onFocus }: { value: string; onChange: (name: string) => void; onFocus?: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <TextInput value={value} onChangeText={onChange} onFocus={onFocus} maxLength={HIT_NAME_MAX} maxFontSizeMultiplier={TextScale.TITLE}
      accessibilityLabel="Name of the hit" placeholder="Name this hit" placeholderTextColor={colors.textFaint}
      autoCapitalize="sentences" returnKeyType="done" submitBehavior="blurAndSubmit" style={styles.name} />
  );
}

const styleDefinitions = StyleSheet.create({
  name: { ...font('500'), fontSize: 21, letterSpacing: -0.4, color: colors.text, minHeight: 44, paddingVertical: 6, paddingHorizontal: 2, outlineWidth: 0 },
});
