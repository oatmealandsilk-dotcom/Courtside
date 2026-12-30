import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated from 'react-native-reanimated';

import { Button, Collapse, Field } from '@/components/ui';
import { MenuSheet } from '@/components/MenuSheet';
import { Tappable } from '@/components/Tappable';
import { confirmAfterMenu } from '@/lib/confirm';
import { show as showToast } from '@/lib/toast';
import type { CoachResult } from '@/data/types';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { Head } from '../Parts';
import { ARRIVE } from './arrive';

const EMPTY = { client: '', focus: '', before: '', after: '', weeks: '', note: '' };

/**
 * What changed for the people they coach. Nothing yet: only the coach sees the part, with the way to add one.
 * The coach's own each have a "…": Delete result (the owner, Dec 18: "Coach should be able to take down their tips etc").
 */
export function Results({ results, owner }: { results: CoachResult[]; owner: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  // The "…" menu: which result it was opened on (kept while the sheet drops away).
  const [menu, setMenu] = useState<{ result: CoachResult; open: boolean } | null>(null);
  if (!owner && !results.length) return null;
  // The database's own limits (coach_results): a whole number of weeks, up to ten years, and each line this long.
  const weeksOk = /^\d{1,3}$/.test(draft.weeks.trim()) && Number(draft.weeks) >= 1 && Number(draft.weeks) <= 520;
  const ready = draft.client.trim() && draft.focus.trim() && draft.before.trim() && draft.after.trim() && weeksOk;
  const save = async () => {
    if (!ready || saving) return;
    setSaving(true);
    // Emptied and folded once it is in: one that didn't save keeps its words here (its toast says why).
    const saved = await actions.addCoachResult({ clientName: draft.client.trim(), focus: draft.focus.trim(), before: draft.before.trim(), after: draft.after.trim(), weeks: Number(draft.weeks), note: draft.note.trim() || undefined });
    setSaving(false);
    if (!saved) return;
    setDraft(EMPTY);
    setAdding(false);
  };
  const set = (key: keyof typeof EMPTY) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));
  // Asked once, from the menu, the way a post's Delete asks.
  const askToDelete = (result: CoachResult) => confirmAfterMenu({
    title: 'Delete this result?',
    message: 'It comes off your page. This can’t be undone.',
    confirmLabel: 'Delete',
    destructive: true,
    onConfirm: () => {
      actions.deleteCoachResult(result.id);
      showToast({ title: 'Result deleted', icon: 'trash-outline' });
    },
  });
  return (
    <>
      <Head title="Results" action={owner ? { label: adding ? 'Cancel' : 'Add a result', spoken: adding ? 'Cancel' : 'Add a result', onPress: () => setAdding((v) => !v) } : undefined} />
      {owner ? (
        <Collapse open={adding}>
          <View style={styles.form}>
            <Field label="Player (first name or username)" value={draft.client} onChangeText={set('client')} autoCapitalize="words" maxLength={60} />
            <Field label="What you worked on" value={draft.focus} onChangeText={set('focus')} maxLength={80} />
            <View style={styles.pair}>
              <View style={styles.half}><Field label="Before" value={draft.before} onChangeText={set('before')} maxLength={40} /></View>
              <View style={styles.half}><Field label="After" value={draft.after} onChangeText={set('after')} maxLength={40} /></View>
              <View style={styles.weeks}><Field label="Weeks" value={draft.weeks} onChangeText={set('weeks')} keyboardType="number-pad" /></View>
            </View>
            {draft.weeks.trim() && !weeksOk ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small} accessibilityLiveRegion="polite">Weeks is a whole number, from 1 to 520.</Text> : null}
            <Field label="One line on how (optional)" value={draft.note} onChangeText={set('note')} maxLength={200} />
            <Button label="Add to my page" onPress={() => void save()} disabled={!ready} loading={saving} full />
          </View>
        </Collapse>
      ) : null}
      <View style={styles.list}>
        {results.length ? results.map((r, i) => {
          const weeks = `${r.weeks} ${r.weeks === 1 ? 'week' : 'weeks'}`;
          return (
            <Reanimated.View key={r.id} entering={ARRIVE} style={[styles.row, i > 0 && styles.line]}>
              <View accessible accessibilityLabel={`${r.focus}, from ${r.before} to ${r.after}. ${r.clientName}, ${weeks}.${r.note ? ` ${r.note}` : ''}`} style={styles.said}>
              <View style={styles.words}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>{r.focus}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{r.clientName} · {weeks}</Text>
                {r.note ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{r.note}</Text> : null}
              </View>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.change}>{r.before}{'  '}<Ionicons name="arrow-forward" size={14} color={colors.textFaint} />{'  '}{r.after}</Text>
              </View>
              {owner ? (
                <Tappable accessibilityRole="button" accessibilityLabel={`Options for ${r.focus}`} onPress={() => setMenu({ result: r, open: true })} hitSlop={10} style={styles.more}>
                  <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
                </Tappable>
              ) : null}
            </Reanimated.View>
          );
        }) : <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.none]}>Show players what changed for the people you coach.</Text>}
      </View>
      {owner ? (
        <MenuSheet
          visible={!!menu?.open}
          onClose={() => setMenu((m) => m && { ...m, open: false })}
          items={menu ? [{ icon: 'trash-outline', label: 'Delete result', danger: true, onPress: () => askToDelete(menu.result) }] : []}
        />
      ) : null}
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  form: { gap: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.sm },
  pair: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  weeks: { width: 84 },
  list: { marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: 10 },
  // What the row says, read as one; your own "…" sits after it.
  said: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  more: { paddingTop: 1 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  words: { flex: 1, minWidth: 0 },
  name: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text },
  small: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  none: { paddingTop: spacing.sm },
  // The two numbers on one line; long ones break after the arrow, never wider than about half the row.
  change: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text, fontVariant: ['tabular-nums'], textAlign: 'right', maxWidth: '55%' },
});
