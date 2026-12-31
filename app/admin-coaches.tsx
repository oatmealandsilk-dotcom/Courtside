import React, { useCallback, useEffect, useState } from 'react';
import { Collapse } from '@/components/ui/Collapse';
import { FoldChevron } from '@/components/ui/FoldChevron';
import { plainList } from '@/components/plain/settingsCard';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { AdminsOnly } from '@/components/AdminsOnly';
import { CourtSpinner } from '@/components/CourtSpinner';
import { Button, EmptyState, Field, Screen, SegmentedControl } from '@/components/ui';
import { remote } from '@/data/remote';
import type { CoachApplication } from '@/data/types';
import { goBack } from '@/lib/goBack';
import { relativeTime } from '@/lib/format';
import { SPECIALTY_LABEL } from '@/features/coaching/bookings';
import { useApp } from '@/store/AppContext';
import { confirm } from '@/lib/confirm';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { corner } from '@/theme/look';

/** Goes with an approval sent without a note: the alert alone never said that a coach turns their own page on (Dec 31). */
const TURN_ON_NOTE = 'One thing left: turn on your page in your Coach studio so players can find you.';

type Payments = { stripe: boolean; live: boolean; webhook: boolean; feePercent: number } | 'off' | 'failed' | null;

/**
 * Admin: coach applications, with everything the applicant sent and the two
 * answers (approve makes them a coach with a studio; decline tells them).
 * At the top, whether payments are set up, and the one button that finishes it.
 */
