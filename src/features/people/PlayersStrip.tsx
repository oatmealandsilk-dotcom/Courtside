import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { HoldFace } from '@/components/HoldFace';
import { FollowPill } from '@/components/FollowPill';
import { LevelPill } from '@/components/LevelPill';
import { Avatar } from '@/components/ui';
import type { Suggestion } from '@/features/people/suggestions';
import { lockPageSwipe } from '@/features/navigation/swipeLock';
import { confirmUnfollow } from '@/lib/confirm';
import { webHitArea } from '@/lib/webHitArea';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, radius, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

/** On the website, where hitSlop does nothing, Not now takes a bigger tap area with nothing moving. */
const NOT_NOW_HIT = webHitArea(12, 10);
/** A card's x on the website: its box grown round the same middle, in the card's corner. */
const HIDE_HIT = Platform.OS === 'web' ? { top: 0, right: 0, width: 38, height: 38 } : null;

/**
 * "Players you might know": the who-to-follow strip the For you feed carried on one of its pages, as its own piece
 * (Dec 17) so the Feed's posts can carry it too (discoverPeople's DISCOVER_STRIP). A title and one line, then a sideways
 * row of cards, each the picture, the name, why they are here, the level in its colour, and Follow; a card opens the
 * profile. Drawn exactly as it was; given `onNotNow` and `onHide` (the Feed's posts), Not now sits on the title's line
 * and each card has a small x, People you may know's own (pymk.ts): hidden in one place, hidden in the other.
 *
 * `edge`: how far the row runs out past the page's margin, to the screen's edges (a card half in view says there is
 * more this way). Its own sideways bar: nativeID and lockPageSwipe keep the page's swipe off it.
 */
export function PlayersStrip({ list, onFollowed, edge = 20, onNotNow, onHide }: {
  list: Suggestion[];
  /** Heard when Follow is tapped (not Unfollow), so the strip can keep that card where it is, saying Following. */
  onFollowed: (id: string) => void;
  edge?: number;
  onNotNow?: () => void;
  onHide?: (id: string) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const { followingIds, actions } = useApp();
  if (!list.length) return null;
  return (
    <View style={styles.strip}>
      <View style={[styles.stripHead, onNotNow && styles.stripHeadRow]}>
        <View style={onNotNow ? styles.headWords : styles.stripHead}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} accessibilityRole={onNotNow ? 'header' : undefined} style={styles.stripTitle}>Players you might know</Text>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.stripSub}>Based on who you talk to and where you play.</Text>
        </View>
        {onNotNow ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Not now" accessibilityHint="Hides players to follow for a few days" hitSlop={10} onPress={onNotNow} style={({ pressed }) => [NOT_NOW_HIT, pressed && { opacity: PRESS_DIM }]}>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.notNow}>Not now</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView
        horizontal
        nativeID="who-to-follow"
        onTouchStart={() => lockPageSwipe(true)}
        onTouchEnd={() => lockPageSwipe(false)}
        onTouchCancel={() => lockPageSwipe(false)}
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, marginHorizontal: -edge }}
        contentContainerStyle={[styles.stripRow, { paddingHorizontal: edge }]}
      >
        {list.map(({ user, reason }) => (
          <View key={user.id} style={styles.stripCard}>
            <Pressable accessibilityRole="link" accessibilityLabel={onHide ? `${user.name}, ${reason}` : undefined} onPress={() => router.push(`/user/${user.id}`)} style={styles.stripBody}>
              <HoldFace nested onPress={() => router.push(`/user/${user.id}`)}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={44} ring={user.isCoach} /></HoldFace>
              <View style={styles.stripWords}>
                <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.stripName} numberOfLines={1}>{user.name}</Text>
                <Text style={styles.stripReason} numberOfLines={1}>{reason}</Text>
              </View>
              <LevelPill profile={user.profile} userId={user.id} small stacked />
            </Pressable>
            <FollowPill following={followingIds.includes(user.id)} userId={user.id} onPress={() => { onFollowed(user.id); if (followingIds.includes(user.id)) confirmUnfollow(user, () => actions.toggleFollow(user.id)); else actions.toggleFollow(user.id); }} small name={user.name} />
            {/* After the face, so a screen reader meets the person first. */}
            {onHide ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Hide ${user.name}`} hitSlop={8} onPress={() => onHide(user.id)} style={({ pressed }) => [styles.hide, HIDE_HIT, pressed && { opacity: PRESS_DIM }]}>
                <Ionicons name="close" size={16} color={colors.textFaint} />
              </Pressable>
            ) : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  strip: { gap: 8, paddingBottom: 2 },
  // The title and its line, 2 apart (For you's strip, as it always was).
  stripHead: { gap: 2 },
  // With Not now: the title and its line at the left, Not now at the right, level with the title.
  stripHeadRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  headWords: { flex: 1, minWidth: 0, gap: 2 },
  stripTitle: { ...typography.heading, fontSize: 16, color: colors.text },
  stripSub: { ...typography.small, color: colors.textMuted },
  notNow: { ...typography.smallStrong, color: colors.textMuted, paddingTop: 2 },
  stripRow: { gap: 10, paddingHorizontal: 20, paddingVertical: 6 },
  // A card per player: the picture first, the name, the level in its colour, why they're here.
  stripCard: {
    width: 136,
    padding: 12,
    gap: 10,
    // A card with one line more (a rating's "Not verified") makes the row taller: Follow stays level across it.
    justifyContent: 'space-between',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  stripBody: { alignItems: 'center', gap: 6 },
  stripWords: { alignItems: 'center', gap: 2 },
  stripName: { ...typography.bodyStrong, fontSize: 14, color: colors.text, textAlign: 'center' },
  stripReason: { ...typography.small, fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  hide: { position: 'absolute', top: 4, right: 4, width: 26, height: 26, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
});
