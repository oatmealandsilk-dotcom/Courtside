import { useThemedStyles } from '@/theme/ThemeProvider';
import React from 'react';
import { StyleSheet } from 'react-native';
import { PickBox, PickMark, PickWords } from '@/components/PickEase';
import { SwipePressable } from '@/components/SwipePressable';
import Ionicons from '@expo/vector-icons/Ionicons';

import { colors, radius, spacing, typography } from '@/theme';
import { BrandWash } from './BrandWash';
import { TextScale } from '@/theme/textScale';

interface Props {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  tint?: string;
  ink?: string;
  small?: boolean;
  /** A small icon before the words while chosen (a tick on a match's result). */
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  /**
   * The quiet filter look (Messages, behind UNREAD_LOOK): the chosen chip a soft grey with the words in the text
   * colour, the others outlined on the page with grey words. Overrides tint and ink.
   */
  quiet?: boolean;
}

export function Chip({ label, selected = false, onPress, tint, ink, small = false, icon, quiet = false }: Props) {
  const styles = useThemedStyles(styleDefinitions);
  const background = quiet ? (selected ? colors.surfaceAlt : 'transparent') : selected ? (tint ?? colors.brand) : colors.surfaceAlt;
  const color = quiet ? (selected ? colors.text : colors.textMuted) : selected ? (ink ?? colors.brandInk) : colors.textMuted;

  const body = (
    <PickBox
      style={[
        styles.chip,
        small && styles.small,
        { backgroundColor: background, borderColor: selected ? 'transparent' : colors.border },
      ]}
    >
      <PickMark fill on={selected && !tint && !quiet}><BrandWash radius={radius.chip} /></PickMark>
      {selected && icon ? <Ionicons name={icon} size={small ? 12 : 15} color={color} /> : null}
      <PickWords maxFontSizeMultiplier={TextScale.TITLE} style={[small ? styles.textSmall : styles.text, { color }]} numberOfLines={1}>
        {label}
      </PickWords>
    </PickBox>
  );

  if (!onPress) return body;
  // A small chip is well under a finger's 44 points: a wider reach than it looks
  // (no visual change), and a screen reader hears which one is on.
  return (
    <SwipePressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      // The website reads only the aria form (react-native-web drops accessibilityState).
      aria-selected={selected}
      hitSlop={small ? { top: 10, bottom: 10, left: 4, right: 4 } : 6}
      style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
    >
      {body}
    </SwipePressable>
  );
}

const styleDefinitions = StyleSheet.create({
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.chip,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  small: { paddingHorizontal: spacing.sm, paddingVertical: 4 },
  text: { ...typography.smallStrong },
  textSmall: { ...typography.caption },
});
