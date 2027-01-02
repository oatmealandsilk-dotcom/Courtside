import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { CourtSpinner } from '@/components/CourtSpinner';
import { EmptyState, Screen } from '@/components/ui';
import { usePlayerPhotos } from '@/features/photoBank';
import { PhotoGrid } from '@/features/photoBank/PhotoGrid';
import { goBack } from '@/lib/goBack';
import { routeId } from '@/lib/routeId';
import { useApp } from '@/store/AppContext';
import { spacing } from '@/theme';

/** Another player's photo bank, from the row on their profile. Whether there is anything to see is the database's to say. */
export default function PlayerPhotos() {
  const id = routeId(useLocalSearchParams<{ userId: string }>().userId) ?? null;
  const { users, blockedIds } = useApp();
  const theirs = usePlayerPhotos(id);
  const first = users.find((u) => u.id === id)?.name.split(' ')[0];
  const photos = id && blockedIds.includes(id) ? [] : theirs.photos;
  return (
    <Screen title={first ? `${first}’s photos` : 'Photos'} compactTitle onBack={() => goBack(id ? `/user/${id}` : undefined)} scroll={false}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {photos.length ? <PhotoGrid photos={photos} tileOf={theirs.tileOf} fromPosts={[]} onPost={() => undefined} onPhoto={(p) => router.push({ pathname: '/player-photo', params: { userId: id!, id: p.id } })} />
          : theirs.status === 'loading' ? <View style={styles.wait}><CourtSpinner size={28} /></View>
          : theirs.status === 'failed' ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load their photos" body="Check your connection and try again." action={{ label: 'Try again', onPress: theirs.retry }} />
          : <EmptyState icon="images-outline" title="No photos to see" body="Photos they share show up here." />}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({ scroll: { flex: 1 }, body: { paddingBottom: spacing.xl }, wait: { paddingVertical: 60, alignItems: 'center' } });
