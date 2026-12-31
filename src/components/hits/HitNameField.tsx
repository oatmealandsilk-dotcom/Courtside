import React from 'react';
import { StyleSheet, type TextInput } from 'react-native';

import { TextBox } from '@/components/ui/TextBox';
import { HIT_NAME_MAX } from '@/features/hits/hitName';
import { TextScale, colors, font } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** What the hit is called, in the sheet's name and note line: never needed. */
export function HitNameField({ value, onChange, inputRef }: { value: string; onChange: (name: string) => void; inputRef?: React.Ref<TextInput> }) {
  const styles = useThemedStyles(styleDefinitions);
  // TextBox, not the phone's bare box: on an iPhone that one's grey example sits low (see there).
  return (
    <TextBox ref={inputRef} value={value} onChangeText={onChange} maxLength={HIT_NAME_MAX} maxFontSizeMultiplier={TextScale.TITLE}
      accessibilityLabel="Name of the hit" placeholder="Name this hit" placeholderTextColor={colors.textFaint}
      autoCapitalize="sentences" returnKeyType="done" submitBehavior="blurAndSubmit" style={styles.name} />
  );
}

const styleDefinitions = StyleSheet.create({
  name: { ...font('500'), fontSize: 19, letterSpacing: -0.4, color: colors.text, minHeight: 44, paddingVertical: 6, paddingHorizontal: 0, outlineStyle: 'none' } as object,
});
