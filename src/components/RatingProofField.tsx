import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/ui';
import type { RatingClaim } from '@/data/types';
import { PROOF_LINK_BAD, PROOF_LINK_MAX, declinedWords, proofLinkKept, proofLinkOk, proofNote } from '@/features/players/ratingProof';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';

/**
 * The link box for a rating above the line, never required (features/players/ratingProof), right under the rating wherever it is
 * typed: sign-up, Edit profile, and the Profile card's own page. One plain line under it says why, or where the check
 * stands, or what is wrong with what was typed. 'stack' sets a small label over the box (sign-up and its edit
 * steps); 'row' is one row of an inset list, its label beside the box (Edit profile).
 */
export function RatingProofField({ value, onChangeText, claim, system, variant = 'stack' }: {
  value: string;
  onChangeText: (next: string) => void;
  /** Your own check, when one is open: the line under the box says where it stands. */
  claim?: RatingClaim;
  /** The scale the number is on: what others see meanwhile differs (ratingProof: SHOWN_UNVERIFIED). */
  system: string | undefined;
  variant?: 'stack' | 'row';
}) {
  const styles = useThemedStyles(styleDefinitions);
  const typed = value.trim() !== '';
  const bad = typed && !proofLinkOk(value);
  const sent = !!claim?.link && typed && proofLinkKept(value) === claim.link;
  const line = bad ? PROOF_LINK_BAD
    : claim?.status === 'declined' && !typed ? `Not approved. ${declinedWords(claim.note)}`
    : sent && claim?.status === 'pending' ? (system === 'UTR' ? 'We’re checking it. Until then, it shows as “Not verified”.' : 'We’re checking it. Until then, your profile doesn’t show the number.')
    : proofNote(system);
  const box = (
    <Field
      row={variant === 'row'}
      accessibilityLabel="UTR or USTA profile link"
      value={value}
      onChangeText={onChangeText}
      placeholder="app.utrsports.net/profiles/…"
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="url"
      keyboardType="url"
      maxLength={PROOF_LINK_MAX}
    />
  );
  const note = (
    <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityLiveRegion="polite" style={[styles.note, variant === 'row' && styles.noteRow, bad && styles.bad]}>
      {line}
    </Text>
  );
  if (variant === 'row') {
    return (
      <View>
        <View style={styles.row}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowLabel}>Link</Text>
          <View style={styles.rowBox}>{box}</View>
        </View>
        {note}
      </View>
    );
  }
  return (
    <View style={styles.stack}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>UTR or USTA profile link</Text>
      {box}
      {note}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  stack: { gap: spacing.sm, marginTop: spacing.md },
  // The sign-up's small label over a box (onboarding's v2SmallLabel).
  label: { ...typography.small, fontSize: 13, color: colors.textMuted },
  note: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  bad: { color: colors.danger },
  // Edit profile's inset list: label 88 wide, as its other rows (and LocationField's Town) draw it.
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: spacing.lg },
  rowLabel: { ...typography.body, color: colors.textMuted, width: 88 },
  rowBox: { flex: 1, minWidth: 0 },
  noteRow: { paddingLeft: spacing.lg + 88, paddingRight: spacing.lg, paddingBottom: spacing.md, marginTop: -4 },
});
