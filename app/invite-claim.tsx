import React, { useCallback, useEffect, useState } from 'react';
import { Press } from '@/components/Press';
import { plainList } from '@/components/plain/settingsCard';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Avatar, EmptyState, Screen } from '@/components/ui';
import type { ReferralCandidate } from '@/data/types';
import { relativeAgo } from '@/lib/format';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale } from '@/theme/textScale';
import { buttonShape, colors, radius, spacing, typography } from '@/theme';

/**
 * "Who did you bring?" (Dec 22, owner; migration 263). Affiliates only: the adults who joined CourtSide in the last 3
 * days and have nobody saved as their inviter. Tap "I brought them" on the one you brought; they get a notification
 * asking whether you did. Only their yes counts. A no is final: that person can never be claimed by you again, and an
 * affiliate with 5 no's is flagged for the owner to look at.
 */
export default function InviteClaim() {
  const styles = useThemedStyles(styleDefinitions);
  const { actions, currentUserId } = useApp();
  // undefined: loading; null: not an affiliate (or no server list yet).
  const [people, setPeople] = useState<ReferralCandidate[] | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  // One that fails never says "not an affiliate", and leaves a list already here as it was.
  const load = useCallback(async () => {
    try { setPeople(await actions.fetchReferralCandidates()); setFailed(false); return true; } catch { setFailed(true); return false; }
  }, [actions]);
  // Once signed in: opened straight from a link, the account is still loading on the first draw.
  useEffect(() => { if (currentUserId) void load(); }, [currentUserId, load]);

  const claim = async (p: ReferralCandidate) => {
    if (busy) return;
    const name = p.name?.trim().split(/\s+/)[0] || `@${p.handle}`;
    setBusy(p.id);
    const out = await actions.claimReferralOf(p.id);
    setBusy(null);
    if (out === 'ok') {
      haptics.landed();
      setPeople((list) => list?.map((x) => (x.id === p.id ? { ...x, status: 'pending' } : x)));
      showToast({ title: `Asked ${name}`, body: 'They get a notification to confirm you brought them.', icon: 'paper-plane-outline' });
      return;
    }
    haptics.reject();
    if (out === 'declined') setPeople((list) => list?.map((x) => (x.id === p.id ? { ...x, status: 'declined' } : x)));
    else if (out === 'already') setPeople((list) => list?.map((x) => (x.id === p.id ? { ...x, status: x.status ?? 'pending' } : x)));
    else if (out === 'gone') setPeople((list) => list?.filter((x) => x.id !== p.id));
    showToast(out === 'limit'
      ? { title: 'That’s a lot of claims for one day', body: 'Try again tomorrow.', icon: 'time-outline' }
      : out === 'gone'
        // The server says 'gone' for all of these (an inviter saved meanwhile, a private or closed account, more than 3 days
        // here) and not which, so the words are true of each (sweep Dec 30).
        ? { title: `${name} can’t be claimed anymore`, body: 'They may have an inviter already, or their account isn’t open to claims.', icon: 'information-circle-outline' }
        : out === 'not-affiliate'
          ? { title: 'Only affiliates can claim players', icon: 'lock-closed-outline' }
          : out === 'declined' || out === 'already'
            ? { title: out === 'declined' ? `${name} already said no` : `${name} has already been asked`, icon: 'information-circle-outline' }
            : { title: 'That didn’t go through', body: 'Check your connection and try again.', icon: 'alert-circle-outline' });
  };

  if (people === undefined && failed) {
    return (
      <Screen title="Who did you bring?" compactTitle onBack={() => goBack()} onRefresh={load}>
        <EmptyState icon="cloud-offline-outline" title="Couldn’t load this" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => { setFailed(false); void load(); } }} />
      </Screen>
    );
  }
  if (people === undefined) {
    return <Screen title="Who did you bring?" compactTitle onBack={() => goBack()}><View style={styles.loading}><CourtSpinner /></View></Screen>;
  }
  if (people === null) {
    return (
      <Screen title="Who did you bring?" compactTitle onBack={() => goBack()}>
        <EmptyState icon="lock-closed-outline" title="For affiliates" body="Affiliates can claim the players they brought here." />
      </Screen>
    );
  }

  return (
    <Screen title="Who did you bring?" compactTitle onBack={() => goBack()} onRefresh={load}>
      <View style={styles.body}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>
          People who joined in the last 3 days without anyone’s code. Tap the one you brought and they’ll be asked to confirm. Only their yes counts.
        </Text>

        {people.length ? (
          <View style={styles.list}>
            {people.map((p, i) => {
              const name = p.name || `@${p.handle}`;
              const st = p.status;
              const stWord = st === 'pending' ? 'Waiting' : st === 'accepted' ? 'Yours' : st === 'declined' ? 'Said no' : st === 'closed' ? 'Taken' : '';
              return (
                <View key={p.id} style={styles.person}>
                  <Avatar name={p.name || p.handle} seed={p.id} uri={p.avatarUrl} size={40} style={styles.personAvatar} />
                  <View style={[styles.personBody, i > 0 && styles.rowLine]}>
                    <Press accessibilityRole="link" accessibilityLabel={`${name}, open profile`} onPress={() => router.push(`/user/${p.id}`)} style={styles.personWords}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.personName} numberOfLines={1}>{name}</Text>
                      {/* The time first: on a small phone a long handle gives way, never when they joined. */}
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.personNote} numberOfLines={1}>{`Joined ${relativeAgo(p.joinedAt)}`}{p.name ? ` · @${p.handle}` : ''}</Text>
                    </Press>
                    {st ? (
                      <View style={[styles.pill, st === 'accepted' && styles.pillOn, st === 'declined' && styles.pillNo]} accessible accessibilityLabel={stWord}>
                        {st === 'accepted' ? <Ionicons name="checkmark-circle" size={14} color={colors.brand} /> : null}
                        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.pillText, st === 'accepted' && styles.pillOnText]}>{stWord}</Text>
                      </View>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`I brought ${name}`}
                        accessibilityState={{ busy: busy === p.id, disabled: !!busy }}
                        disabled={!!busy}
                        hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                        onPress={() => void claim(p)}
                        style={({ pressed }) => [styles.claim, (pressed || (!!busy && busy !== p.id)) && styles.claimDim]}
                      >
                        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.claimText, busy === p.id && styles.hidden]}>I brought them</Text>
                        {busy === p.id ? <View style={styles.spinOver}><ActivityIndicator size="small" color={colors.text} /></View> : null}
                      </Pressable>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <EmptyState icon="people-outline" title="No one new right now" body="People who join show up here for 3 days." />
        )}

        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.foot}>
          Once someone says no, you can’t claim them again. Claims that keep getting a no are looked at by CourtSide.
        </Text>
      </View>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  loading: { paddingTop: spacing.xxl, alignItems: 'center' },
  body: { paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.lg },
  // Dec 22 polish: the page's one muted line, set as every page Settings opens sets it (small, 20 line height): at
  // body size with no line height its three lines sat cramped under the title.
  lead: { ...typography.small, lineHeight: 20, color: colors.textMuted },
  // The affiliate page's own list (AffiliateDashboard's "Your players"): one card, rows with a hairline from the name.
  list: plainList,
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.lg },
  personAvatar: { marginVertical: 12 },
  personBody: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'stretch', paddingVertical: 10, paddingRight: spacing.md },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  personWords: { flex: 1, minWidth: 0, gap: 1 },
  personName: { ...typography.bodyStrong, color: colors.text },
  personNote: { ...typography.small, color: colors.textMuted },
  claim: { height: buttonShape.smallHeight, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  claimDim: { opacity: 0.6 },
  claimText: { ...typography.smallStrong, color: colors.text },
  hidden: { opacity: 0 },
  spinOver: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 28, paddingHorizontal: 10, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  pillOn: { backgroundColor: colors.brandDim, borderColor: colors.brandDim, paddingLeft: 7 },
  pillNo: { opacity: 0.7 },
  pillText: { ...typography.smallStrong, color: colors.textMuted },
  pillOnText: { color: colors.text },
  // On the lead's edge, with room between its two lines (Dec 22 polish).
  foot: { ...typography.small, lineHeight: 19, color: colors.textFaint },
});
