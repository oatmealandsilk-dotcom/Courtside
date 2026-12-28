import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui';
import type { HitRequest, ID } from '@/data/types';
import { DayTile } from '@/features/hits/DayTile';
import { joinedCount, spotsFor, spotsWords } from '@/features/hits/audience';
import { hitShort } from '@/features/hits/format';
import { isFlexibleHit } from '@/features/hits/flexible';
import { canLeaveHit, useLeaveHit } from '@/features/hits/useLeaveHit';
import { useJoinHit } from '@/features/hits/useJoinHit';
import { isHitPageOf, openOrReturn } from '@/lib/goBack';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { buttonShape, colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * The next hit, in one row: its day, when and where, who is in and how many spots are left, with I'm in at the end (or
 * the way back out, once you are). The rest of the row opens the hit. Pinned under a chat's header and on a group's page.
 * `chatId`: the chat it is shown in. "I'm in" there keeps you where you are; the hit's own chat is a tap away in the note.
 */
export function NextHit({ hit, chatId, onLeft }: { hit: HitRequest; chatId?: ID; onLeft?: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, currentUserId } = useApp();
  const { join, busy } = useJoinHit(hit, {
    then: (open) => showToast({ title: 'You’re in', body: hitShort(hit.startsAt), icon: 'checkmark-circle-outline', action: { label: 'Open its chat', onPress: open } }),
  });
  const leave = useLeaveHit(hit, onLeft && hit.conversationId === chatId ? { close: onLeft } : undefined);
  const inIt = [hit.authorId, ...hit.joinedIds].flatMap((id) => { const u = users.find((x) => x.id === id); return u ? [u] : []; });
  const mine = hit.authorId === currentUserId;
  const joined = !!currentUserId && hit.joinedIds.includes(currentUserId);
  const canJoin = !mine && !joined && !!currentUserId && spotsFor(hit, currentUserId) > 0;
  const where = isFlexibleHit(hit) ? 'Court not picked yet' : hit.place.name;
  const count = 1 + joinedCount(hit);
  const spots = spotsWords(hit, currentUserId);
  return (
    <View style={styles.row}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Next hit: ${hitShort(hit.startsAt)}, ${where}. ${count} in, ${spots}`} onPress={() => openOrReturn(`/hit-request/${hit.id}`, isHitPageOf(hit.id))} style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
        <DayTile startsAt={hit.startsAt} />
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.when} numberOfLines={1}>{hitShort(hit.startsAt)} <Text style={styles.where}>{isFlexibleHit(hit) ? '' : 'at '}{where}</Text></Text>
          <View style={styles.who}>
            <View style={styles.faces}>
              {inIt.slice(0, 4).map((u, i) => <View key={u.id} style={[styles.face, i > 0 && styles.faceOver]}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={18} /></View>)}
            </View>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.spots} numberOfLines={1}>{joined || mine ? 'You’re in · ' : ''}{spots}</Text>
          </View>
        </View>
      </Pressable>
      {canJoin ? (
        <Pressable accessibilityRole="button" accessibilityLabel="I’m in" accessibilityState={{ busy }} disabled={busy} hitSlop={6} onPress={() => { void join(); }} style={({ pressed }) => [styles.join, (pressed || busy) && styles.pressed]}>
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.joinText}>I’m in</Text>
        </Pressable>
      ) : canLeaveHit(hit, currentUserId) ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Can’t make it. Free your spot in this hit" hitSlop={8} onPress={leave} style={({ pressed }) => [styles.leave, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.leaveText}>Can’t make it</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64 },
  open: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10 },
  words: { flex: 1, minWidth: 0, gap: 3 },
  when: { ...typography.body, ...font('600'), fontSize: 15, lineHeight: 19, color: colors.text },
  where: { ...font('400') },
  who: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  faces: { flexDirection: 'row' },
  face: { borderRadius: 11, borderWidth: 1.5, borderColor: colors.bg },
  faceOver: { marginLeft: -7 },
  spots: { ...typography.small, color: colors.textMuted, flexShrink: 1 },
  join: { paddingHorizontal: 16, height: 36, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  joinText: { ...typography.smallStrong, color: colors.bg },
  leave: { minHeight: 36, justifyContent: 'center' },
  leaveText: { ...typography.smallStrong, color: colors.textMuted },
  pressed: { opacity: PRESS_DIM },
});
