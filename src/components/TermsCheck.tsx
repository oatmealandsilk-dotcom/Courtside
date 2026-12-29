import React from 'react';
import { type GestureResponderEvent, StyleSheet, Text, View } from 'react-native';
import { Press } from '@/components/Press';
import Ionicons from '@expo/vector-icons/Ionicons';

import { openLegal } from '@/lib/legal';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography, font } from '@/theme';
import { TextScale } from '@/theme/textScale';

/**
 * The terms, agreed to on purpose, on the sign-up form: a square tick box that
 * starts empty, the documents linked inside the sentence, and the one rule
 * that matters written out underneath.
 *
 * Tapping a link opens the page and nothing else — without stopping it there,
 * a browser would also count the tap as ticking the box.
 */
export function TermsCheck({ checked, onChange, onGuidelines }: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** In place of the community guidelines' own page (setup's birthday page): they are in the sentence too, and this opens them. */
  onGuidelines?: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const open = (page: 'terms' | 'privacy') => (e: GestureResponderEvent) => {
    e.stopPropagation?.();
    openLegal(page);
  };
  return (
    <Press
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      aria-checked={checked}
      accessibilityLabel={onGuidelines ? 'I agree to the Terms of Use, Privacy Policy and Community Guidelines' : 'I agree to the Terms of Use and Privacy Policy'}
      onPress={() => onChange(!checked)}
      hitSlop={6}
      style={styles.row}
    >
      <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={22} color={checked ? colors.brand : colors.textFaint} />
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>
          I agree to the{' '}
          <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="link" onPress={open('terms')} style={styles.link}>Terms of Use</Text>
          {onGuidelines ? ', ' : ' and '}
          <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="link" onPress={open('privacy')} style={styles.link}>Privacy Policy</Text>
          {onGuidelines ? (
            <>
              {' '}and{' '}
              <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="link" onPress={(e) => { e.stopPropagation?.(); onGuidelines(); }} style={styles.link}>Community Guidelines</Text>
            </>
          ) : null}
          .
        </Text>
        <Text style={styles.rule}>CourtSide has no tolerance for objectionable content or abusive users.{onGuidelines ? ' It may feature your posts on its Instagram; switch that off on any post.' : ''}</Text>
      </View>
    </Press>
  );
}

const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.xs },
  words: { flex: 1, gap: 3 },
  label: { ...typography.small, color: colors.text, lineHeight: 19 },
  link: { ...font('700'), color: colors.text, textDecorationLine: 'underline' },
  rule: { ...typography.small, fontSize: 12, lineHeight: 17, color: colors.textFaint },
});
