import { PRESS_DIM } from '@/theme/press';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { HeadToHead, ID } from '@/data/types';
import { dayWords } from '@/features/activity/format';
import { recordLine, scoreText, spokenScore } from '@/features/activity/score';
import { startRematch } from '@/features/hits/rematch';
import { Collapse } from '@/components/ui/Collapse';
import { useApp, useReach } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { buttonShape, colors, font, radius, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { PROFILE_POLISH } from '@/features/profile/profilePolish';

/** Each player's record as last answered, by your account and theirs, for this run of the app. */
const seen = new Map<string, HeadToHead | null>();

/**
 * Your record against this player, on their profile (Oct 4, owner;
 * head_to_head, migration 91): "You lead 3–2", the last result with its
 * score, and "Rematch?" (the hit form as an invite for them only, the last
 * score in its note). Only scored matches across the net that you are both
 * confirmed on count; with none, nothing shows. Asked again whenever your
 * tags change (a tag accepted, a score edited).
 */
export function HeadToHeadCard({ userId, name }: { userId: ID; name: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions, sessionTags, sessions, currentUserId } = useApp();
  useReach();
  // The record last seen for them is drawn at once, so the profile arrives whole on every visit after the first, and
  // it is asked for again quietly (sweep Dec 15, round 4: it was asked anew on each visit, and grew in and shoved the
  // Tennis profile and the posts down every time).
  const key = `${currentUserId ?? ''}:${userId}`;
  const [record, setRecord] = useState<HeadToHead | null>(() => seen.get(key) ?? null);
  useEffect(() => {
    let on = true;
    setRecord(seen.get(key) ?? null);
    void actions.headToHead(userId).then((h) => { seen.set(key, h); if (on) setRecord(h); }).catch(() => undefined);
    return () => { on = false; };
  }, [key, userId, currentUserId, sessionTags, sessions, actions]);

  const first = name.trim().split(/\s+/)[0] || name;
  const line = recordLine(record, first);
  // Its record comes after the page has drawn: the card opens with a smooth height
  // change rather than dropping in and shoving everything below it (Oct 22).
  if (!record || !line) return <Collapse open={false} unclip>{null}</Collapse>;
  const last = record.last;
  // The dot held to the score and the day with no-break spaces (sweep Dec 15): a line never starts or ends on "·".
  // Dec 22 polish: each set held whole too (a word joiner either side of its dash), so a line breaks between sets, never
  // inside one: it broke as "(10–" over "7)".
  const lastWords = last ? `Last: ${last.won ? 'Won' : 'Lost'} ${scoreText(last.sets).replace(/–/g, '\u2060–\u2060')}\u00A0·\u00A0${dayWords(last.day)}` : null;
  // Only someone you may message, as "Ask to hit" on the map (an adult, or a teen who follows you):
  // otherwise the form would open with nobody to invite (Oct 5, review).
  const canAsk = actions.canMessage(userId);
  return (
    <Collapse open unclip>
    <View style={styles.gap}>
    <View style={[styles.card, PROFILE_POLISH && styles.cardPolished]} accessible={false}>
      {/* Its words open the two of you side by side (app/head-to-head, Jan 1). */}
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/head-to-head', params: { with: userId } })} accessibilityLabel={`Head to head with ${first}: ${line}.${last ? ` Last match, you ${last.won ? 'won' : 'lost'} ${spokenScore(last.sets)}, ${dayWords(last.day)}.` : ''}`} style={({ pressed }) => [styles.words, pressed && styles.pressed]}>
        <Text style={styles.eyebrow}>Head to head</Text>
        <Text style={styles.record} numberOfLines={1}>{line}</Text>
        {/* Two lines: one cut the day off a three-set score ("· Yes…"). */}
        {lastWords ? <Text style={styles.last} numberOfLines={2}>{lastWords}</Text> : null}
      </Pressable>
      {canAsk ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Rematch with ${first}: invite them to hit`}
          hitSlop={6}
          onPress={() => startRematch(userId, last?.sets)}
          style={({ pressed }) => [styles.rematch, pressed && styles.pressed]}
        >
          <Ionicons name="repeat-outline" size={16} color={colors.bg} />
          <Text style={styles.rematchText}>Rematch?</Text>
        </Pressable>
      ) : null}
    </View>
    </View>
    </Collapse>
  );
}

const styleDefinitions = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: 16, borderRadius: corner(20), borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface },
  // The profile polish (profilePolish): the hairline edge the Tennis profile card under it and your own Coach studio / Saved list have.
  cardPolished: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  // The space under the card, inside the fold, so it opens and closes with it.
  gap: { paddingBottom: spacing.md },
  words: { flex: 1, minWidth: 0, gap: 2 },
  eyebrow: { ...typography.smallStrong, color: colors.textMuted },
  // Dec 22 polish: medium, as every title above 17pt is (DESIGN's Medium Top Rule; it was 700), tracking tightened to match.
  record: { ...font('500'), fontSize: 20, letterSpacing: -0.5, color: colors.text, fontVariant: ['tabular-nums'] },
  last: { ...typography.small, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  rematch: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.text },
  // A pill's label at the app's pill weight (600; it was 700).
  rematchText: { ...font('600'), fontSize: 14, color: colors.bg },
  pressed: { opacity: PRESS_DIM },
});
