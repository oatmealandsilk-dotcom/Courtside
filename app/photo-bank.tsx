import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Button, EmptyState, Screen, Toggle } from '@/components/ui';
import { usePhotoBank } from '@/features/photoBank';
import { addFromPhone } from '@/features/photoBank/addFromPhone';
import { ageUnknown } from '@/features/players/age';
import { bankAudience } from '@/features/photoBank/audience';
import { setBankOpen } from '@/features/photoBank/bank';
import { PhotoGrid, useMyPostPhotos } from '@/features/photoBank/PhotoGrid';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * Photo bank (Jan 1, 2027, owner: "There should be a way to add photos to your bank, and those could be used for like these
 * big overlays and you can pick them"): the photos you keep for the pictures the app makes, and under them the ones already
 * in your posts. Others see the bank on your profile unless it is switched off (owner: "it's everyone on default but they can
 * turn it off very easily"), so the switch leads, before the first photo goes in. One thing to do here, held at the foot: add photos. A tap on one opens it (app/bank-photo).
 */
export default function PhotoBank() {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const { currentUser } = useApp();
  const bank = usePhotoBank();
  const flip = () => {
    const next = !bank.open;
    (next ? haptics.tap : haptics.untap)();
    void setBankOpen(next).catch((e) => showToast({ title: next ? 'Couldn’t turn that on' : 'Couldn’t turn that off', body: e instanceof Error ? e.message : undefined, icon: 'cloud-offline-outline' }));
  };
  const all = bank.open ? bankAudience(currentUser, bank.friendsOnly) : null;
  const seen = `${all ? `${all} can see these.` : 'Only you see these, apart from any you pick for head to heads.'}${bank.photos.some((p) => p.match) && all !== 'Everyone on CourtSide' ? ' Players you have a confirmed match with see your head to head photo.' : ''}${bank.open && bank.friendsOnly && !ageUnknown(currentUser) ? ' Turn it off and on again to show more players.' : ''}`;
  const fromPosts = useMyPostPhotos();
  const none = bank.status !== 'loading' && !bank.photos.length && !bank.adding;
  return (
    <Screen title="Photo bank" compactTitle onBack={() => goBack('/profile')} bar={false} scroll={false}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {bank.status === 'ready' ? <Pressable accessibilityRole="switch" accessibilityLabel="Show on my profile" accessibilityHint={seen} accessibilityState={{ checked: bank.open }} aria-checked={bank.open} onPress={flip} style={({ pressed }) => [styles.switch, pressed && styles.switchPressed]}>
          <View style={styles.switchWords}><Text style={styles.switchLabel}>Show on my profile</Text><Text style={styles.switchLine}>{seen}</Text></View>
          <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Toggle value={bank.open} onChange={flip} accessibilityLabel="Show on my profile" /></View>
        </Pressable> : null}
        {bank.status === 'loading' ? <View style={styles.wait}><CourtSpinner size={28} /></View>
          : bank.status === 'failed' ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load your photo bank" body="Check your connection and try again." action={{ label: 'Try again', onPress: bank.retry }} />
          : none ? <EmptyState icon="images-outline" title={bank.status === 'off' ? 'Adding photos is coming soon' : 'Your best tennis photos, in one place'} body={bank.status === 'off' ? 'For now, use the ones in your posts.' : 'Pick from them for your share pictures and head to heads.'} /> : null}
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
  switch: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, marginBottom: spacing.sm },
  switchPressed: { opacity: 0.7 },
  switchWords: { flex: 1, gap: 2 },
  switchLabel: { ...typography.bodyStrong, color: colors.text },
  switchLine: { ...typography.small, color: colors.textMuted },
  wait: { paddingVertical: 60, alignItems: 'center' },
  foot: { paddingTop: spacing.sm },
});
