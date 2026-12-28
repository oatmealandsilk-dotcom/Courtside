import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { goBack } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';

import { FoldList } from '@/components/ui/Fold';
import { Press } from '@/components/Press';
import { Avatar, Screen } from '@/components/ui';
import { plainList } from '@/components/plain/settingsCard';
import { Lingering, SigningInAs } from '@/components/SigningInAs';
import { useLeave } from '@/components/LeaveCurtain';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { leaveGently } from '@/components/SignOutCurtain';
import { leaveOnPurpose } from '@/features/guest/leaving';
import { confirm } from '@/lib/confirm';

/**
 * The logins remembered on this device, Instagram-style: tap one to become
 * it, no password. Adding one goes through the normal sign-in screen.
 */
export default function Accounts() {
  const styles = useThemedStyles(styleDefinitions);
  const { savedAccounts, currentUserId, actions } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const { leave, curtain } = useLeave();
  const [error, setError] = useState('');
  // The account row under a finger, tinted whole as Settings' rows are (its × to the right is a button of its own).
  const [pressing, setPressing] = useState<string | null>(null);

  const pick = async (id: string) => {
    if (id === currentUserId || busy) return;
    setBusy(id);
    setError('');
    try {
      await actions.switchAccount(id);
      leave(() => router.replace('/'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not switch accounts.');
      setBusy(null);
    }
  };
  const switchingTo = busy ? savedAccounts.find((a) => a.id === busy) ?? null : null;

  return (
    <>
    <Screen title="Accounts" compactTitle onBack={() => goBack()}>
      <Text style={styles.lead}>Logins saved on this device. Tap one to switch. No password needed.</Text>
      <View style={styles.card}>
        {/* A login taken off folds away, and the rows under it glide up. */}
        <FoldList items={savedAccounts} keyOf={(account) => account.id} render={(account, index) => {
          const current = account.id === currentUserId;
          return (
            <View style={[styles.row, index > 0 && styles.rowBorder, pressing === account.id && styles.rowPressed]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={current ? `${account.name}, logged in` : `Switch to ${account.name}`}
                onPress={() => pick(account.id)}
                onPressIn={() => setPressing(account.id)}
                onPressOut={() => setPressing((was) => (was === account.id ? null : was))}
                disabled={current || !!busy}
                style={styles.who}
              >
                <Avatar name={account.name || account.handle || '?'} seed={account.id} uri={account.avatarUrl} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{account.name || account.handle || account.email || 'Account'}</Text>
                  <Text style={styles.meta}>{account.handle ? `@${account.handle}` : account.email ?? ''}{current ? ' · logged in' : ''}</Text>
                </View>
                {busy === account.id ? <Text style={styles.meta}>Switching…</Text> : current ? <Ionicons name="checkmark-circle" size={22} color={colors.brand} /> : null}
              </Pressable>
              {!current ? (
                <Press accessibilityRole="button" accessibilityLabel={`Remove ${account.name} from this device`} onPress={() => confirm({ title: 'Remove this login?', message: `${account.handle ? `@${account.handle}` : 'It'} comes off this device until you log in again.`, confirmLabel: 'Remove', destructive: true, onConfirm: () => actions.forgetSavedAccount(account.id) })} hitSlop={8} style={styles.remove}>
                  <Ionicons name="close" size={18} color={colors.textFaint} />
                </Press>
              ) : null}
            </View>
          );
        }} />
        {/* Adding means signing in as someone else: this login is kept in the list, but has to step aside first. */}
        <Pressable accessibilityRole="button" accessibilityLabel="Add an account" onPress={() => leaveGently(() => { leaveOnPurpose('/sign-in?add=1'); actions.signOut({ keepLogin: true }); router.replace('/sign-in?add=1'); })} style={({ pressed }) => [styles.row, savedAccounts.length > 0 && styles.rowBorder, pressed && styles.rowPressed]}>
          <View style={styles.plus}><Ionicons name="add" size={22} color={colors.brand} /></View>
          <Text style={[styles.name, { flex: 1 }]}>Add account</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.note}>Removing a login here only forgets it on this device. Logging out of all devices, in the account center, forgets it everywhere.</Text>
    </Screen>
    <Lingering value={switchingTo}>{(a) => <SigningInAs name={a.name} handle={a.handle} avatarUrl={a.avatarUrl} seed={a.id} />}</Lingering>
    {curtain}
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  lead: { ...typography.small, color: colors.textMuted, lineHeight: 20, paddingBottom: spacing.lg },
  card: plainList,
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 60 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  // Dec 22 polish: a name in a row is body at 500 and 16 (DESIGN; PersonRow's), not body-strong.
  name: { ...typography.body, ...font('500'), fontSize: 16, color: colors.text },
  meta: { ...typography.small, color: colors.textFaint },
  remove: { padding: 6 },
  plus: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  error: { ...typography.small, color: colors.danger, paddingTop: spacing.md },
  note: { ...typography.small, color: colors.textFaint, lineHeight: 18, paddingTop: spacing.lg },
});
