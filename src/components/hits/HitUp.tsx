import React, { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar } from '@/components/ui';
import type { User } from '@/data/types';
import { TextScale, colors, font, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** How long it stays before the sheet goes by itself (a tap goes sooner). */
export const HIT_UP_MS = 1700;
/** The seats come in one after the other. */
const SEAT_MS = 60;

/**
 * The hit went up: over the form, for a moment, a tick, when and where, and its line-up with you in the first seat (Dec 28,
 * owner: "I want to feel like a rewarding experience a little bit … crazy rewarding" but not "homework"). Calm, as the rest:
 * nothing bounces, no confetti.
 */
export function HitUp({ name, me, invited, waits, spots, when, where, onDone }: { name?: string; me?: User | null; /** The people the server really invited. */ invited: User[]; /** Somebody can join: false when it is for invites only and none went. */ waits: boolean; spots: number; when: string; where: string; onDone: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const coming = invited.slice(0, spots);
  const open = Math.max(0, spots - coming.length);
  const line = coming.length ? 'We’ll tell you when they answer.' : 'We’ll tell you when someone’s in.';
  useEffect(() => { AccessibilityInfo.announceForAccessibility(`Your hit is up. ${name ? `${name}. ` : ''}${when}. ${where}.`); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const seat = (i: number) => FadeIn.duration(220).delay(260 + i * SEAT_MS);
  return (
    <Animated.View entering={FadeIn.duration(180)} style={styles.cover}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Your hit is up. ${name ? `${name}. ` : ''}${when}. ${where}. Close`} onPress={onDone} style={styles.page}>
        <Animated.View entering={ZoomIn.duration(260)} style={styles.tick}><Ionicons name="checkmark" size={38} color={colors.brandInk} /></Animated.View>
        <Animated.View entering={FadeIn.duration(220).delay(120)} style={styles.words}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>Your hit is up</Text>
          {name ? <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.name}>{name}</Text> : null}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{when}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.line}>{where}</Text>
        </Animated.View>
        <View style={styles.seats}>
          {me ? <Animated.View entering={seat(0)}><Avatar name={me.name} seed={me.avatarSeed} uri={me.avatarUrl} size={48} /></Animated.View> : null}
          {coming.map((u, i) => <Animated.View key={u.id} entering={seat(i + 1)}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={48} style={styles.asked} /></Animated.View>)}
          {Array.from({ length: open }, (_, i) => <Animated.View key={i} entering={seat(coming.length + i + 1)} style={styles.open}><Ionicons name="add" size={20} color={colors.brand} /></Animated.View>)}
        </View>
        {waits ? <Animated.View entering={FadeIn.duration(220).delay(300)}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{line}</Text></Animated.View> : null}
      </Pressable>
    </Animated.View>
  );
}

const styleDefinitions = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, backgroundColor: colors.bg, zIndex: 2 },
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl },
  tick: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  words: { alignItems: 'center', gap: 3 },
  title: { ...font('500'), fontSize: 26, lineHeight: 32, letterSpacing: -0.7, color: colors.text, textAlign: 'center', marginBottom: 2 },
  name: { ...font('600'), fontSize: 17, lineHeight: 23, color: colors.text, textAlign: 'center' },
  line: { ...typography.body, fontSize: 16, lineHeight: 22, color: colors.textMuted, textAlign: 'center' },
  // Eight fit in two rows of four.
  seats: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.md, maxWidth: 48 * 4 + spacing.md * 3 },
  // Asked, not in yet.
  asked: { opacity: 0.55 },
  open: { width: 48, height: 48, borderRadius: 24, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
});
