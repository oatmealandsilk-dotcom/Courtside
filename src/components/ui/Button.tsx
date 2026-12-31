import { PRESS_SHRINK } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React from 'react';
import {
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { CourtSpinner } from '@/components/CourtSpinner';
import { PickBox, PickWords } from '@/components/PickEase';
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
  const own = StyleSheet.flatten(style);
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
        { opacity: loading ? 0.92 : faded && !waiting ? 0.5 : 1 },
        style,
        own?.backgroundColor ? { backgroundColor: 'transparent' } : null,
      ]}
    >
      {/* Its fill and edge, on a layer of their own under the words, so they ease from waiting to ready (and from Follow to Following) instead of changing in one frame. */}
      <PickBox pointerEvents="none" style={[styles.fill, size === 'sm' && styles.smallFill, { backgroundColor: waiting ? colors.surfaceAlt : own?.backgroundColor ?? palette.bg, borderColor: waiting ? 'transparent' : own?.borderColor ?? palette.border }]} />
      <View style={styles.inner}>
        {loading ? <CourtSpinner size={size === 'sm' ? 15 : 18} ink={palette.fg} /> : null}
        <PickWords {...(size === 'sm' ? oneLine(TextScale.TITLE, 0.8) : single ? oneLine(TextScale.TITLE) : { maxFontSizeMultiplier: TextScale.TITLE })} style={[styles.label, size === 'sm' && styles.smallLabel, single && styles.singleLabel, { color: waiting ? colors.textMuted : palette.fg }]} {...(size === 'sm' ? { numberOfLines: 1 } : null)}>{label}</PickWords>
      </View>
    </Tappable>
  );
}

function paletteFor(variant: Variant): { bg: string; fg: string; border: string } {
  switch (variant) {
    case 'secondary':
      // The quiet grey of every second button, with no line round it (InkButton's quiet tone, and the compact buttons beside things).
      return { bg: colors.surfaceAlt, fg: colors.text, border: 'transparent' };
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
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Over the base's own clear border, so its edge lies exactly on the button's.
  fill: { position: 'absolute', top: -1, left: -1, right: -1, bottom: -1, borderWidth: 1, borderRadius: buttonShape.radius, ...buttonShape.curve },
  smallFill: { borderRadius: buttonShape.smallRadius },
  full: { alignSelf: 'stretch' },
  small: { paddingVertical: 0, minHeight: buttonShape.smallHeight, borderRadius: buttonShape.smallRadius, paddingHorizontal: spacing.lg },
  smallLabel: { ...typography.smallStrong, fontSize: buttonShape.smallLabel },
  inner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { ...typography.bodyStrong },
  singleLabel: { flexShrink: 1 },
});
