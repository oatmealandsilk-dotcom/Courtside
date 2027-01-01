import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Button, EmptyState, Screen } from '@/components/ui';
import { usePhotoBank } from '@/features/photoBank';
import { addFromPhone } from '@/features/photoBank/addFromPhone';
import { PhotoGrid, useMyPostPhotos } from '@/features/photoBank/PhotoGrid';
import { goBack } from '@/lib/goBack';
import { colors, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * Photo bank (Jan 1, 2027, owner: "There should be a way to add photos to your bank, and those could be used for like these
 * big overlays and you can pick them"): the photos you keep for the pictures the app makes, and under them the ones already
 * in your posts. One thing to do here, held at the foot: add photos. A tap on one opens it (app/bank-photo).
 */
export default function PhotoBank() {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const bank = usePhotoBank();
  const fromPosts = useMyPostPhotos();
  const none = bank.status !== 'loading' && !bank.photos.length && !bank.adding;
  return (
    <Screen title="Photo bank" compactTitle onBack={() => goBack('/profile')} bar={false} scroll={false}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {bank.photos.length || bank.adding ? <Text style={styles.line}>For your share pictures and head to heads. {bank.photos.some((p) => p.match) ? 'Only you see these, apart from your head to head photo.' : 'Only you see these.'}</Text> : null}
        {bank.status === 'loading' ? <View style={styles.wait}><CourtSpinner size={28} /></View>
          : bank.status === 'failed' ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load your photo bank" body="Check your connection and try again." action={{ label: 'Try again', onPress: bank.retry }} />
          : none ? <EmptyState icon="images-outline" title={bank.status === 'off' ? 'Adding photos is coming soon' : 'Your best tennis photos, in one place'} body={bank.status === 'off' ? 'For now, use the ones in your posts.' : 'Pick from them for your share pictures and head to heads. Only you see them.'} /> : null}
        <PhotoGrid photos={bank.photos} tileOf={bank.tileOf} adding={bank.adding} fromPosts={fromPosts}
          onPhoto={(p) => router.push({ pathname: '/bank-photo', params: { id: p.id } })}
          onPost={(uri) => router.push({ pathname: '/bank-photo', params: { uri } })} />
      </ScrollView>
      {bank.status === 'ready' ? <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        <Button label="Add photos" onPress={() => void addFromPhone()} full />
      </View> : null}
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  scroll: { flex: 1 },
  body: { paddingBottom: spacing.xl },
  line: { ...typography.body, color: colors.textMuted, marginBottom: spacing.md },
  wait: { paddingVertical: 60, alignItems: 'center' },
  foot: { paddingTop: spacing.sm },
});
