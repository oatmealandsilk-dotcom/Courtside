import React, { useCallback, useEffect, useState } from 'react';
import { Collapse } from '@/components/ui/Collapse';
import { FoldChevron } from '@/components/ui/FoldChevron';
import { plainList } from '@/components/plain/settingsCard';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';

import { AdminsOnly } from '@/components/AdminsOnly';
import { CourtSpinner } from '@/components/CourtSpinner';
import { Button, EmptyState, Field, Screen } from '@/components/ui';
import type { RatingCheckEntry } from '@/data/types';
import { NOT_VERIFIED, PROOF_LINE, shownUnverified, verifiedMark, wholeUtr } from '@/features/players/ratingProof';
import { goBack } from '@/lib/goBack';
import { relativeTime } from '@/lib/format';
import { confirm } from '@/lib/confirm';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';

const shownRating = (system: string, rating: number) => `${system} ${system === 'ITF' ? Math.round(rating) : rating.toFixed(1)}`;

/**
 * Admin: ratings above the line waiting for a check (Dec 16, owner: "any utr above 10 needs to link their utr or usta
 * profile"; migration 241), beside Coaches in Settings → Admin. Each shows the number the player gave and the link
 * they sent. Open the link by hand, look at the number on that page, then Approve (the number shows on their profile
 * for everyone) or Decline (it stays as it was, and the app asks them, with your note, for a different link). Until then
 * others see a UTR marked "Not verified" and no NTRP at all (migration 250, the owner, Dec 19): every line here says which,
 * by shownUnverified (it called a UTR hidden, sweep Dec 30). CourtSide reads nothing from those sites itself.
 */
