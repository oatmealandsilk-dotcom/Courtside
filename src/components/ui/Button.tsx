import { PRESS_SHRINK } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Tappable } from '@/components/Tappable';
import { buttonShape, colors, spacing, typography } from '@/theme';
import { TextScale, oneLine } from '@/theme/textScale';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface Props {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  /** Looks greyed out like `disabled`, but still takes a tap (to say what is missing). */
  dim?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  full?: boolean;
  /**
   * 'sm': a compact button (34pt tall, a touch more to the finger), as
   * Instagram's Edit profile and Follow, for a row of actions on a card or a
   * profile, where full-size buttons wrap and weigh it down.
   */
  size?: 'md' | 'sm';
  /** A full-size button beside another: its words stay on one line at large text, a little smaller, rather than wrapping. */
  single?: boolean;
  /** What a screen reader says, where the word alone is not enough ("Follow back Rosa Diaz"). Left out: the label. */
  accessibilityLabel?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  dim = false,
  loading = false,
  style,
  full = false,
  size = 'md',
  single = false,
  accessibilityLabel,
}: Props) {
  const styles = useThemedStyles(styleDefinitions);
  const palette = paletteFor(variant);
  const inactive = disabled || loading;
  const faded = inactive || dim;
  // A main button waiting for the form is the sheets' quiet grey (Submit), not a washed-out black: one look for "not yet".
  // A red one the same (Delete my account before the word is typed): a washed-out red outline read as a mistake.
  const waiting = (variant === 'primary' || variant === 'danger') && !loading && faded;

  return (
    <Tappable
      disabled={inactive}
      onPress={onPress}
      // A wide button travelling as far as a small icon looks wobbly.
      scaleTo={PRESS_SHRINK}
      hoverTo={full ? 1.01 : 1.03}
      accessibilityLabel={accessibilityLabel ?? label}
      hitSlop={size === 'sm' ? buttonShape.smallSlop : undefined}
      style={[
        styles.base,
        size === 'sm' && styles.small,
        full && styles.full,
        { backgroundColor: waiting ? colors.surfaceAlt : palette.bg, borderColor: waiting ? 'transparent' : palette.border, opacity: loading ? 0.92 : faded && !waiting ? 0.5 : 1 },
        style,
      ]}
    >
      <View style={styles.inner}>
        {loading ? <CourtSpinner size={size === 'sm' ? 15 : 18} ink={palette.fg} /> : null}
        <Text {...(size === 'sm' ? oneLine(TextScale.TITLE, 0.8) : single ? oneLine(TextScale.TITLE) : { maxFontSizeMultiplier: TextScale.TITLE })} style={[styles.label, size === 'sm' && styles.smallLabel, single && styles.singleLabel, { color: waiting ? colors.textMuted : palette.fg }]} {...(size === 'sm' ? { numberOfLines: 1 } : null)}>{label}</Text>
      </View>
    </Tappable>
  );
}

function paletteFor(variant: Variant): { bg: string; fg: string; border: string } {
  switch (variant) {
    case 'secondary':
      return { bg: colors.surfaceAlt, fg: colors.text, border: colors.borderStrong };
    case 'ghost':
      return { bg: 'transparent', fg: colors.textMuted, border: 'transparent' };
    case 'danger':
      return { bg: 'transparent', fg: colors.danger, border: colors.danger };
    default:
      // Ink, as the sheets' and notes' own button (plain/Plain, SheetForm): one main button everywhere (Dec 26). Green stays
      // for tennis itself (Start, live, the +) and for what is chosen or on.
      return { bg: colors.text, fg: colors.bg, border: 'transparent' };
  }
}

const styleDefinitions = StyleSheet.create({
  // Instagram's shape (Oct 22): a rounded rectangle with Apple's smooth corner, 44pt tall.
  base: {
    minHeight: buttonShape.height,
    paddingVertical: 10,
    paddingHorizontal: spacing.xl,
    borderRadius: buttonShape.radius,
    ...buttonShape.curve,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  full: { alignSelf: 'stretch' },
  small: { paddingVertical: 0, minHeight: buttonShape.smallHeight, borderRadius: buttonShape.smallRadius, paddingHorizontal: spacing.lg },
  smallLabel: { ...typography.smallStrong, fontSize: buttonShape.smallLabel },
  inner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { ...typography.bodyStrong },
  singleLabel: { flexShrink: 1 },
});
