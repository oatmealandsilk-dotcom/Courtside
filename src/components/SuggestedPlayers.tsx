import React, { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Reanimated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { HoldFace } from '@/components/HoldFace';
import { FollowPill } from '@/components/FollowPill';
import { Avatar } from '@/components/ui';
import { useSuggestedPlayers } from '@/features/people/suggestions';
import { confirmUnfollow } from '@/lib/confirm';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, lift, radius, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

/**
 * "Suggested for you", the way Instagram fills the space under a private
 * account: a sideways row of cards, each a face, a name, why they are here
 * and a Follow button. `near` leans it toward the town of the profile it sits
 * on; `exclude` keeps that profile itself out.
 *
 * Under a profile's Follow (discoverPeople's PROFILE_MORE_PLAYERS): `friendsOf` puts the people that profile follows
 * first ("Followed by Sam"), `least` keeps the row away until it has that many, `onClose` puts a small x on the title's
 * line, and `grow` opens the row by growing its height from nothing (never a fade), Reduce Motion at once.
 */
export function SuggestedPlayers({ near, exclude, friendsOf, least = 1, onClose, grow = false }: { near?: string; exclude?: string[]; friendsOf?: string[]; least?: number; onClose?: () => void; grow?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { followingIds, actions } = useApp();
  const [followedHere, setFollowedHere] = useState<string[]>([]);
  const list = useSuggestedPlayers({ keep: followedHere, near, exclude, friendsOf }).slice(0, 10);
  if (list.length < least || !list.length) return null;
  const body = (
    <View style={styles.wrap}>
      {onClose ? (
        <View style={styles.titleRow}>
          <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" numberOfLines={1} style={[styles.title, styles.titleFlex]}>Suggested for you</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close suggestions" hitSlop={10} onPress={onClose} style={({ pressed }) => [styles.close, pressed && { opacity: PRESS_DIM }]}>
            <Ionicons name="close" size={20} color={colors.textMuted} />
          </Pressable>
        </View>
      ) : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>Suggested for you</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroller} contentContainerStyle={styles.row}>
        {list.map(({ user, reason }) => {
          const following = followingIds.includes(user.id);
          return (
            <View key={user.id} style={styles.card}>
              <Pressable accessibilityRole="link" accessibilityLabel={`${user.name}, ${reason}`} onPress={() => router.push(`/user/${user.id}`)} style={styles.body}>
                <HoldFace nested onPress={() => router.push(`/user/${user.id}`)}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={60} ring={user.isCoach} /></HoldFace>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={1}>{user.name}</Text>
                <Text style={styles.reason} numberOfLines={1}>{reason}</Text>
              </Pressable>
              <FollowPill
                small
                wide
                following={following}
                userId={user.id}
                name={user.name}
                onPress={() => {
                  setFollowedHere((h) => (h.includes(user.id) ? h : [...h, user.id]));
                  if (following) confirmUnfollow(user, () => actions.toggleFollow(user.id));
                  else actions.toggleFollow(user.id);
                }}
              />
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
  return grow ? <GrowOpen>{body}</GrowOpen> : body;
}

/** How long the row takes to grow open under a profile's Follow. */
const GROW_MS = 380;

/**
 * Opens its children by growing from no height to theirs (the page under it moving down with it), on the app's ease-out:
 * only the height moves, nothing fades. It spans the screen's width (the page's side margins given back and kept inside),
 * so the sideways row's edge-to-edge cards are never cut at the margin while it grows. Reduce Motion: there at once.
 */
function GrowOpen({ children }: { children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const [done, setDone] = useState(still);
  const height = useSharedValue(0);
  const started = useRef(false);
  const finish = useCallback(() => setDone(true), []);
  const growing = useAnimatedStyle(() => ({ height: height.value }));
  return (
    <Reanimated.View style={[styles.bleed, !done && styles.clip, !done && growing]}>
      <View
        style={[styles.inside, !done && styles.measure]}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          if (done || started.current || h <= 0) return;
          started.current = true;
          height.value = withTiming(h, { duration: GROW_MS, easing: EASE_OUT }, (finished) => { 'worklet'; if (finished) runOnJS(finish)(); });
        }}
      >
        {children}
      </View>
    </Reanimated.View>
  );
}

const CARD = 150;

const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.md, paddingTop: spacing.sm },
  title: { ...typography.bodyStrong, color: colors.text },
  // With an x (under a profile's Follow): the title and the x on one line, the x at the right, its tap area a finger's size.
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginRight: -spacing.sm },
  titleFlex: { flex: 1, minWidth: 0 },
  close: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  // The row runs to the screen's edges, so a card half in view says "there is more this way".
  scroller: { marginHorizontal: -spacing.lg, flexGrow: 0 },
  row: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  card: { ...lift, width: CARD, padding: spacing.md, gap: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  body: { alignItems: 'center', gap: 4 },
  name: { ...typography.smallStrong, color: colors.text, marginTop: 6, maxWidth: CARD - spacing.md * 2 },
  reason: { ...typography.caption, color: colors.textMuted, maxWidth: CARD - spacing.md * 2 },
  // GrowOpen: the page's side margins given back (bleed), and kept inside (inside), so the row's edges are the screen's.
  bleed: { marginHorizontal: -spacing.lg },
  inside: { paddingHorizontal: spacing.lg },
  clip: { overflow: 'hidden' },
  // While growing, the row lies at its own height inside the growing box, so its height is known before it shows.
  measure: { position: 'absolute', top: 0, left: 0, right: 0 },
});