export default function AdminCoaches() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, actions, coaches } = useApp();
  const [tab, setTab] = useState<'waiting' | 'decided'>('waiting');
  const [apps, setApps] = useState<CoachApplication[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const [payments, setPayments] = useState<Payments>(null);

  const load = useCallback(async () => {
    setError('');
    try { setApps(await actions.loadAllApplications()); setFailed(false); } catch { setFailed(true); }
    try { setPayments(await remote.paymentsAdminStatus()); } catch (e) {
      // 'off' only when the server says so; a call that failed leaves what was known.
      const off = (e as { off?: boolean }).off === true;
      setPayments((was) => (off ? 'off' : was ?? 'failed'));
    }
  }, [actions]);
  useEffect(() => { if (currentUser?.isAdmin) void load(); }, [currentUser?.isAdmin, load]);

  if (!currentUser?.isAdmin) {
    return <AdminsOnly title="Coaches and payments" />;
  }

  const decide = async (app: CoachApplication, approve: boolean) => {
    setBusy(app.id);
    setError('');
    try {
      if (approve) await actions.approveCoachApplication(app.id, note.trim() || TURN_ON_NOTE);
      else await actions.rejectCoachApplication(app.id, note.trim() || undefined);
      setNote('');
      setOpenId(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t save. Try again.');
    } finally {
      setBusy(null);
    }
  };
  const finishStripe = async () => {
    setBusy('stripe');
    setError('');
    try { await remote.setupPaymentsWebhook(); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'That didn’t work. Try again.'); } finally { setBusy(null); }
  };
  const openResume = async (path: string) => {
    const url = await remote.resumeLink(path);
    if (url) void Linking.openURL(url);
  };

  const waiting = (apps ?? []).filter((a) => a.status === 'submitted' || a.status === 'in-review');
  const decided = (apps ?? []).filter((a) => a.status === 'approved' || a.status === 'rejected');
  const list = tab === 'waiting' ? waiting : decided;
  // Admins get every coach page, the ones not turned on included: approving makes a coach, and the coach turns their page on.
  const notShown = (a: CoachApplication) => a.status === 'approved' && coaches.some((c) => c.userId === a.userId && c.listed === false);
  const missing = (a: CoachApplication) => {
    const page = coaches.find((c) => c.userId === a.userId);
    const ready = !!page?.headline.trim() && !!page?.specialties.length;
    return ready ? 'They need to open their Coach studio and let players find them.' : 'They need to write their page in their Coach studio, then let players find them.';
  };

  const known = payments && payments !== 'off' && payments !== 'failed' ? payments : null;

  return (
    <Screen title="Coaches and payments" compactTitle onBack={() => goBack()} onRefresh={load}>
      {/* ------------------------------------------------------- payments */}
      <View style={styles.status}>
        <Ionicons name={known?.webhook ? 'checkmark-circle' : 'card-outline'} size={20} color={known?.webhook ? colors.success : colors.textMuted} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.statusTitle}>
            {payments === null ? 'Checking payments…' : payments === 'off' ? 'Payments are off' : payments === 'failed' ? 'Couldn’t check payments' : payments.webhook ? `Payments are on${payments.live ? '' : ' · test mode'}` : 'Payments need one more step'}
          </Text>
          <Text style={styles.meta}>
            {payments === 'off' ? 'Add Stripe’s secret key in Supabase to turn them on.'
              : payments === 'failed' ? 'Check your connection and try again.'
              : payments && !payments.webhook ? 'So Stripe can tell CourtSide when a booking is paid, even if the player closes the page.'
              : payments ? `CourtSide keeps ${payments.feePercent}% of each booking.` : ''}
          </Text>
        </View>
        {known && !known.webhook ? <Button label="Finish" onPress={finishStripe} loading={busy === 'stripe'} />
          : payments === 'failed' ? <Button label="Try again" variant="secondary" onPress={() => { setPayments(null); void load(); }} /> : null}
      </View>

      <SegmentedControl slide calm segments={[{ value: 'waiting', label: waiting.length ? `Waiting · ${waiting.length}` : 'Waiting' }, { value: 'decided', label: 'Decided' }]} value={tab} onChange={setTab} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {failed && !apps ? (
        <EmptyState icon="cloud-offline-outline" title="Couldn’t load applications" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => { setFailed(false); void load(); } }} />
      ) : apps === null ? <View style={styles.wait}><CourtSpinner size={28} /></View> : list.length === 0 ? (
        <EmptyState icon="ribbon-outline" title={tab === 'waiting' ? 'No applications waiting' : 'Nothing decided yet'} body={tab === 'waiting' ? 'New applications arrive here.' : 'Applications you approve or decline are kept here.'} />
      ) : (
        <View style={styles.group}>
          {list.map((a, index) => {
            const expanded = openId === a.id;
            return (
              <View key={a.id} style={[index > 0 && styles.line]}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => { setOpenId(expanded ? null : a.id); setNote(''); }} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceAlt }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.name}>{a.fullName}</Text>
                    <Text style={styles.meta}>{[a.utr && `UTR ${a.utr}`, a.ntrp && `NTRP ${a.ntrp}`, `${a.yearsCoaching} ${a.yearsCoaching === 1 ? 'yr' : 'yrs'}`].filter(Boolean).join(' · ')} · {relativeTime(a.createdAt)}{a.status === 'approved' ? (notShown(a) ? ' · Approved, not on Coaching yet' : ' · Approved') : a.status === 'rejected' ? ' · Declined' : ''}</Text>
                  </View>
                  <FoldChevron open={expanded} />
                </Pressable>
                <Collapse open={expanded}>
                  <View style={styles.detail}>
                    {notShown(a) ? <Detail label="Why players can’t see them yet" value={missing(a)} /> : null}
                    <Detail label="Email" value={a.email} />
                    <Detail label="Phone" value={a.phone} />
                    <Detail label="Certifications" value={a.certifications} />
                    <Detail label="Coaches" value={a.specialties.map((s) => SPECIALTY_LABEL[s] ?? s).join(', ')} />
                    <Detail label="Clients now" value={a.currentClients} />
                    <Detail label="References" value={a.references} />
                    <Detail label="About" value={a.about} />
                    {/* Dec 22 polish: the three links were bare 18pt words; a link role and a slop take each to 44pt. */}
                    <View style={styles.linksRow}>
                      {a.utrLink ? <Pressable accessibilityRole="link" hitSlop={LINK_SLOP} onPress={() => void Linking.openURL(a.utrLink!)} style={({ pressed }) => pressed && styles.linkPressed}><Text style={styles.link}>UTR page</Text></Pressable> : null}
                      {a.ntrpLink ? <Pressable accessibilityRole="link" hitSlop={LINK_SLOP} onPress={() => void Linking.openURL(a.ntrpLink!)} style={({ pressed }) => pressed && styles.linkPressed}><Text style={styles.link}>USTA page</Text></Pressable> : null}
                      {a.resumePath ? <Pressable accessibilityRole="link" hitSlop={LINK_SLOP} onPress={() => void openResume(a.resumePath!)} style={({ pressed }) => pressed && styles.linkPressed}><Text style={styles.link}>Résumé{a.resumeLabel ? ` (${a.resumeLabel})` : ''}</Text></Pressable> : null}
                    </View>
                    {a.status === 'submitted' || a.status === 'in-review' ? (
                      <>
                        <Field label="Note to them (optional)" value={note} onChangeText={setNote} multiline minHeight={60} />
                        <Text style={styles.meta}>Approving opens their Coach studio. Players see them once they turn their page on there.</Text>
                        <View style={styles.buttons}>
                          <View style={{ flex: 1 }}><Button label="Decline" variant="secondary" onPress={() => confirm({ title: 'Decline this application?', message: `${a.fullName} is told it was declined. This can’t be undone.`, confirmLabel: 'Decline', destructive: true, onConfirm: () => decide(a, false) })} disabled={!!busy} full /></View>
                          <View style={{ flex: 1 }}><Button label="Approve" onPress={() => void decide(a, true)} loading={busy === a.id} disabled={!!busy} full /></View>
                        </View>
                      </>
                    ) : a.reviewNote ? <Detail label="Your note" value={a.reviewNote} /> : null}
                  </View>
                </Collapse>
              </View>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

function Detail({ label, value }: { label: string; value?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  if (!value?.trim()) return null;
  return (
    <View style={{ gap: 2 }}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue} selectable>{value}</Text>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: corner(20), backgroundColor: colors.surface, marginBottom: spacing.lg },
  statusTitle: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.small, color: colors.textMuted, lineHeight: 18 },
  wait: { paddingVertical: 48, alignItems: 'center' },
  error: { ...typography.small, color: colors.danger, marginTop: spacing.md },
  group: { ...plainList, marginTop: spacing.lg },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  name: { ...typography.body, ...font('600'), color: colors.text },
  detail: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  detailLabel: { ...typography.caption, color: colors.textFaint, letterSpacing: 0 },
  detailValue: { ...typography.small, color: colors.text, lineHeight: 19 },
  linksRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  link: { ...typography.smallStrong, color: colors.text },
  linkPressed: { opacity: PRESS_DIM },
  buttons: { flexDirection: 'row', gap: spacing.sm },
});

/** Takes an 18pt line of words to a 44pt target, reaching only half into the 16pt between links. */
const LINK_SLOP = { top: 13, bottom: 13, left: 8, right: 8 };
