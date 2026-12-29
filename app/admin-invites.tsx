import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CopyMark, useCopied } from '@/components/CopyMark';
import { AdminsOnly } from '@/components/AdminsOnly';
import { CourtSpinner } from '@/components/CourtSpinner';
import { Avatar, DottedRule, EmptyState, Screen } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { demoInviteeRows } from '@/data/mock/invites';
import { remote, type InviteSummaryRow, type InviteeRow } from '@/data/remote';
import { CASH, LINK_CAP_PER_PLAYER, LINK_RATE_CENTS, REWARDS, centsWord, pickWords } from '@/features/invite/affiliate';
import { inviteLink } from '@/features/invite/referral';
import { AdminRewardPicks, pickKey } from '@/features/invite/AdminRewardPicks';
import type { RewardPick } from '@/data/types';
import * as demoApi from '@/data/api';
import { confirm } from '@/lib/confirm';
import { goBack, useBrowserBack } from '@/lib/goBack';
import { useAndroidBack } from '@/lib/androidBack';
import * as haptics from '@/lib/haptics';
import { isSupabaseConfigured } from '@/lib/supabase';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { buttonShape, colors, radius, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';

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
 * first, under their own heading, with what was paid, what is owed and "Mark
 * paid"; then the affiliates nobody has joined through yet, one short row
 * each (migration 254 lists every affiliate); then everyone else, with their
 * counts only: nothing owed, no Mark paid (the server refuses it too), and
 * left out of the total.
 *
 * Look (Dec 21, owner: "the invites page should get a /impeccable makeover"):
 * what is owed leads at the title size, the pay rules sit at the foot under
 * How pay works, sections break on a dotted rule, and rows sit on a hairline
 * that starts at the words, with no box round the list. Only the name and
 * handle open someone's people: Copy link and Mark paid sit beside it, never
 * inside it (a button inside a button is refused on the web). Before migration 156 runs nobody can be told apart,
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
  const { copied, say } = useCopied();
  const { currentUser } = useApp();
  const [rows, setRows] = useState<InviteSummaryRow[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<InviteSummaryRow | null>(null);
  // Whose people are open now, for an answer that comes in after they were left.
  const openNow = useRef<string | null>(null);
  openNow.current = open?.id ?? null;
  const [people, setPeople] = useState<InviteeRow[] | null>(null);
  // What didn't come, if anything: said with Try again, never as "No invites yet" or "Nobody here".
  const [failed, setFailed] = useState<'list' | 'people' | null>(null);
  // Reward picks by affiliate (migration 244); empty before it runs.
  const [picks, setPicks] = useState<Record<string, RewardPick[]>>({});
  const [sending, setSending] = useState<string | null>(null);
  // Android's Back, and the browser's: from one person's people back to the list, as the page's back does.
  const stepBack = () => { if (!open) return false; setOpen(null); setPeople(null); return true; };
  useAndroidBack(stepBack);
  useBrowserBack(stepBack);

  const load = useCallback(async () => {
    setError('');
    // The demo keeps its rows once loaded, so Mark paid there stays marked.
    if (!isSupabaseConfigured) { const demo = await demoApi.fetchDemoInviteSummary(); setRows((was) => was ?? demo); return; }
    try { setRows(await remote.fetchInviteSummary()); setFailed(null); } catch { setFailed('list'); }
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
    setFailed(null);
    if (!isSupabaseConfigured) { setPeople(demoInviteeRows(row.id)); return; }
    try {
      const got = await remote.fetchInvitees(row.id);
      if (openNow.current === row.id) setPeople(got);
    } catch {
      if (openNow.current === row.id) setFailed('people');
    }
  }, []);

  if (!currentUser?.isAdmin) {
    return <AdminsOnly title="Invites" />;
  }

  const copyLink = async (row: InviteSummaryRow) => {
    await Clipboard.setStringAsync(inviteLink(row.handle));
    haptics.tap();
    say(row.id);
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
          // A toast, seen however far down the row is: the line at the top is cleared as the list loads again.
          showToast({ title: 'Not marked paid', body: e instanceof Error ? e.message : 'Try again.', icon: 'alert-circle-outline', long: true });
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
        const sent = isSupabaseConfigured ? await remote.markRewardPickSent(pick) : await demoApi.markRewardPickSent(pick);
        setPicks((was) => ({ ...was, [sent.affiliateId]: (was[sent.affiliateId] ?? []).map((p) => (p.tier === sent.tier ? sent : p)) }));
        haptics.commit();
        showToast({ title: `Marked sent to @${row.handle}`, icon: 'checkmark-circle-outline' });
      } catch (e) {
        setError(e instanceof Error ? e.message : 'That didn’t save. Try again.');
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
        <Text style={[styles.lead, styles.leadGap]}>
          {fresh.invited} signed up · {fresh.setUp} set up · {fresh.qualified} qualified{isAffiliate(fresh) ? ` · ${fresh.paid} paid` : fresh.isAffiliate === false ? ' · not an affiliate, not paid' : ''}
          {hasLink(fresh) && fresh.link ? `\nFrom their link: ${fresh.link.downloads} downloads · ${fresh.link.usedCode} used the code · ${fresh.link.uncredited} didn’t · ${fresh.link.counted} counted (up to ${fresh.link.capPerPlayer} per real player) · ${fresh.link.paid} paid` : ''}
        </Text>
        {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
        {people === null && failed === 'people' ? (
          <EmptyState icon="cloud-offline-outline" title="Couldn’t load their people" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => void openRow(fresh) }} />
        ) : people === null ? (
          <View style={styles.loading}><CourtSpinner size={28} /></View>
        ) : !people.length ? (
          <EmptyState icon="people-outline" title="Nobody here" body="Deleted and suspended accounts aren’t listed." />
        ) : (
          <View>
            {people.map((p, index) => {
              const status = p.qualifiedAt ? `Qualified ${shortDate(p.qualifiedAt)}` : p.setUp ? 'Set up profile' : 'Signed up';
              return (
                <View key={p.id} style={styles.row}>
                  {index > 0 ? <View style={[styles.hair, styles.hairPerson]} /> : null}
                  {/* The picture opens the person; the row is information only (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
                  <FaceLink userId={p.id} name={p.name}><Avatar uri={p.avatarUrl} name={p.name} seed={p.id} size={36} /></FaceLink>
                  <View style={styles.words}>
                    <Text style={styles.name} numberOfLines={1}>{p.name}</Text>
                    <Text style={styles.meta} numberOfLines={2}>@{p.handle} · joined {shortDate(p.joinedAt)}</Text>
                  </View>
                  {/* Words, not a pill: a pill is something to press (the Pill Rule). */}
                  <View style={styles.status}>
                    {p.qualifiedAt ? <Ionicons name="checkmark-circle" size={14} color={colors.brand} /> : null}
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

  // Affiliates first (the server sends them first too; kept in its order within each). An affiliate nobody
  // has joined or downloaded through yet goes in a short list of their own (migration 254 lists them all;
  // Dec 21, owner: "Why isn't big e showing up on my invites page").
  const affiliates = rows?.filter(isAffiliate) ?? [];
  const started = (r: InviteSummaryRow) => r.invited > 0 || r.paidCents > 0 || owedCentsOf(r) > 0
    || (r.link?.downloads ?? 0) > 0 || (r.link?.paid ?? 0) > 0 || !!picks[r.id]?.length;
  const going = affiliates.filter(started);
  const notYet = affiliates.filter((r) => !started(r));
  const others = rows?.filter((r) => !isAffiliate(r)) ?? [];
  const owedTotal = rows?.reduce((sum, r) => sum + owedCentsOf(r), 0) ?? 0;
  const toPay = affiliates.filter((r) => owedCentsOf(r) > 0).length;
  // Before migration 156 the server does not say who is an affiliate.
  const unmarked = !!rows?.length && !rows.some((r) => typeof r.isAffiliate === 'boolean');
  const own = ownRates(rows);

  // The link pill every row ends with.
  const copyPill = (row: InviteSummaryRow) => (
    <Pressable accessibilityRole="button" accessibilityLabel={copied === row.id ? `Copied @${row.handle}'s invite link` : `Copy @${row.handle}'s invite link`} hitSlop={8} onPress={() => void copyLink(row)} style={({ pressed }) => [styles.copy, pressed && styles.pressed]}>
      <CopyMark done={copied === row.id} icon="link-outline" color={colors.text} />
      <Text style={styles.copyText} accessibilityLiveRegion="polite">{copied === row.id ? 'Copied' : 'Copy link'}</Text>
    </Pressable>
  );
  // Name, handle and anything flagged; pressing it shows their people. Never wraps the other buttons
  // (a button inside a button is not allowed on the web, and it read as one huge target).
  const who = (row: InviteSummaryRow, label: string, line?: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => void openRow(row)} style={({ pressed }) => [styles.who, pressed && styles.pressed]}>
      <View style={styles.words}>
        <Text style={styles.name} numberOfLines={1}>{row.name}</Text>
        <Text style={styles.meta} numberOfLines={1}>{`@${row.handle}${row.suspended ? ' · suspended' : ''}`}</Text>
        {line ? <Text style={styles.meta} numberOfLines={1}>{line}</Text> : null}
        {row.suspicious ? (
          <View style={styles.flag}>
            <Ionicons name="alert-circle-outline" size={12} color={colors.warning} />
            <Text style={styles.flagText}>Suspicious</Text>
          </View>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
    </Pressable>
  );
  const face = (row: InviteSummaryRow, size: number) => (
    <FaceLink userId={row.id} name={row.name}><Avatar uri={row.avatarUrl} name={row.name} seed={row.id} size={size} /></FaceLink>
  );

  return (
    <Screen title="Invites" compactTitle onBack={() => goBack()} onRefresh={async () => { await Promise.all([load(), loadPicks()]); }}>
      {/* What is owed leads; the rules for it are at the foot of the page, under How pay works. */}
      {rows?.length && !unmarked ? (
        <View style={styles.top}>
          <Text style={styles.total}>{owedTotal ? `${dollars(owedTotal)} owed` : 'Nothing owed right now'}</Text>
          <Text style={styles.meta}>
            {[owedTotal ? `to ${toPay} ${toPay === 1 ? 'affiliate' : 'affiliates'}` : '', `${affiliates.length} ${affiliates.length === 1 ? 'affiliate' : 'affiliates'} in all`].filter(Boolean).join(' · ')}
          </Text>
        </View>
      ) : null}
      {unmarked ? <Text style={styles.error}>Affiliates can’t be told apart until migration 156 runs in Supabase, so no money is shown.</Text> : null}
      {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
      {rows === null && failed === 'list' ? (
        <EmptyState icon="cloud-offline-outline" title="Couldn’t load invites" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => { setFailed(null); void load(); } }} />
      ) : rows === null ? (
        <View style={styles.loading}><CourtSpinner size={28} /></View>
      ) : !rows.length ? (
        <EmptyState icon="people-outline" title="No invites yet" body="When someone joins through a person’s link, that person shows up here." />
      ) : (
        <>
          {going.length ? (
            <View>
              <Text style={styles.section}>Affiliates</Text>
              {going.map((row, index) => {
                const owed = owedCentsOf(row);
                return (
                  <View key={row.id} style={styles.block}>
                    {index > 0 ? <View style={styles.hair} /> : null}
                    <View style={styles.rowTop}>
                      {face(row, 40)}
                      {who(row, `${row.name}${row.suspicious ? ' (suspicious)' : ''}: ${row.qualified} qualified, ${dollars(row.paidCents + (row.link?.paidCents ?? 0))} paid, ${dollars(owed)} owed.${hasLink(row) && row.link ? ` From their link: ${row.link.downloads} downloads, ${row.link.usedCode} used the code, ${row.link.uncredited} didn’t, ${row.link.counted} counted, ${dollars(row.link.owedCents)} owed for them.` : ''} Shows their people.`)}
                      {copyPill(row)}
                    </View>
                    <View style={styles.numbers}>
                      <Num label="Qualified" value={String(row.qualified)} />
                      <Num label="Paid" value={dollars(row.paidCents + (row.link?.paidCents ?? 0))} />
                      <Num label="Owed" value={dollars(owed)} strong={owed > 0} />
                      {owed > 0 ? (
                        <Pressable accessibilityRole="button" accessibilityLabel={`Mark ${dollars(owed)} paid to @${row.handle}`} hitSlop={6} disabled={busy === row.id} onPress={() => markPaid(row)} style={({ pressed }) => [styles.pay, (busy === row.id || pressed) && styles.payBusy]}>
                          <Text style={styles.payText}>{busy === row.id ? 'Saving…' : 'Mark paid'}</Text>
                        </Pressable>
                      ) : (
                        <Text style={styles.settled}>{row.lastPaidAt ? `Paid ${shortDate(row.lastPaidAt)}` : row.invited ? `${row.invited} signed up` : ''}</Text>
                      )}
                    </View>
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
                    <AdminRewardPicks picks={picks[row.id]} busy={sending} onMarkSent={(p) => markSent(row, p)} />
                  </View>
                );
              })}
            </View>
          ) : null}

          {notYet.length ? (
            <View>
              {going.length ? <DottedRule /> : null}
              <Text style={styles.section}>Not started yet</Text>
              <Text style={styles.note}>Affiliates nobody has joined through yet.</Text>
              {notYet.map((row, index) => (
                <View key={row.id} style={styles.short}>
                  {index > 0 ? <View style={[styles.hair, styles.hairShort]} /> : null}
                  {face(row, 32)}
                  {who(row, `${row.name}, affiliate: nobody yet. Shows their people.`)}
                  {copyPill(row)}
                </View>
              ))}
            </View>
          ) : null}

          {others.length ? (
            <View>
              {affiliates.length ? <DottedRule /> : null}
              <Text style={styles.section}>{affiliates.length ? 'Everyone else' : 'Inviters'}</Text>
              {anyUnpaid(others) ? <Text style={styles.note}>Counts only: they aren’t affiliates, so they aren’t paid.</Text> : null}
              {others.map((row, index) => (
                <View key={row.id} style={styles.short}>
                  {index > 0 ? <View style={[styles.hair, styles.hairShort]} /> : null}
                  {face(row, 32)}
                  {who(row,
                    `${row.name}${row.suspicious ? ' (suspicious)' : ''}: ${row.invited} signed up, ${row.setUp} set up, ${row.qualified} qualified.${row.isAffiliate === false ? ' Not an affiliate, not paid.' : ''} Shows their people.`,
                    `${row.invited} signed up · ${row.qualified} qualified`)}
                  {copyPill(row)}
                </View>
              ))}
            </View>
          ) : null}
        </>
      )}

      {/* The rules, a paragraph each, each led by what it is about. With the list, not before it: drawn under the wheel
          they filled the page and were then thrown off it as the list landed. */}
      {rows === null ? null : <>
      <DottedRule />
      <View style={styles.rules}>
        <Text style={styles.section}>How pay works</Text>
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
          <Text style={styles.leadStrong}>{`Only affiliates are paid. `}</Text>
          Everyone else who has invited people is listed with counts only.
        </Text>
      </View>
      </>}
    </Screen>
  );
}

/** The server says these people are not affiliates (after migration 156), so the "not paid" line is true. */
const anyUnpaid = (rows: InviteSummaryRow[]) => rows.some((r) => r.isAffiliate === false);

function Num({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.num}>
      <Text style={styles.numLabel}>{label}</Text>
      <Text style={[styles.numValue, strong && styles.numStrong]}>{value}</Text>
    </View>
  );
}

const AVATAR = 40;
const AVATAR_SHORT = 32;

const styleDefinitions = StyleSheet.create({
  // What is owed, at the head of the page.
  top: { gap: 2, paddingBottom: spacing.xl },
  total: { ...typography.title, letterSpacing: -0.66, color: colors.text, fontVariant: ['tabular-nums'] },
  section: { ...typography.heading, letterSpacing: -0.3, color: colors.text, paddingBottom: spacing.xs },
  note: { ...typography.small, color: colors.textMuted, paddingBottom: spacing.sm },
  rules: { gap: spacing.sm, paddingBottom: spacing.xl },
  lead: { ...typography.small, color: colors.textMuted, lineHeight: 20 },
  leadStrong: { ...typography.smallStrong, color: colors.text },
  leadGap: { paddingBottom: spacing.md },
  error: { ...typography.small, color: colors.danger, paddingBottom: spacing.md },
  loading: { paddingVertical: spacing.xxl, alignItems: 'center' },
  // Rows on a hairline that starts at the words (the house list row), no box round the list.
  block: { gap: spacing.md, paddingVertical: spacing.md },
  short: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, minHeight: 56 },
  hair: { position: 'absolute', top: 0, right: 0, left: AVATAR + spacing.md, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  hairShort: { left: AVATAR_SHORT + spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  hairPerson: { left: 36 + spacing.md },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  who: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.sm },
  pressed: { opacity: PRESS_DIM },
  words: { flex: 1, gap: 1, minWidth: 0 },
  name: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.small, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  flag: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 2 },
  flagText: { ...typography.smallStrong, color: colors.warning },
  // One width whichever it says, so nothing beside it moves.
  copy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minWidth: 104, gap: 4, minHeight: buttonShape.smallHeight, paddingHorizontal: 12, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
  copyText: { ...typography.smallStrong, color: colors.text },
  numbers: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.lg, rowGap: spacing.sm, paddingLeft: AVATAR + spacing.md },
  num: { gap: 0 },
  numValue: { ...typography.bodyStrong, color: colors.text, fontVariant: ['tabular-nums'] },
  numStrong: { color: colors.brand },
  numLabel: { ...typography.caption, letterSpacing: 0, color: colors.textFaint },
  pay: { marginLeft: 'auto', minHeight: buttonShape.smallHeight, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  payBusy: { opacity: PRESS_DIM },
  payText: { ...typography.smallStrong, color: colors.text },
  settled: { marginLeft: 'auto', ...typography.small, color: colors.textFaint },
  linkBlock: { gap: 4, paddingLeft: AVATAR + spacing.md },
  linkHead: { ...typography.small, color: colors.textMuted },
  // On the narrowest phones the last number goes under the first rather than off the edge.
  linkNumbers: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.md, rowGap: spacing.xs },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statusText: { ...typography.small, color: colors.textMuted },
  statusTextOn: { ...typography.smallStrong, color: colors.brand },
  foot: { ...typography.small, color: colors.textFaint, lineHeight: 18, paddingTop: spacing.md },
});
