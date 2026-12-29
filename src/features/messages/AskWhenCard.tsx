import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated from 'react-native-reanimated';

import { PickBox, PickMark } from '@/components/PickEase';
import { Avatar } from '@/components/ui';
import type { ID, Message, User } from '@/data/types';
import { ASK_MARKS, askDate, askVotes } from '@/features/messages/askWhen';
import { colors, font, radius, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** The card's width; on a small phone it stops where a message bubble would. */
const CARD_W = 262;
/** A bar growing or shrinking to its share of the votes, as they come in. */
const BAR_EASE = { transitionProperty: 'width' as const, transitionDuration: 240, transitionTimingFunction: 'ease-out' as const };

/**
 * "When works?" in a chat (askWhen): a bar for each time, filled by its share of the votes, with the faces of whoever
 * picked it. A tap is your vote, a tap on it again takes it back. Once a time has a vote, Set up a hit opens the hit
 * sheet on the leading one.
 */
export function AskWhenCard({ message, times, me, faceOf, canVote, onVote, onHit, onLongPress }: {
  message: Message; times: string[]; me: ID | null; faceOf: (id: ID) => User | undefined;
  canVote: boolean; onVote: (mark: string) => void; onHit?: (at: Date) => void; onLongPress?: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const votes = askVotes(message, times.length);
  const most = Math.max(...votes.map((v) => v.length));
  const total = votes.reduce((n, v) => n + v.length, 0);
  const best = most > 0 ? askDate(times[votes.findIndex((v) => v.length === most)], message.createdAt) : null;
  const { width: winW } = useWindowDimensions();
  return (
    <Pressable accessible={false} onLongPress={onLongPress} delayLongPress={320} style={[styles.card, { width: Math.min(CARD_W, winW - 92) }]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>When works?</Text>
      {times.map((time, i) => {
        const who = votes[i];
        const mine = !!me && who.includes(me);
        return (
          <Pressable
            key={time}
            accessibilityRole="radio"
            accessibilityState={{ checked: mine, disabled: !canVote }}
            accessibilityLabel={`${time}, ${who.length} ${who.length === 1 ? 'vote' : 'votes'}`}
            disabled={!canVote}
            onPress={() => onVote(ASK_MARKS[i])}
            onLongPress={onLongPress}
            delayLongPress={320}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <PickBox style={[styles.option, mine && styles.optionMine]}>
            <Reanimated.View style={[styles.fill, { width: `${total ? Math.round((who.length / total) * 100) : 0}%` }, !still && BAR_EASE]} />
            {/* The tick comes in over the empty circle, which steps aside for it. */}
            <View style={styles.pick}>
              {mine ? null : <Ionicons name="ellipse-outline" size={18} color={colors.textFaint} />}
              <PickMark on={mine}><Ionicons name="checkmark-circle" size={18} color={colors.brand} /></PickMark>
            </View>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.time, mine && styles.timeMine]} numberOfLines={winW < 360 ? 2 : 1}>{time}</Text>
            <View style={styles.faces}>
              {who.slice(0, 3).map((id, n) => {
                const u = faceOf(id);
                return <View key={id} style={[styles.face, n > 0 && styles.faceOver, n > 0 && who.length > 2 && styles.faceTight]}><Avatar name={u?.name ?? '?'} seed={u?.avatarSeed ?? id} uri={u?.avatarUrl} size={20} /></View>;
              })}
              {who.length > 3 ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.more}>+{who.length - 3}</Text> : null}
            </View>
            </PickBox>
          </Pressable>
        );
      })}
      {onHit && best && best.getTime() > Date.now() ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Set up a hit, ${times[votes.findIndex((v) => v.length === most)]}`} onPress={() => onHit(best)} hitSlop={4} style={({ pressed }) => [styles.hit, pressed && { opacity: PRESS_DIM }]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hitText}>Set up a hit</Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  card: { padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: 6 },
  title: { ...typography.bodyStrong, color: colors.text, marginBottom: 2 },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  optionMine: { borderColor: colors.brand },
  pick: { width: 18, height: 18 },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.brandDim },
  pressed: { opacity: PRESS_DIM },
  time: { ...typography.body, fontSize: 14, color: colors.text, flex: 1, minWidth: 0 },
  timeMine: { ...font('600') },
  faces: { flexDirection: 'row', alignItems: 'center' },
  face: { borderRadius: 12, borderWidth: 2, borderColor: colors.surface },
  faceOver: { marginLeft: -8 },
  // Three faces sit closer, so the time beside them stays on its one line.
  faceTight: { marginLeft: -12 },
  more: { ...typography.small, fontSize: 12, color: colors.textMuted, marginLeft: 3 },
  hit: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  hitText: { ...typography.bodyStrong, fontSize: 15, color: colors.text },
});
