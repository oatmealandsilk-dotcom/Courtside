import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { Field } from '@/components/ui';
import type { ShopCode } from '@/data/types';
import * as haptics from '@/lib/haptics';
import { colors, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { checkCode } from './codes';

/**
 * "Have a code?" on a piece's page: a quiet line until tapped, then a box with Apply. Once a code works it says whose it
 * is and what it takes off, with Remove. The server says whether a code works; nothing is guessed here.
 */
export function CodeBox({ value, onChange }: { value: ShopCode | null; onChange: (code: ShopCode | null) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState('');

  if (value) {
    return (
      <View style={styles.row}>
        <Ionicons name="pricetag-outline" size={18} color={colors.brand} />
        <View style={styles.words}>
          <Text style={styles.strong}>{`${value.discountPercent}% off with ${value.code}`}</Text>
          <Text style={styles.muted} numberOfLines={1}>{`${value.name} earns a share`}</Text>
        </View>
        <Press accessibilityRole="button" accessibilityLabel="Remove the code" hitSlop={10} onPress={() => { onChange(null); setOpen(false); setTyped(''); }}>
          <Text style={styles.action}>Remove</Text>
        </Press>
      </View>
    );
  }
  if (!open) {
    return (
      <Press accessibilityRole="button" hitSlop={8} onPress={() => setOpen(true)} style={styles.ask}>
        <Text style={styles.action}>Have a code?</Text>
      </Press>
    );
  }
  const apply = async () => {
    if (busy || !typed.trim()) return;
    setBusy(true);
    setWrong('');
    const r = await checkCode(typed);
    setBusy(false);
    if (typeof r === 'string') { setWrong(r); return; }
    haptics.commit();
    onChange(r);
  };
  return (
    <View style={styles.box}>
      <Field soft edged accessibilityLabel="Code" placeholder="A CourtSide player’s code" value={typed} maxLength={60} autoCapitalize="none" autoCorrect={false}
        onChangeText={(v) => { setTyped(v); setWrong(''); }} onSubmitEditing={() => void apply()} insideRightWidth={76}
        insideRight={busy ? <View style={styles.apply}><ActivityIndicator size="small" color={colors.textMuted} /></View> : (
          <Press accessibilityRole="button" accessibilityLabel="Apply the code" accessibilityState={{ disabled: !typed.trim() }} disabled={!typed.trim()} hitSlop={8} onPress={() => void apply()} style={styles.apply}>
            <Text style={[styles.action, !typed.trim() && styles.waiting]}>Apply</Text>
          </Press>
        )} />
      {wrong ? <Text accessibilityLiveRegion="polite" style={styles.wrong}>{wrong}</Text> : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  words: { flex: 1, minWidth: 0 },
  strong: { ...typography.bodyStrong, color: colors.text },
  muted: { ...typography.small, color: colors.textMuted },
  ask: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  action: { ...typography.smallStrong, color: colors.brand },
  waiting: { color: colors.textFaint },
  box: { gap: spacing.sm },
  // The box's own height, so Apply sits on the words' line.
  apply: { height: 52, minWidth: 56, alignItems: 'center', justifyContent: 'center' },
  wrong: { ...typography.small, color: colors.danger },
});
