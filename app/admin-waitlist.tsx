import { useThemedStyles } from '@/theme/ThemeProvider';
import { FoldList } from '@/components/ui/Fold';
import { CopyMark, useCopied } from '@/components/CopyMark';
import { Press } from '@/components/Press';
import { plainList } from '@/components/plain/settingsCard';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { goBack } from '@/lib/goBack';

import { AdminsOnly } from '@/components/AdminsOnly';
import { CourtSpinner } from '@/components/CourtSpinner';
import { PaneFade } from '@/components/PickEase';
import { Button, EmptyState, Screen, SegmentedControl } from '@/components/ui';
import type { BetaInviteStatus, SiteFeedback, WaitlistEntry } from '@/data/remote';
import { relativeTime } from '@/lib/format';
import { useApp } from '@/store/AppContext';
import { confirm } from '@/lib/confirm';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { buttonShape, colors, radius, spacing, typography } from '@/theme';

type Tab = 'list' | 'feedback';

/**
 * The waitlist page's two inboxes, for admins only (the database hands them
 * to nobody else): who asked for early access, where they came from, and the
 * notes left in the feedback box. "Copy all emails" is how the list gets into
 * an email tool until the page sends signups there itself.
 */
export default function AdminWaitlist() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, actions } = useApp();
  const [tab, setTab] = useState<Tab>('list');
  const [entries, setEntries] = useState<WaitlistEntry[] | null>(null);
  const [notes, setNotes] = useState<SiteFeedback[] | null>(null);
  const { copied, say } = useCopied();
  const [removing, setRemoving] = useState<string | null>(null);
  // A list that didn't come says so, with Try again; it used to read "Nobody on the list yet".
  const [failed, setFailed] = useState({ list: false, feedback: false });
  // The beta invite email: where it stands, and a send that asks first.
  const [beta, setBeta] = useState<BetaInviteStatus | null | undefined>(undefined);
  const [betaBusy, setBetaBusy] = useState(false);

  const load = useCallback(async () => {
    const [list, feedback, invites] = await Promise.all([actions.loadWaitlist(), actions.loadSiteFeedback(), actions.betaInvites(false)]);
    // One already on screen stays there if a reload fails.
    if (list) setEntries(list);
    if (feedback) setNotes(feedback);
    setFailed({ list: !list, feedback: !feedback });
    setBeta(invites);
  }, [actions]);

  const again = () => { setFailed({ list: false, feedback: false }); void load(); };

  const sendBeta = async () => {
    setBetaBusy(true);
    const result = await actions.betaInvites(true);
    setBetaBusy(false);
    setBeta(result ?? (await actions.betaInvites(false)));
  };
  // Emails cannot be taken back, so the send asks once first, saying how many it will reach.
  const askSendBeta = (waiting: number) => confirm({
    title: `Email ${waiting} ${waiting === 1 ? 'person' : 'people'}?`,
    message: "The beta invite goes out now and can’t be taken back.",
    confirmLabel: 'Send',
    onConfirm: sendBeta,
  });
  const betaLine = beta === undefined ? 'Checking…'
    : beta === null ? 'Couldn’t check. Pull down to try again.'
    : !beta.live ? `Turns on the day Apple approves the beta. ${beta.waiting} on the list will get it, top of the list first.`
    : beta.waiting ? `${beta.invited} sent · ${beta.waiting} waiting. It goes out top of the list first; new signups get it on their own.${beta.failed.length ? ` ${beta.failed.length} didn’t send; send again to retry them.` : ''}`
    : `Sent to everyone on the list (${beta.invited}). New signups get it on their own.`;
  const isAdmin = !!currentUser?.isAdmin;
  useEffect(() => { if (isAdmin) void load(); }, [isAdmin, load]);

  // Which posts are working: signups counted by the ?ref= on the link they came
  // from, with anyone brought by a friend's link counted under "a friend".
  const sources = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of entries ?? []) {
      const key = e.referredBy ? 'a friend' : (e.source ?? 'direct');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [entries]);

  // How many each person has brought in — their code is the start of their id.
  const brought = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of entries ?? []) if (e.referredBy) counts.set(e.referredBy, (counts.get(e.referredBy) ?? 0) + 1);
    return counts;
  }, [entries]);
  const codeOf = (id: string) => id.replace(/-/g, '').slice(0, 8);

  // Someone asked to come off the list (the privacy policy promises it), or a test row.
  const remove = async (table: 'waitlist' | 'site_feedback', id: string) => {
    setRemoving(id);
    const ok = await actions.removeFromWaitlistPage(table, id);
    setRemoving(null);
    if (!ok) { showToast({ title: 'Couldn’t remove it', body: 'Check your connection and try again.', icon: 'alert-circle-outline' }); return; }
    if (table === 'waitlist') setEntries((list) => list?.filter((e) => e.id !== id) ?? null);
    else setNotes((list) => list?.filter((n) => n.id !== id) ?? null);
  };

  const copyAll = async () => {
    if (!entries?.length) return;
    await Clipboard.setStringAsync(entries.map((e) => e.email).join('\n'));
    haptics.tap();
    say('emails');
  };

  if (!currentUser?.isAdmin) {
    return <AdminsOnly title="Waitlist" />;
  }

  return (
    <Screen title="Waitlist" compactTitle onBack={() => goBack()} onRefresh={load}>
      <View style={styles.tabs}>
        <SegmentedControl<Tab>
          slide
          calm
          value={tab}
          onChange={setTab}
          segments={[
            { value: 'list', label: `Waitlist${entries?.length ? ` (${entries.length})` : ''}` },
            { value: 'feedback', label: `Feedback${notes?.length ? ` (${notes.length})` : ''}` },
          ]}
        />
      </View>

      <PaneFade of={tab}>
      {tab === 'list' ? (
        entries === null && failed.list ? (
          <EmptyState icon="cloud-offline-outline" title="Couldn’t load the waitlist" body="Check your connection and try again." action={{ label: 'Try again', onPress: again }} />
        ) : entries === null ? (
          // Dec 22 polish: the court spinner every other admin page waits on, not a bare line of text; the words stay for screen readers.
          <View style={styles.loading} accessible accessibilityLabel="Loading the waitlist…"><CourtSpinner size={28} /></View>
        ) : entries.length === 0 ? (
          <EmptyState icon="mail-outline" title="Nobody on the list yet" body="Signups from the waitlist page show up here, newest first." />
        ) : (
          <>
            <View style={styles.beta}>
              <Text style={styles.email}>Beta invites</Text>
              <Text style={styles.muted} accessibilityLiveRegion="polite">{betaLine}</Text>
              {beta?.live && beta.waiting > 0 ? (
                <Button
                  label={betaBusy ? 'Sending…' : 'Send beta invites'}
                  loading={betaBusy}
                  variant="secondary"
                  onPress={() => askSendBeta(beta.waiting)}
                />
              ) : null}
            </View>
            <View style={styles.summary}>
              <Text style={styles.summaryText}>
                {sources.map(([name, n]) => `${n} from ${name}`).join(' · ')}
              </Text>
              <Press accessibilityRole="button" accessibilityLabel={copied ? 'Copied all emails' : 'Copy all emails'} hitSlop={buttonShape.smallSlop} onPress={() => void copyAll()} style={styles.copy}>
                <CopyMark done={!!copied} color={colors.text} />
                <Text style={styles.copyText} accessibilityLiveRegion="polite">{copied ? `Copied ${entries.length}` : 'Copy all emails'}</Text>
              </Press>
            </View>
            <View style={styles.list}>
              <FoldList items={entries} keyOf={(entry) => entry.id} render={(entry, index) => (
                <View style={[styles.row, index > 0 && styles.rowDivider]}>
                  <View style={styles.rowWords}>
                    <Text style={styles.email} numberOfLines={1} selectable>{entry.email}</Text>
                    <Text style={styles.muted} numberOfLines={1}>
                      {[
                        entry.name,
                        entry.referredBy ? 'invited by a friend' : entry.source ? `from ${entry.source}` : null,
                        brought.get(codeOf(entry.id)) ? `brought ${brought.get(codeOf(entry.id))}` : null,
                        relativeTime(entry.createdAt),
                      ].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <Press accessibilityRole="button" accessibilityLabel={`Remove ${entry.email} from the waitlist`} disabled={removing === entry.id} onPress={() => confirm({ title: 'Remove from the waitlist?', message: `${entry.email} comes off the list for good.`, confirmLabel: 'Remove', destructive: true, onConfirm: () => remove('waitlist', entry.id) })} hitSlop={13}>
                    <Text style={styles.remove}>{removing === entry.id ? 'Removing…' : 'Remove'}</Text>
                  </Press>
                </View>
              )} />
            </View>
          </>
        )
      ) : notes === null && failed.feedback ? (
        <EmptyState icon="cloud-offline-outline" title="Couldn’t load feedback" body="Check your connection and try again." action={{ label: 'Try again', onPress: again }} />
      ) : notes === null ? (
        <View style={styles.loading} accessible accessibilityLabel="Loading feedback…"><CourtSpinner size={28} /></View>
      ) : notes.length === 0 ? (
        <EmptyState icon="chatbox-ellipses-outline" title="No feedback yet" body="Notes from the waitlist page’s feedback box show up here." />
      ) : (
        <View style={styles.list}>
          <FoldList items={notes} keyOf={(note) => note.id} render={(note, index) => (
            <View style={[styles.row, index > 0 && styles.rowDivider]}>
              <View style={styles.rowWords}>
                <Text style={styles.body} selectable>{note.message}</Text>
                <Text style={styles.muted} numberOfLines={1} selectable>
                  {[note.email ?? 'No email left', relativeTime(note.createdAt)].join(' · ')}
                </Text>
              </View>
              <Press accessibilityRole="button" accessibilityLabel="Remove this feedback note" disabled={removing === note.id} onPress={() => confirm({ title: 'Remove this note?', message: "It’s deleted for good.", confirmLabel: 'Remove', destructive: true, onConfirm: () => remove('site_feedback', note.id) })} hitSlop={13}>
                <Text style={styles.remove}>{removing === note.id ? 'Removing…' : 'Remove'}</Text>
              </Press>
            </View>
          )} />
        </View>
      )}
      </PaneFade>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  tabs: { paddingBottom: spacing.md },
  loading: { paddingVertical: spacing.xxl, alignItems: 'center' },
  summary: { gap: spacing.sm, paddingBottom: spacing.lg, alignItems: 'flex-start' },
  beta: { gap: spacing.sm, padding: spacing.lg, marginBottom: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'flex-start' },
  // One width whichever it says, as the Copy buttons on Invites and Links.
  copy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minWidth: 156, gap: 6, minHeight: buttonShape.smallHeight, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
  copyText: { ...typography.smallStrong, color: colors.text },
  summaryText: { ...typography.smallStrong, color: colors.textMuted },
  list: plainList,
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  rowWords: { flex: 1, gap: 3, minWidth: 0 },
  remove: { ...typography.smallStrong, color: colors.danger },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  email: { ...typography.bodyStrong, color: colors.text },
  body: { ...typography.body, color: colors.text },
  muted: { ...typography.small, color: colors.textMuted },
});
