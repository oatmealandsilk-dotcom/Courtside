import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Avatar, EmptyState, Screen } from '@/components/ui';
import type { AdminReferralRow } from '@/data/types';
import { relativeTime } from '@/lib/format';
import { goBack } from '@/lib/goBack';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale } from '@/theme/textScale';
import { colors, radius, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';

/**
 * Referral claims, for admins (Dec 22, owner: "if someone gets declined too many times that they will be flagged and
 * then I could see that"; migration 263). Every affiliate who has claimed someone: how many claims, how many said yes,
 * how many said no and who. Flagged ones (5 no's) lead, marked in red.
 */
export default function AdminReferrals() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, actions } = useApp();
  const [rows, setRows] = useState<AdminReferralRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await actions.fetchAdminReferralClaims());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the claims.');
    }
  }, [actions]);
  useEffect(() => { if (currentUser?.isAdmin) void load(); }, [currentUser?.isAdmin, load]);

  if (!currentUser?.isAdmin) {
    return <Screen title="Referral claims" compactTitle onBack={() => goBack()}><EmptyState icon="lock-closed-outline" title="Admins only" /></Screen>;
  }
  const flagged = rows?.filter((r) => r.flaggedAt).length ?? 0;

  return (
    <Screen title="Referral claims" compactTitle onBack={() => goBack()} onRefresh={load}>
      <View style={styles.body}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {rows === null && !error ? (
          <View style={styles.loading}><CourtSpinner /></View>
        ) : rows && rows.length ? (
          <>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>
              {flagged ? `${flagged} flagged. ` : 'Nobody flagged. '}Affiliates are flagged once 5 people say they didn’t invite them.
            </Text>
            <View style={styles.list}>
              {rows.map((r, i) => {
                const name = r.name || `@${r.handle}`;
                const counts = [`${r.claims} ${r.claims === 1 ? 'claim' : 'claims'}`, `${r.accepted} yes`, `${r.declined} no`, r.pending ? `${r.pending} waiting` : ''].filter(Boolean).join(' · ');
                return (
                  <Pressable
                    key={r.id}
                    accessibilityRole="link"
                    accessibilityLabel={`${name}${r.flaggedAt ? ', flagged' : ''}. ${counts}. Open profile`}
                    onPress={() => router.push(`/user/${r.id}`)}
                    style={({ pressed }) => [styles.person, pressed && styles.pressed]}
                  >
                    <Avatar name={r.name || r.handle} seed={r.id} uri={r.avatarUrl} size={40} style={styles.avatar} />
                    <View style={[styles.personBody, i > 0 && styles.rowLine]}>
                      <View style={styles.top}>
                        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={1}>{name}</Text>
                        {r.flaggedAt ? (
                          <View style={styles.flag}>
                            <Ionicons name="flag" size={12} color={colors.danger} />
                            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.flagText}>Flagged</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note} numberOfLines={1}>{counts}</Text>
                      {r.saidNo.length ? (
                        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note} numberOfLines={2}>{`Said no: ${r.saidNo.map((h) => `@${h}`).join(', ')}`}</Text>
                      ) : null}
                      {r.flaggedAt ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.flagWhen}>{`Flagged ${relativeTime(r.flaggedAt)}`}</Text> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : rows ? (
          <EmptyState icon="person-add-outline" title="No claims yet" body="When an affiliate says they brought someone, they show up here." />
        ) : null}
      </View>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  body: { paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.lg },
  loading: { paddingTop: spacing.xxl, alignItems: 'center' },
  // Dec 22 polish: the page's one muted line at the size every other admin page uses for it (Ratings, Removed, Links).
  lead: { ...typography.small, lineHeight: 19, color: colors.textMuted },
  error: { ...typography.small, color: colors.danger },
  list: { borderRadius: corner(20), borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  person: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingLeft: spacing.lg },
  pressed: { backgroundColor: colors.surfaceAlt },
  avatar: { marginTop: 12 },
  personBody: { flex: 1, minWidth: 0, paddingVertical: 12, paddingRight: spacing.lg, gap: 2 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 24 },
  name: { ...typography.bodyStrong, color: colors.text, flexShrink: 1 },
  note: { ...typography.small, color: colors.textMuted },
  flag: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 22, paddingHorizontal: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.danger },
  flagText: { ...typography.smallStrong, color: colors.danger },
  flagWhen: { ...typography.small, color: colors.danger },
});
