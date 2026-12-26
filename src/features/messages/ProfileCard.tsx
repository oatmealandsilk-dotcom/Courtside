import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { LevelPill } from '@/components/LevelPill';
import { OfficialCheck } from '@/components/OfficialCheck';
import { Tappable, useDoubleTap } from '@/components/Tappable';
import { Avatar } from '@/components/ui';
import type { ID } from '@/data/types';
import { shownName } from '@/features/people/shownName';
import { usePerson } from '@/features/players/usePerson';
import { useUsers } from '@/store/AppContext';
import { buttonShape, colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** How wide a player's card sits in a chat: a court card's width, so the two line up. */
export const PROFILE_CARD_W = 248;
const FACE = 56;

/**
 * A player's profile sent in a chat: their face, name and handle, their
 * level and where they play, their bio's first lines, and View profile. The
 * whole card opens the profile. It shows only what the top of the profile
 * shows everyone (a private account's too). Someone not on this phone yet is
 * asked for; the card keeps its shape meanwhile, and says so when they are gone.
 */
export function ProfileCard({ userId, mine, width = PROFILE_CARD_W, sentAt, onLongPress, onReact, still = false }: {
  userId: ID;
  mine: boolean;
  /** Narrower on a small phone. */
  width?: number;
  /** When it was sent ("9:41 AM"), for a screen reader. */
  sentAt?: string;
  onLongPress?: () => void;
  /** A double tap: your reaction, where the message takes one that way (a pasted link's card, as LinkCard). */
  onReact?: () => void;
  /** The copy a held message's menu lifts: it takes no taps. */
  still?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const user = useUsers().find((u) => u.id === userId);
  const { state } = usePerson(userId);
  const gone = !user && state === 'none';
  const open = () => { if (!gone) router.push(`/user/${userId}`); };
  const tap = useDoubleTap(() => onReact?.(), open);

  const name = user ? shownName(user) : gone ? 'Profile unavailable' : 'Player profile';
  const under = user ? `@${user.handle}` : gone ? 'This account isn’t here any more' : state === 'failed' ? 'Tap to open' : 'Loading…';
  const place = user?.location.trim();
  const bio = user?.bio.trim();

  const body = (
    <>
      <View style={styles.head}>
        {user
          ? <Avatar name={name} seed={user.avatarSeed} uri={user.avatarUrl} size={FACE} ring={user.isCoach} />
          : <View style={styles.noFace}><Ionicons name="person" size={24} color={colors.textFaint} /></View>}
        <View style={styles.words}>
          <View style={styles.nameRow}>
            <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.name}>{name}</Text>
            <OfficialCheck userId={userId} size={14} />
          </View>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={user ? 1 : 2} style={styles.quiet}>{under}</Text>
        </View>
      </View>
      {user ? (
        <View style={styles.facts}>
          <LevelPill profile={user.profile} userId={user.id} small />
          {place ? <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.quiet, styles.place]}>{place}</Text> : null}
        </View>
      ) : null}
      {bio ? <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.bio}>{bio}</Text> : null}
      {gone ? null : <View style={styles.cta}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.ctaText}>View profile</Text></View>}
    </>
  );

  const frame = [styles.card, !mine && styles.cardTheirs, { width }];
  if (still) return <View style={frame}>{body}</View>;
  return (
    <Tappable
      accessibilityRole="link"
      accessibilityLabel={`Profile: ${name}${user ? `, ${under}` : ''}${sentAt ? `, sent ${sentAt}` : ''}`}
      hoverTo={1.01}
      onPress={onReact ? tap : open}
      onLongPress={onLongPress}
      delayLongPress={320}
      style={frame}
    >
      {body}
    </Tappable>
  );
}

const styleDefinitions = StyleSheet.create({
  card: {
    padding: spacing.md,
    gap: 10,
    borderRadius: corner(18),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  // Theirs on their bubbles' own colour, with no outline, as a court's and a link's card are.
  cardTheirs: { backgroundColor: colors.bubble, borderColor: colors.bubble },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  noFace: { width: FACE, height: FACE, borderRadius: FACE / 2, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0, gap: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { ...typography.heading, color: colors.text, flexShrink: 1 },
  quiet: { ...typography.small, color: colors.textMuted },
  facts: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  place: { flexShrink: 1 },
  bio: { ...typography.small, lineHeight: 18, color: colors.text },
  cta: { minHeight: buttonShape.smallHeight, marginTop: 2, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  ctaText: { ...typography.smallStrong, ...font('600'), color: colors.brand },
});
