import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Image as ExpoImage } from 'expo-image';

import { CourtSpinner } from '@/components/CourtSpinner';
import { DragSheet } from '@/components/DragSheet';
import { Press } from '@/components/Press';
import { SheetTitle, Submit } from '@/components/sheet/SheetForm';
import { afterReport } from '@/features/moderation/reportThanks';
import { usePlayerPhotos } from '@/features/photoBank';
import { hidePlayerPhoto } from '@/features/photoBank/bank';
import { confirmReport } from '@/lib/confirm';
import { goBack } from '@/lib/goBack';
import { routeId } from '@/lib/routeId';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { colors, radius, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** One of another player's photos, whole. Report is here, and for admins, Hide from everyone else (migration 312). */
export default function PlayerPhoto() {
  const styles = useThemedStyles(styleDefinitions);
  const params = useLocalSearchParams<{ userId: string; id: string }>();
  const userId = routeId(params.userId) ?? null;
  const { users, currentUser, blockedIds, actions } = useApp();
  // (One picture asked for with the list: this one is fetched whole, below.)
  const theirs = usePlayerPhotos(userId, 0);
  const { width, height } = useWindowDimensions();
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);
  const [bodyH, setBodyH] = useState(0);
  const [shape, setShape] = useState(0);
  const kept = userId && blockedIds.includes(userId) ? undefined : theirs.photos.find((p) => p.id === params.id);
  const user = users.find((u) => u.id === userId);
  const path = kept?.path;
  const { openFull } = theirs;
  useEffect(() => { if (kept) openFull(kept); }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  const photo = kept ? theirs.fullOf(kept) : null;
  const ratio = kept?.width && kept.height ? kept.width / kept.height : shape || 3 / 4;
  const wide = Math.min(Math.min(width, 640) - spacing.lg * 2, height * 0.62 * ratio);
  const first = user?.name.split(' ')[0];
  const report = () => userId && kept && confirmReport('photo', () => afterReport(actions.reportUser(userId, `profile:${userId}`, `A photo in their photo bank (${kept.id})`), user, actions));
  const hide = async () => {
    if (!userId || !kept) return;
    try { await hidePlayerPhoto(userId, kept, !kept.hidden); showToast({ title: kept.hidden ? 'Shown to others again' : 'Hidden from everyone but them', icon: 'checkmark-circle-outline' }); } catch (e) { showToast({ title: 'Couldn’t save that', body: e instanceof Error ? e.message : undefined, icon: 'alert-circle-outline' }); }
  };
  return (
    <DragSheet fitContent peekFraction={0.9} contentHeight={bodyH || undefined} closeSignal={closeSignal} onDismissed={() => goBack(userId ? `/user/${userId}` : undefined)} header={<SheetTitle title={first ? `${first}’s photo` : 'Photo'} onClose={close} />}>
      <ScrollView contentContainerStyle={styles.body} onContentSizeChange={(_, h) => setBodyH(Math.ceil(h))}>
        {photo ? <ExpoImage accessible accessibilityLabel={first ? `A photo of ${first}’s` : 'Photo'} source={{ uri: photo.uri }} contentFit="contain" onLoad={(e) => setShape(e.source.width / e.source.height)} style={{ width: wide, height: wide / ratio, borderRadius: radius.md }} />
          : theirs.status === 'failed' || (kept && theirs.failed(kept)) ? <><Text style={styles.note}>Couldn’t load this photo. Check your connection and try again.</Text><View style={styles.main}><Submit label="Try again" onPress={() => { if (kept) openFull(kept); else theirs.retry(); }} /></View></>
          : theirs.status === 'ready' && !kept ? <Text style={styles.note}>This photo isn’t here any more.</Text>
          : <View style={styles.wait}><CourtSpinner size={28} /></View>}
        {kept ? <View style={styles.row}>
          <Press accessibilityRole="button" accessibilityLabel="Report photo" onPress={report} style={styles.quiet}><Text style={styles.quietText}>Report</Text></Press>
          {currentUser?.isAdmin ? <Press accessibilityRole="button" onPress={() => void hide()} style={styles.quiet}><Text style={[styles.quietText, !kept.hidden && styles.danger]}>{kept.hidden ? 'Show to others again' : 'Hide from others'}</Text></Press> : null}
        </View> : null}
      </ScrollView>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  body: { alignItems: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.lg },
  wait: { paddingVertical: 80 },
  note: { ...typography.small, color: colors.textMuted, textAlign: 'center', marginTop: spacing.md, maxWidth: 320 },
  main: { alignSelf: 'stretch', marginTop: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.lg },
  quiet: { minHeight: 44, minWidth: 96, marginTop: spacing.xs, alignItems: 'center', justifyContent: 'center' },
  quietText: { ...typography.bodyStrong, color: colors.textMuted },
  danger: { color: colors.danger },
});
