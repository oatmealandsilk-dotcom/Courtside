import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { FollowPill } from '@/components/FollowPill';
import { HoldFace } from '@/components/HoldFace';
import { LevelPill } from '@/components/LevelPill';
import { TextAction } from '@/components/plain/Plain';
import { StillComing } from '@/components/StillComing';
import { Avatar, EmptyState, Screen } from '@/components/ui';
import { FIRST_FILTER, useHitFilter, withinWords } from '@/features/hits/hitFilter';
import { useFoundPlayers, type FoundPlayer } from '@/features/hits/useFindHit';
import { confirmUnfollow } from '@/lib/confirm';
import { goBack } from '@/lib/goBack';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

/** How many players show before "Show all". */
const SHOWN = 20;

/** The players near you, from Find a hit: big faces two to a row, whoever is up to hit now first (useFoundPlayers). By town only, never a distance. */
export default function PlayersNear() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUserId, currentUser, users, followingIds, actions } = useApp();
  const { filter, read } = useHitFilter(currentUserId);
  const players = useFoundPlayers(filter, true);
  // With none, whether the filter is what leaves them out.
  const widest = useMemo(() => ({ ...filter, miles: 50 as const, level: 'any' as const }), [filter]);
  const anyone = useFoundPlayers(widest, true).length > 0;
  const arriving = useStillLoading();
  const loading = !read || (arriving && (!currentUserId || !users.length));
  const [all, setAll] = useState(false);
  const shown = all ? players : players.slice(0, SHOWN);
  const town = (currentUser?.location ?? '').split(',')[0].trim();
  const filtered = filter.level === 'mine' || filter.miles !== FIRST_FILTER.miles;
  const openFilter = () => router.push('/hit-filter?for=players');

  const follow = (id: string) => {
    const who = users.find((u) => u.id === id);
    if (who && followingIds.includes(id)) confirmUnfollow(who, () => actions.toggleFollow(id));
    else actions.toggleFollow(id);
  };
  const card = ({ user, town: at, up }: FoundPlayer) => (
    <Pressable key={user.id} accessibilityRole="link" accessibilityLabel={`${user.name}, ${[up ? 'up to hit' : null, at].filter(Boolean).join(', ')}, open profile`} onPress={() => router.push(`/user/${user.id}`)} style={({ pressed }) => [styles.card, pressed && { opacity: PRESS_DIM }]}>
      <View style={[styles.ring, up && styles.ringUp]}><HoldFace nested onPress={() => router.push(`/user/${user.id}`)}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={84} /></HoldFace></View>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={1}>{user.name}</Text>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.meta, up && styles.up]} numberOfLines={1}>{up ? 'Up to hit' : at}</Text>
      <View style={styles.level}><LevelPill profile={user.profile} userId={user.id} small /></View>
      <FollowPill small soft following={followingIds.includes(user.id)} userId={user.id} onPress={() => follow(user.id)} name={user.name.split(' ')[0]} />
    </Pressable>
  );

  return (
    <Screen title="Players near you" compactTitle onBack={() => goBack('/find-hit')} right={(
      <Pressable accessibilityRole="button" accessibilityLabel={filtered ? 'Filter players, on' : 'Filter players'} hitSlop={10} onPress={openFilter} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
        <Ionicons name="options-outline" size={22} color={filtered ? colors.brand : colors.text} />
      </Pressable>
    )}>
      {loading ? arriving ? <StillComing /> : <View style={styles.loading}><CourtSpinner size={28} /></View> : players.length ? (
        <>
          <View style={styles.grid}>{shown.map(card)}{shown.length % 2 ? <View style={styles.gap} /> : null}</View>
          {players.length > shown.length ? <TextAction small tone="brand" label={`Show all ${players.length}`} onPress={() => setAll(true)} style={styles.more} /> : null}
        </>
      ) : !town ? <EmptyState icon="location-outline" title="Where do you play?" body="Add your town to see players near you." action={{ label: 'Add your town', onPress: () => router.push('/edit-profile') }} /> : (
        <EmptyState icon="people-outline" title={anyone ? `No players ${withinWords(filter.miles)}${filter.level === 'mine' ? ' at your level' : ''}` : `No players found in ${town} yet`} body={anyone || filtered ? 'Try more miles or any level.' : 'Invite someone you play with.'}
          action={anyone || filtered ? { label: 'Change the filter', onPress: openFilter } : { label: 'Invite a friend', onPress: () => router.push('/invite') }} />
      )}
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  loading: { paddingVertical: 64, alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, paddingTop: spacing.sm },
  card: { flexBasis: '44%', flexGrow: 1, minWidth: 0, alignItems: 'center', borderRadius: corner(22), backgroundColor: colors.bgElevated, paddingTop: 18, paddingBottom: 16, paddingHorizontal: 10 },
  gap: { flexBasis: '44%', flexGrow: 1 },
  ring: { padding: 3, borderRadius: 48, borderWidth: 2.5, borderColor: 'transparent' },
  ringUp: { borderColor: colors.open },
  name: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.3, color: colors.text, marginTop: 8, maxWidth: '100%' },
  meta: { ...typography.small, color: colors.textMuted, marginTop: 1, maxWidth: '100%' },
  up: { ...typography.smallStrong, color: colors.open },
  level: { marginTop: 8, marginBottom: 12, minHeight: 20 },
  more: { alignSelf: 'center', marginTop: spacing.md },
});
