import { useTheme } from '@/theme/ThemeProvider';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { goBack } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';

import Home from '../(tabs)/index';
import { EmptyState, Screen } from '@/components/ui';
import { useApp } from '@/store/AppContext';
import { colors } from '@/theme';
import { useStillLoading } from '@/lib/useStillLoading';
import { CourtSpinner } from '@/components/CourtSpinner';
import { newPostLookOn } from '@/features/posts/newPostLook';
import { PersonPosts } from '@/features/posts/PersonPostsPage';
import type { PostsSet } from '@/features/posts/personPosts';

/**
 * A grid tile opens here: that person's clips, posts or tagged posts (or your own archived ones, from the Archive
 * page), starting on the one that was tapped. Since Dec 1 (features/posts/newPostLook) as the posts page, the gallery's
 * cards in a list (PersonPosts); 'today', the same full-screen feed as Home, scoped to them.
 */
export default function PlayerPosts() {
  // Hears a theme change, so its own colours never lag the page's.
  useTheme();
  const { userId, post: start, set = 'own' } = useLocalSearchParams<{ userId: string; post?: string; set?: PostsSet }>();
  const { users, actions } = useApp();
  const loading = useStillLoading();
  // The same posts the grid was built from, so this feed does not stop short (PersonPosts asks for them itself).
  useEffect(() => { if (userId && !newPostLookOn) void actions.loadPostsOf(userId); }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!users.some((u) => u.id === userId)) {
    return (
      <Screen title="Posts" compactTitle onBack={() => goBack()}>
        {loading ? <View style={{ paddingVertical: 60, alignItems: 'center' }}><CourtSpinner size={28} /></View> : <EmptyState icon="person-outline" title="No such player" action={wayOn.findPlayers} />}
      </Screen>
    );
  }
  if (newPostLookOn) return <PersonPosts userId={userId} set={set} start={start} />;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
      <Home scope={{ userId, set, start }} />
    </View>
  );
}
