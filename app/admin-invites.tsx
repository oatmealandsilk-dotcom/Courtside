import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Avatar, EmptyState, Screen } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { demoInviteeRows } from '@/data/mock/invites';
import { remote, type InviteSummaryRow, type InviteeRow } from '@/data/remote';
import { CASH, LINK_CAP_PER_PLAYER, LINK_RATE_CENTS, REWARDS, centsWord, pickWords } from '@/features/invite/affiliate';
import { inviteLink } from '@/features/invite/referral';
import { AdminRewardPicks, pickKey } from '@/features/invite/AdminRewardPicks';
import type { RewardPick } from '@/data/types';
import * as demoApi from '@/data/api';
import { confirm } from '@/lib/confirm';
import { goBack } from '@/lib/goBack';
import { useAndroidBack } from '@/lib/androidBack';
import * as haptics from '@/lib/haptics';
import { isSupabaseConfigured } from '@/lib/supabase';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, radius, spacing, typography } from '@/theme';

/** What goes with a step's pick whatever it is: ", plus the Ambassador badge + …" at the top step. */
const extraFor = (tier: number) => {
  const extra = REWARDS.find((r) => r.at === tier)?.extra;
  return extra ? `, plus the ${extra}` : '';
};

const dollars = (cents: number) => `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
/** On the server's affiliates list (migration 156): the only people paid. */
const isAffiliate = (row: InviteSummaryRow) => row.isAffiliate === true;
/** Everything owed to an affiliate: their players' dollars and their link's 50¢ downloads (migration 242). */
const owedCentsOf = (row: InviteSummaryRow) => (isAffiliate(row) ? row.owedCents + (row.link?.owedCents ?? 0) : 0);
/** Their link brought downloads, or some were paid for: the downloads line shows. */
const hasLink = (row: InviteSummaryRow) => isAffiliate(row) && !!row.link && (row.link.downloads > 0 || row.link.paid > 0);
/** One real player's worth when someone has no rate of their own. */
const RATE_CENTS = 100;
/** Affiliates with their own rate per player (migration 249; Dec 19, owner: "Anthony is 1.25"), as "$1.25 for @antdry4". */
const ownRates = (rows: InviteSummaryRow[] | null) => (rows ?? [])
  .filter((r) => isAffiliate(r) && typeof r.rateCents === 'number' && r.rateCents !== RATE_CENTS)
  .map((r) => `${dollars(r.rateCents!)} for @${r.handle}`);

/**
 * Admin: paying the affiliates for the players they bring ($1 each, or their
 * own rate: migration 249, the server's owed and paid already use it). One row
 * per person who has invited anyone: their link and how many qualified.
 * Qualified (worked out by the server, migrations 71 and 80): joined through
 * their link, finished setting up, and was seen again on a later day.
 * Deleted and suspended accounts never count. Tap a row for their people.
 *
 * Only affiliates are paid (Oct 10, owner: "i shouldnt have to pay non
 * affiliates"). Who is one is the server's 'affiliates' list (migration 147),
 * the same check that gives them the money page on their phone, and the
 * server says so on each row (isAffiliate, migration 156). Affiliates come
 * first, marked "Affiliate", with what was paid, what is owed and "Mark
 * paid"; everyone else follows with their counts only (signed up, set up,
 * qualified): nothing owed, no Mark paid (the server refuses it too), and
 * left out of the total. Before migration 156 runs nobody can be told apart,
 * so no money shows at all and the page says why.
 *
 * Downloads from an affiliate's link (migration 242; owner, Dec 17: "make
 * them a area under their invites that show like downloaded with your code
 * but didnt credit you. ythose could be 50c per" — "worth .5 of a person"):
 * under an affiliate's numbers, Apple's count of App Store downloads through
 * their link since it went straight to the App Store, how many used their
 * code, how many did not, and how many of those count (50¢ each, at most 3
 * for each real player of theirs: "yes add the cap"). Their "Owed", the
 * total and "Mark paid" include those 50¢s; one Mark paid records both.
 *
 * Under an affiliate's numbers, the gear they picked for each reward step
 * they reached (migration 244; owner, Dec 17: "each tier people should be
 * able to switch for something"), "25: Cap · Cream · one size", with Mark
 * sent for each once it has gone out by hand. After that they can't change it.
 *
 * The demo (no database) shows made-up rows and picks, so the page can be looked at.
 */
export default function AdminInvites() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  const [rows, setRows] = useState<InviteSummaryRow[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<InviteSummaryRow | null>(null);
  const [people, setPeople] = useState<InviteeRow[] | null>(null);
  // Reward picks by affiliate (migration 244); empty before it runs.
  const [picks, setPicks] = useState<Record<string, RewardPick[]>>({});
  const [sending, setSending] = useState<string | null>(null);
  // Android's Back: from one person's people back to the list, as the page's back does.
  useAndroidBack(() => { if (!open) return false; setOpen(null); setPeople(null); return true; });

  const load = useCallback(async () => {
    setError('');
    // The demo keeps its rows once loaded, so Mark paid there stays marked.
    if (!isSupabaseConfigured) { const demo = await demoApi.fetchDemoInviteSummary(); setRows((was) => was ?? demo); return; }
    try { setRows(await remote.fetchInviteSummary()); } catch (e) { setRows([]); setError(e instanceof Error ? e.message : 'Could not load invites.'); }
  }, []);
  useEffect(() => { if (currentUser?.isAdmin) void load(); }, [currentUser?.isAdmin, load]);
  const loadPicks = useCallback(async () => {
    try {
      const all = isSupabaseConfigured ? await remote.fetchRewardPicks() : await demoApi.fetchAllRewardPicks();
      const by: Record<string, RewardPick[]> = {};
      for (const p of all) (by[p.affiliateId] ??= []).push(p);
      setPicks(by);
    } catch { /* before migration 244: no picks to show */ }
  }, []);
  useEffect(() => { if (currentUser?.isAdmin) void loadPicks(); }, [currentUser?.isAdmin, loadPicks]);

  const openRow = useCallback(async (row: InviteSummaryRow) => {
    setOpen(row);
    setPeople(null);
    if (!isSupabaseConfigured) { setPeople(demoInviteeRows(row.id)); return; }
    try { setPeople(await remote.fetchInvitees(row.id)); } catch (e) { setPeople([]); setError(e instanceof Error ? e.message : 'Could not load their people.'); }
  }, []);

  if (!currentUser?.isAdmin) {
    return <Screen title="Invites" compactTitle onBack={() => goBack()}><EmptyState icon="lock-closed-outline" title="Admins only" /></Screen>;
  }

  const copyLink = async (row: InviteSummaryRow) => {
    await Clipboard.setStringAsync(inviteLink(row.handle));
    haptics.tap();
    showToast({ title: `Copied @${row.handle}'s link`, icon: 'link-outline' });
  };

  // Players (at their rate) and downloads from their link (50¢ each) in one payout.
  const markPaid = (row: InviteSummaryRow) => {
    if (!isAffiliate(row)) return;
    const total = owedCentsOf(row);
    const downloads = row.link?.owed ?? 0;
    const parts = [
      row.owed ? `${row.owed} ${row.owed === 1 ? 'player' : 'players'} (${dollars(row.owedCents)})` : '',
      downloads ? `${downloads} ${downloads === 1 ? 'download' : 'downloads'} from their link (${dollars(row.link?.owedCents ?? 0)})` : '',
    ].filter(Boolean);
    confirm({
      title: `Mark ${dollars(total)} paid?`,
      message: `Records ${parts.join(' and ')} as paid to @${row.handle}. Do this after the money has been sent.`,
      confirmLabel: 'Mark paid',
      onConfirm: async () => {
        setBusy(row.id);
        setError('');
        try {
          if (!isSupabaseConfigured) {
            // The demo: the row as the server would answer it, paid up.
            setRows((was) => was?.map((r) => (r.id !== row.id ? r : {
              ...r, paid: r.paid + r.owed, paidCents: r.paidCents + r.owedCents, owed: 0, owedCents: 0, lastPaidAt: new Date().toISOString(),
              link: r.link ? { ...r.link, paid: r.link.paid + r.link.owed, paidCents: r.link.paidCents + r.link.owedCents, owed: 0, owedCents: 0 } : r.link,
            })) ?? was);
          } else {
            await remote.markAffiliatePaid(row.id, row.owed, downloads);
          }
          haptics.commit();
          showToast({ title: `${dollars(total)} to @${row.handle} recorded`, icon: 'checkmark-circle-outline' });
        } catch (e) {
          setError(e instanceof Error ? e.message : 'That did not save.');
        } finally {
          setBusy(null);
          if (isSupabaseConfigured) await load();
        }
      },
    });
  };

  const markSent = (row: InviteSummaryRow, pick: RewardPick) => confirm({
    title: `Mark sent to @${row.handle}?`,
    message: `${pick.tier} players: ${pickWords(pick, true)}${extraFor(pick.tier)}. Do this once ${pick.item === CASH ? 'the cash has' : 'it has'} gone out: after this they can’t change it.`,
    confirmLabel: 'Mark sent',
    onConfirm: async () => {
      setSending(pickKey(pick));
      setError('');
      try {
        const sent = isSupabaseConfigured ? await remote.markRewardPickSent(pick.affiliateId, pick.tier) : await demoApi.markRewardPickSent(pick.affiliateId, pick.tier);
        setPicks((was) => ({ ...was, [sent.affiliateId]: (was[sent.affiliateId] ?? []).map((p) => (p.tier === sent.tier ? sent : p)) }));
        haptics.commit();
        showToast({ title: `Marked sent to @${row.handle}`, icon: 'checkmark-circle-outline' });
      } catch (e) {
        setError(e instanceof Error ? e.message : 'That did not save.');
        await loadPicks();
      } finally {
        setSending(null);
      }
    },
  });

  // One person's people.
  if (open) {
    const fresh = rows?.find((r) => r.id === open.id) ?? open;
    return (
      <Screen title={`@${fresh.handle}`} compactTitle onBack={() => { setOpen(null); setPeople(null); }} onRefresh={() => openRow(fresh)}>
        <Text style={styles.lead}>
          {fresh.invited} signed up · {fresh.setUp} set up · {fresh.qualified} qualified{isAffiliate(fresh) ? ` · ${fresh.paid} paid` : fresh.isAffiliate === false ? ' · not an affiliate, not paid' : ''}
          {hasLink(fresh) && fresh.link ? `\nFrom their link: ${fresh.link.downloads} downloads · ${fresh.link.usedCode} used the code · ${fresh.link.uncredited} didn’t · ${fresh.link.counted} counted (up to ${fresh.link.capPerPlayer} per real player) · ${fresh.link.paid} paid` : ''}
        </Text>
        {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
        {people === null ? (
          <View style={styles.loading}><CourtSpinner size={28} /></View>
        ) : !people.length ? (
          <EmptyState icon="people-outline" title="Nobody here" body="Deleted and suspended accounts are not listed." />
        ) : (
          <View style={styles.list}>
            {people.map((p, index) => {
              const status = p.qualifiedAt ? `Qualified ${shortDate(p.qualifiedAt)}` : p.setUp ? 'Set up profile' : 'Signed up';
              return (
                <View key={p.id} style={[styles.row, index > 0 && styles.rowLine]}>
                  {/* The picture opens the person; the row is information only (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
                  <FaceLink userId={p.id} name={p.name}><Avatar uri={p.avatarUrl} name={p.name} seed={p.id} size={36} /></FaceLink>
                  <View style={styles.words}>
                    <Text style={styles.name} numberOfLines={1}>{p.name}</Text>
                    <Text style={styles.meta} numberOfLines={1}>@{p.handle} · joined {shortDate(p.joinedAt)}</Text>
                  </View>
                  <View style={[styles.status, p.qualifiedAt ? styles.statusOn : null]}>
                    {p.qualifiedAt ? <Ionicons name="checkmark" size={12} color={colors.brandInk} /> : null}
                    <Text style={[styles.statusText, p.qualifiedAt ? styles.statusTextOn : null]}>{status}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
        <Text style={styles.foot}>
          Qualified: joined through the link, finished setting up, and opened CourtSide again on a later day.
        </Text>
      </Screen>
    );
  }

  // Affiliates first (the server sends them first too; kept in its order within each).
  const listed = rows ? [...rows].sort((a, b) => Number(isAffiliate(b)) - Number(isAffiliate(a))) : null;
  const owedTotal = rows?.reduce((sum, r) => sum + owedCentsOf(r), 0) ?? 0;
  // Before migration 156 the server does not say who is an affiliate.
  const unmarked = !!rows?.length && !rows.some((r) => typeof r.isAffiliate === 'boolean');
  const own = ownRates(rows);

  return (
    <Screen title="Invites" compactTitle onBack={() => goBack()} onRefresh={async () => { await Promise.all([load(), loadPicks()]); }}>
      {/* The total first, then the rules a paragraph each, each led by what it is about (it was one long paragraph). */}
      <View style={styles.intro}>
        {rows?.length && !unmarked ? <Text style={styles.total}>{owedTotal ? `${dollars(owedTotal)} owed to affiliates` : 'Nothing owed right now'}</Text> : null}
        <Text style={styles.lead}>
          <Text style={styles.leadStrong}>{`${dollars(RATE_CENTS)} for each real player${own.length ? ` (${own.join(', ')})` : ''}. `}</Text>
          Joined through their link or code, set up, has a confirmed email (or Apple or Google), came back on a later day within 2 weeks, did something (followed, posted, messaged, joined a hit or logged a session), and never logged in on the inviter’s phone.
        </Text>
        <Text style={styles.lead}>
          <Text style={styles.leadStrong}>{`${centsWord(LINK_RATE_CENTS)} for each download `}</Text>
          {`from an affiliate’s link that didn’t use their code, and half a player, up to ${LINK_CAP_PER_PLAYER} for each real player of theirs. Apple’s count: a day or two late, and only once there are 5 or more.`}
        </Text>
        <Text style={styles.lead}>
          <Text style={styles.leadStrong}>{`Suspicious `}</Text>
          means their people share phones, more than 10 joined in an hour, or over 20 counted in a day. Nothing is held back.
        </Text>
        <Text style={styles.lead}>
          <Text style={styles.leadStrong}>{`Everyone else `}</Text>
          who has invited people comes after the affiliates, with counts only: they aren’t paid.
        </Text>
      </View>
      {unmarked ? <Text style={styles.error}>Affiliates can’t be told apart until migration 156 runs in Supabase, so no money is shown.</Text> : null}
      {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
      {listed === null ? (
        <View style={styles.loading}><CourtSpinner size={28} /></View>
      ) : !listed.length ? (
        error ? null : <EmptyState icon="people-outline" title="No invites yet" body="When someone joins through a person’s link, that person shows up here." />
      ) : (
        <View style={styles.list}>
          {listed.map((row, index) => {
            const affiliate = isAffiliate(row);
            return (
              <Pressable
                key={row.id}
                accessibilityRole="button"
                accessibilityLabel={affiliate
                  ? `${row.name}, affiliate${row.suspicious ? ' (suspicious)' : ''}: ${row.qualified} qualified, ${row.paid} paid, ${dollars(owedCentsOf(row))} owed.${hasLink(row) && row.link ? ` From their link: ${row.link.downloads} downloads, ${row.link.usedCode} used the code, ${row.link.uncredited} didn’t, ${row.link.counted} counted, ${dollars(row.link.owedCents)} owed for them.` : ''} Shows their people.`
                  : `${row.name}${row.suspicious ? ' (suspicious)' : ''}: ${row.invited} signed up, ${row.setUp} set up, ${row.qualified} qualified.${row.isAffiliate === false ? ' Not an affiliate, not paid.' : ''} Shows their people.`}
                onPress={() => void openRow(row)}
                style={({ pressed }) => [styles.block, index > 0 && styles.rowLine, pressed && { backgroundColor: colors.surfaceAlt }]}
              >
                <View style={styles.rowTop}>
                  {/* The picture opens the inviter; the rest of the row still shows their people. */}
                  <FaceLink userId={row.id} name={row.name}><Avatar uri={row.avatarUrl} name={row.name} seed={row.id} size={40} /></FaceLink>
                  <View style={styles.words}>
                    <View style={styles.nameRow}>
                      <Text style={[styles.name, styles.nameShrink]} numberOfLines={1}>{row.name}</Text>
                      {affiliate ? <View style={styles.tag}><Text style={styles.tagText}>Affiliate</Text></View> : null}
                    </View>
                    <Text style={styles.meta} numberOfLines={1}>@{row.handle}{row.suspended ? ' · suspended' : ''}</Text>
                    {row.suspicious ? (
                      <View style={styles.flag} accessibilityLabel="Suspicious: shared phones, a burst of sign-ups, or over 20 in a day. Nothing is held back.">
                        <Ionicons name="alert-circle-outline" size={12} color={colors.warning} />
                        <Text style={styles.flagText}>Suspicious</Text>
                      </View>
                    ) : null}
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Copy @${row.handle}'s invite link`} hitSlop={8} onPress={() => void copyLink(row)} style={styles.copy}>
                    <Ionicons name="link-outline" size={14} color={colors.text} />
                    <Text style={styles.copyText}>Copy link</Text>
                  </Pressable>
                </View>
                {affiliate ? (
                  <View style={styles.numbers}>
                    <Num label="Qualified" value={String(row.qualified)} />
                    <Num label="Paid" value={dollars(row.paidCents + (row.link?.paidCents ?? 0))} />
                    <Num label="Owed" value={dollars(owedCentsOf(row))} strong={owedCentsOf(row) > 0} />
                    {owedCentsOf(row) > 0 ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Mark ${dollars(owedCentsOf(row))} paid to @${row.handle}`} hitSlop={6} disabled={busy === row.id} onPress={() => markPaid(row)} style={[styles.pay, busy === row.id && styles.payBusy]}>
                        <Text style={styles.payText}>{busy === row.id ? 'Saving…' : 'Mark paid'}</Text>
                      </Pressable>
                    ) : (
                      <Text style={styles.settled}>{row.lastPaidAt ? `Paid ${shortDate(row.lastPaidAt)}` : row.invited ? `${row.invited} signed up` : ''}</Text>
                    )}
                  </View>
                ) : (
                  // Not an affiliate: their counts, never money ("Not paid": short enough for a small phone).
                  // Before migration 156 nobody is known to be one either way, so it says nothing about pay.
                  <View style={styles.numbers}>
                    <Num label="Signed up" value={String(row.invited)} />
                    <Num label="Set up" value={String(row.setUp)} />
                    <Num label="Qualified" value={String(row.qualified)} />
                    {row.isAffiliate === false ? <Text style={styles.settled}>Not paid</Text> : null}
                  </View>
                )}
                {hasLink(row) && row.link ? (
                  // Downloads from their link: Apple's count, who used the code, who didn't, and how many count under the cap.
                  <View style={styles.linkBlock}>
                    <Text style={styles.linkHead}>
                      {`From their link · ${row.link.owedCents ? `${dollars(row.link.owedCents)} owed` : row.link.paid ? `${dollars(row.link.paidCents)} paid` : 'nothing owed'} · ${centsWord(row.link.rateCents)} each`}
                    </Text>
                    <View style={styles.linkNumbers}>
                      <Num label="Downloads" value={String(row.link.downloads)} />
                      <Num label="Used code" value={String(row.link.usedCode)} />
                      <Num label="Didn’t" value={String(row.link.uncredited)} />
                      <Num label={row.link.counted < row.link.uncredited ? 'Counted (cap)' : 'Counted'} value={String(row.link.counted)} />
                    </View>
                  </View>
                ) : null}
                {affiliate ? <AdminRewardPicks picks={picks[row.id]} busy={sending} onMarkSent={(p) => markSent(row, p)} /> : null}
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

function Num({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.num}>
      <Text style={[styles.numValue, strong && styles.numStrong]}>{value}</Text>
      <Text style={styles.numLabel}>{label}</Text>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  intro: { gap: spacing.sm, paddingBottom: spacing.lg },
  total: { ...typography.heading, color: colors.text, fontVariant: ['tabular-nums'], paddingBottom: spacing.xs },
  lead: { ...typography.small, color: colors.textMuted, lineHeight: 20 },
  leadStrong: { ...typography.smallStrong, color: colors.text },
  error: { ...typography.small, color: colors.danger, paddingBottom: spacing.md },
  loading: { paddingVertical: spacing.xxl, alignItems: 'center' },
  list: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  block: { gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  words: { flex: 1, gap: 1, minWidth: 0 },
  name: { ...typography.bodyStrong, color: colors.text },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  nameShrink: { flexShrink: 1 },
  // "Affiliate": the court's colour with its own ink on it, which reads on every court.
  tag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.brand },
  tagText: { ...typography.caption, fontSize: 11, letterSpacing: 0.2, color: colors.brandInk, fontWeight: '700' },
  meta: { ...typography.small, color: colors.textMuted },
  flag: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 2 },
  flagText: { ...typography.small, color: colors.warning, fontWeight: '600' },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 30, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
  copyText: { ...typography.smallStrong, color: colors.text },
  numbers: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingLeft: 40 + spacing.md },
  num: { gap: 0 },
  numValue: { ...typography.bodyStrong, color: colors.text, fontVariant: ['tabular-nums'] },
  numStrong: { color: colors.brand },
  numLabel: { ...typography.caption, letterSpacing: 0, color: colors.textFaint },
  pay: { marginLeft: 'auto', height: 32, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  payBusy: { opacity: 0.6 },
  payText: { ...typography.smallStrong, color: colors.brandInk },
  settled: { marginLeft: 'auto', ...typography.small, color: colors.textFaint },
  linkBlock: { gap: 4, paddingLeft: 40 + spacing.md },
  linkHead: { ...typography.small, color: colors.textMuted },
  linkNumbers: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  status: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 10, height: 26, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt },
  statusOn: { backgroundColor: colors.brand },
  statusText: { ...typography.smallStrong, color: colors.textMuted },
  statusTextOn: { color: colors.brandInk },
  foot: { ...typography.small, color: colors.textFaint, lineHeight: 18, paddingTop: spacing.md },
});