export default function AdminRatings() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, actions } = useApp();
  const [checks, setChecks] = useState<RatingCheckEntry[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  // The list didn't come: said as such, never as "No ratings waiting".
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try { setChecks(await actions.loadRatingChecks()); setFailed(false); } catch { setFailed(true); }
  }, [actions]);
  useEffect(() => { if (currentUser?.isAdmin) void load(); }, [currentUser?.isAdmin, load]);

  if (!currentUser?.isAdmin) {
    return <AdminsOnly title="Ratings" />;
  }

  const decide = async (check: RatingCheckEntry, approve: boolean) => {
    setBusy(check.userId);
    setError('');
    try {
      const done = approve ? await actions.approveRating(check) : await actions.declineRating(check, note.trim() || undefined);
      setNote('');
      setOpenId(null);
      await load();
      // After the list, which clears what was said before it (and says so itself when it couldn't load).
      if (!done) setError((said) => said || `That one changed or was already answered, so nothing was ${approve ? 'approved' : 'declined'}. The list is up to date now.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t save. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const waiting = (checks ?? []).filter((c) => c.status === 'pending');
  const unsent = (checks ?? []).filter((c) => c.status === 'needs_link');
  const noLink = unsent.length;
  const unsentShown = unsent.filter((c) => shownUnverified(c.system, c.rating)).length;
  const their = noLink === 1 ? 'Their' : 'Each';
  const meanwhile = unsentShown === noLink ? `${their} UTR shows as “${NOT_VERIFIED}” until it’s approved.`
    : unsentShown ? `A UTR shows as “${NOT_VERIFIED}” until it’s approved, and an NTRP stays hidden.`
      : `${their} number stays hidden until it’s approved.`;

  return (
    <Screen title="Ratings" compactTitle onBack={() => goBack()} onRefresh={load}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>
        {`A UTR above ${PROOF_LINE.UTR} shows as “${NOT_VERIFIED}” until you approve it. An NTRP above ${PROOF_LINE.NTRP} doesn’t show at all until then. Open the player’s link and check the number on that page. UTR shows decimals only to paying members, so for a UTR just match the whole number.`}
      </Text>
      {error ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
      {failed && !checks ? (
        <EmptyState icon="cloud-offline-outline" title="Couldn’t load ratings" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => { setFailed(false); void load(); } }} />
      ) : checks === null ? <View style={styles.wait}><CourtSpinner size={28} /></View> : waiting.length === 0 ? (
        <EmptyState icon="checkmark-done-outline" title="No ratings waiting" body="A rating sent with a link arrives here." />
      ) : (
        <View style={styles.group}>
          {waiting.map((c, index) => {
            const expanded = openId === c.userId;
            const claimed = shownRating(c.system, c.rating);
            const meta = [`@${c.handle}`, c.approved ? `was ${shownRating(c.approved.system, c.approved.rating)}` : '', c.submittedAt ? relativeTime(c.submittedAt) : ''].filter(Boolean).join(' · ');
            return (
              <View key={c.userId} style={[index > 0 && styles.line]}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={`${c.name}, ${claimed}. ${meta}`} onPress={() => { setOpenId(expanded ? null : c.userId); setNote(''); }} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceAlt }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={1}>{c.name || `@${c.handle}`}</Text>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta} numberOfLines={2}>{meta}</Text>
                  </View>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.claimed}>{claimed}</Text>
                  <FoldChevron open={expanded} />
                </Pressable>
                <Collapse open={expanded}>
                  <View style={styles.detail}>
                    <View style={{ gap: 2 }}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.detailLabel}>Their link</Text>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.detailValue} selectable>{c.link}</Text>
                    </View>
                    {c.system === 'UTR' ? (
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.detailValue}>
                        {`Approve if their UTR page says ${wholeUtr(c.rating)}. Their profile will then say “${verifiedMark(c.rating)}”.${Number.isInteger(c.rating) ? ` If it says ${c.rating - 1}, the app may have rounded theirs up: decline, and ask them to enter it again.` : ''}`}
                      </Text>
                    ) : null}
                    <View style={styles.buttons}>
                      {c.link ? <View style={{ flex: 1 }}><Button label="Open profile link" variant="secondary" size="sm" full onPress={() => void Linking.openURL(c.link!)} /></View> : null}
                      <View style={{ flex: 1 }}><Button label="CourtSide profile" variant="secondary" size="sm" full onPress={() => router.push(`/user/${c.userId}`)} /></View>
                    </View>
                    <Field label="Note to them if you decline (optional)" value={note} onChangeText={setNote} multiline minHeight={60} maxLength={300} />
                    <View style={styles.buttons}>
                      <View style={{ flex: 1 }}><Button label="Decline" variant="secondary" disabled={!!busy} full onPress={() => confirm({ title: 'Decline this rating?', message: `${c.name || `@${c.handle}`}’s ${claimed} ${shownUnverified(c.system, c.rating) ? `still shows, as “${NOT_VERIFIED}”` : 'stays hidden'}, and the app asks them for a different link.`, confirmLabel: 'Decline', destructive: true, onConfirm: () => decide(c, false) })} /></View>
                      <View style={{ flex: 1 }}><Button label="Approve" loading={busy === c.userId} disabled={!!busy} full onPress={() => void decide(c, true)} /></View>
                    </View>
                  </View>
                </Collapse>
              </View>
            );
          })}
        </View>
      )}
      {noLink ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.footnote}>{`${noLink} more ${noLink === 1 ? 'player hasn’t' : 'players haven’t'} sent a link yet. ${meanwhile}`}</Text> : null}
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  lead: { ...typography.small, lineHeight: 19, color: colors.textMuted, marginBottom: spacing.md },
  wait: { paddingVertical: 48, alignItems: 'center' },
  error: { ...typography.small, color: colors.danger, marginBottom: spacing.md },
  group: plainList,
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  name: { ...typography.body, ...font('600'), color: colors.text },
  meta: { ...typography.small, color: colors.textMuted, lineHeight: 18 },
  claimed: { ...typography.body, ...font('600'), color: colors.text, fontVariant: ['tabular-nums'] },
  detail: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  detailLabel: { ...typography.caption, color: colors.textFaint, letterSpacing: 0 },
  detailValue: { ...typography.small, color: colors.text, lineHeight: 19 },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  footnote: { ...typography.small, color: colors.textMuted, lineHeight: 18, marginTop: spacing.lg },
});
