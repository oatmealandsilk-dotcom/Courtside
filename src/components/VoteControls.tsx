import { useThemedStyles } from '@/theme/ThemeProvider';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, font, withAlpha } from '@/theme';
import { compactNumber } from '@/lib/format';
import { TextScale } from '@/theme/textScale';
import { LESS_AI_DISCUSS } from '@/theme/look';
import { useAhead } from '@/lib/useAhead';
import { PickFill, PickWords } from '@/components/PickEase';
import { Press } from '@/components/Press';
import { WebHitLayer } from '@/components/WebHitLayer';

/** A vote (36pt tall) to 44pt: up and down only, the other vote sits 6pt beside it. */
const VOTE_SLOP = { top: 4, bottom: 4 } as const;

export function voteCounts(item: { votes: number; votedBy: Record<string, 1 | -1> }) {
  const votes = Object.values(item.votedBy);
  const up = votes.filter(v => v === 1).length;
  const down = votes.filter(v => v === -1).length;
  // Fixtures retain an anonymous score; preserve it alongside recorded votes.
  const anonymous = item.votes - up + down;
  return { up: up + Math.max(0, anonymous), down: down + Math.max(0, -anonymous) };
}
/** The item as it will stand once the app has this vote in place of the one it holds now (0: none). */
function withVote(item: { votes: number; votedBy: Record<string, 1 | -1> }, userId: string, was: 1 | -1 | 0, vote: 1 | -1 | 0) {
  const { [userId]: _was, ...votedBy } = item.votedBy;
  if (vote) votedBy[userId] = vote;
  return { votes: item.votes - was + vote, votedBy };
}
export function VoteControls({ item, userId, onVote, compact = false }: {
  item: { id: string; votes: number; votedBy: Record<string, 1 | -1> };
  userId?: string | null;
  onVote: (direction: 1 | -1) => void;
  /** A very narrow window (a thread card's footer under 320): 6 each side in place of 10, and a count's room 44. */
  compact?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  // Drawn from the tap itself, the app's own redraw (and a list sorted by votes moving) following behind (useAhead).
  const inStore = userId ? item.votedBy[userId] ?? 0 : 0;
  const { shown: vote, send } = useAhead<1 | -1 | 0>(item.id, inStore);
  const counts = voteCounts(userId && vote !== inStore ? withVote(item, userId, inStore, vote) : item);
  return <View style={styles.row}>{([1, -1] as const).map(direction => {
    const active = vote === direction;
    const label = direction === 1 ? 'Upvote' : 'Downvote';
    const count = direction === 1 ? counts.up : counts.down;
    return <Press reach={false} key={direction} accessibilityRole="button" accessibilityLabel={`${label}, ${count}`}
      accessibilityState={{ selected: active }} hitSlop={VOTE_SLOP} onPress={event => { event.stopPropagation(); send(was => (was === direction ? 0 : direction), () => onVote(direction)); }}
      style={[styles.button, compact && styles.compact]}>
      {/* The arrow turns at the tap; the tint behind it eases in and out, as every other choice does. */}
      <PickFill on={active} style={[styles.tint, direction === 1 ? styles.active : styles.activeDown]} />
      <WebHitLayer slop={VOTE_SLOP} />
      {/* A downvote reads red, an upvote green (Oct 30, owner: "Down voting should be red"). */}
      <Ionicons name={direction === 1 ? 'arrow-up-outline' : 'arrow-down-outline'} size={18} color={active ? (direction === 1 ? colors.brand : colors.danger) : colors.textMuted}/>
      {LESS_AI_DISCUSS && !count ? null : <PickWords maxFontSizeMultiplier={TextScale.CHROME} style={[styles.count, active && { color: direction === 1 ? colors.brand : colors.danger }]}>{compactNumber(count)}</PickWords>}
    </Press>;
  })}</View>;
}
const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  // The hand-made look (Oct 24): no grey pill behind the votes, a pale brand tint only once you vote.
  // A zero count is hidden there, so each button keeps room for a one-digit count (52): the first vote's number
  // fills that room instead of widening the button and pushing what sits beside it.
  button: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, minHeight: 36, borderRadius: 20, backgroundColor: LESS_AI_DISCUSS ? 'transparent' : colors.bgElevated, ...(LESS_AI_DISCUSS ? { minWidth: 52 } : null) },
  compact: { paddingHorizontal: 6, ...(LESS_AI_DISCUSS ? { minWidth: 44 } : null) },
  tint: { borderRadius: 20 },
  active: { backgroundColor: colors.brandDim },
  activeDown: { backgroundColor: withAlpha(colors.danger, 0.12) },
  count: { color: colors.textMuted, fontSize: 12, ...font('600') },
});
