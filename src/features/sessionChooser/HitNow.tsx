import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Href } from 'expo-router';

import { Submit } from '@/components/sheet/SheetForm';
import { Avatar } from '@/components/ui';
import type { HitRequest, User } from '@/data/types';
import { hitWhenHere } from '@/features/hits/courtClock';
import { placeLabel } from '@/features/hits/flexible';
import { finishWay, finishable, hitSheet, matesOf } from '@/features/hits/plays';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';

/**
 * The Session sheet while a hit of yours is on (Dec 31, Robert: "is every function intuitive and findable"): who it is with,
 * and its one thing to do. Start the clock from half an hour before it, Finish your hit from half an hour after its start.
 * Something else (hitting on your own first) stays one quiet line under it.
 */
export function HitNow({ hit, go }: { hit: HitRequest; go: (to: Href) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, currentUserId: me, blockedIds, blockedMeIds, hitPlays, liveSession } = useApp();
  const mates = matesOf(hit, me, [...blockedIds, ...blockedMeIds]).map((id) => byId(users).get(id)).filter((u): u is User => !!u);
  const finish = finishable(hit, hitPlays, me);
  return (
    <View style={styles.box}>
      <View style={styles.head}>
        {mates.length ? <View style={styles.faces}>{mates.slice(0, 3).map((u, i) => <View key={u.id} style={i ? styles.over : undefined}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={44} /></View>)}</View> : null}
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title} numberOfLines={1}>{mates.length === 1 ? `Your hit with ${mates[0].name.split(' ')[0]}` : 'Your hit'}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.where} numberOfLines={2}>{`${hitWhenHere(hit)} · ${placeLabel(hit.place)}`}</Text>
        </View>
      </View>
      <Submit label={finish ? 'Finish your hit' : 'Start the clock'} onPress={() => go(finish ? finishWay(hit.id, liveSession) : hitSheet(hit.id, 'start'))} />
      <Pressable accessibilityRole="button" onPress={() => go('/start-session?other=1')} style={({ pressed }) => [styles.quiet, pressed && { opacity: PRESS_DIM }]}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietText}>Start something else</Text>
      </Pressable>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  box: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xs },
  faces: { flexDirection: 'row' },
  over: { marginLeft: -12 },
  words: { flex: 1, minWidth: 0 },
  title: { ...typography.heading, color: colors.text },
  where: { ...typography.small, color: colors.textMuted },
  quiet: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  quietText: { ...typography.bodyStrong, color: colors.textMuted },
});
