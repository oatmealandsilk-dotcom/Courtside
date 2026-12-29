import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { RewardPick } from '@/data/types';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { buttonShape, colors, spacing, typography } from '@/theme';
import { REWARDS, pickWords } from './affiliate';

const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** One pick's key, for which one is saving. */
export const pickKey = (p: Pick<RewardPick, 'affiliateId' | 'tier'>) => `${p.affiliateId}:${p.tier}`;

/**
 * Admin → Invites: an affiliate's reward picks under their numbers (migration
 * 244), one line each, "25  Cap · Cream · one size", with Mark sent until the
 * owner has sent it, then "Sent 18 Dec". Nothing when they have picked none.
 */
export function AdminRewardPicks({ picks, busy, onMarkSent }: {
  picks: RewardPick[] | undefined;
  /** pickKey of the one saving. */
  busy: string | null;
  onMarkSent: (pick: RewardPick) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  if (!picks?.length) return null;
  return (
    <View style={styles.wrap}>
      <Text style={styles.head}>Reward picks</Text>
      {[...picks].sort((a, b) => a.tier - b.tier).map((p) => {
        const words = pickWords(p, true);
        const line = `${p.tier} players: ${words}`;
        // What comes with it whatever they picked (the top step's Ambassador badge).
        const extra = REWARDS.find((r) => r.at === p.tier)?.extra;
        const saving = busy === pickKey(p);
        return (
          <View key={p.tier} style={styles.row}>
            {/* The step in a column of its own, so the picks line up: "25  Cap · Court green · one size". Dec 22 polish: the
                step and the words share a top edge, so a pick that wraps keeps its number on its first line, not halfway down. */}
            <View style={styles.pick}>
              <Text style={styles.tier}>{p.tier}</Text>
              <View style={styles.words}>
                <Text style={[styles.line, p.sentAt && styles.lineSent]} numberOfLines={2}>{words}</Text>
                {extra ? <Text style={styles.extra}>{`+ ${extra}`}</Text> : null}
              </View>
            </View>
            {p.sentAt ? (
              <Text style={styles.sent}>{`Sent ${shortDate(p.sentAt)}`}</Text>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Mark sent: ${line.replace(/ · /g, ', ')}${extra ? `, plus the ${extra}` : ''}`}
                hitSlop={7}
                disabled={saving}
                onPress={() => onMarkSent(p)}
                style={({ pressed }) => [styles.mark, (saving || pressed) && styles.markBusy]}
              >
                <Text style={styles.markText}>{saving ? 'Saving…' : 'Mark sent'}</Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // Under the numbers, on their left edge (the avatar's width and gap in).
  wrap: { gap: 6, paddingLeft: 40 + spacing.md },
  head: { ...typography.caption, letterSpacing: 0, color: colors.textFaint },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 30 },
  pick: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  tier: { ...typography.smallStrong, color: colors.textMuted, width: 20, fontVariant: ['tabular-nums'] },
  words: { flex: 1, minWidth: 0 },
  line: { ...typography.smallStrong, color: colors.text, fontVariant: ['tabular-nums'] },
  extra: { ...typography.small, color: colors.textMuted },
  lineSent: { color: colors.textMuted },
  sent: { ...typography.small, color: colors.textFaint },
  // An outline beside the row's filled "Mark paid": the gear is not money.
  mark: { minHeight: buttonShape.smallHeight, paddingHorizontal: 12, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  markBusy: { opacity: 0.6 },
  markText: { ...typography.smallStrong, color: colors.text },
});
