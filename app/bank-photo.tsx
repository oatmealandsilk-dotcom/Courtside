import React, { useEffect, useRef, useState } from 'react';
import { PanResponder, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Image as ExpoImage } from 'expo-image';

import { CourtSpinner } from '@/components/CourtSpinner';
import { DragSheet } from '@/components/DragSheet';
import { Press } from '@/components/Press';
import { SheetTitle, Submit } from '@/components/sheet/SheetForm';
import { CutPhoto, setMatchPhoto, usePhotoBank, type PickedPhoto } from '@/features/photoBank';
import { bankAudience } from '@/features/photoBank/audience';
import { DEFAULT_FOCUS, removeFromBank, sizeOfPicture } from '@/features/photoBank/bank';
import { placeIn } from '@/features/photoBank/CutPhoto';
import { confirm } from '@/lib/confirm';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { colors, radius, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** How tall one half of a head to head is for its width, on a phone. */
const HALF = 3.2;

/**
 * One photo of yours, whole, and the one thing to do with it here: make it your head to head photo. That step shows your
 * half as it will be, slid sideways under the finger until you are in it. `id`: in your bank; `uri`: from one of your posts.
 */
export default function BankPhotoSheet() {
  const styles = useThemedStyles(styleDefinitions);
  const { id, uri } = useLocalSearchParams<{ id?: string; uri?: string }>();
  const { posts, currentUserId, currentUser } = useApp();
  const bank = usePhotoBank();
  const { height, width } = useWindowDimensions();
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);
  const kept = id ? bank.photos.find((p) => p.id === id) : undefined;
  // Only a picture that really is in one of your posts: the address can hold anything.
  const mine = !!uri && posts.some((p) => p.authorId === currentUserId && (p.imageUrl === uri || p.imageUrls?.includes(uri)));
  const [posted, setPosted] = useState<PickedPhoto | null>(null);
  useEffect(() => {
    if (!uri || !mine) return undefined;
    let on = true;
    void sizeOfPicture(uri).then((size) => { if (on) setPosted({ uri, ...size, focus: DEFAULT_FOCUS }); });
    return () => { on = false; };
  }, [uri, mine]);
  const photo = kept ? bank.fullOf(kept) : posted;

  // The sheet is as tall as what is in it, on a phone too.
  const [bodyH, setBodyH] = useState(0);
  const [framing, setFraming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [x, setX] = useState<number | null>(null);
  const focus = photo ? { x: x ?? photo.focus.x, y: photo.focus.y } : DEFAULT_FOCUS;
  const frameH = Math.min(400, height * 0.5);
  const half = Math.round(frameH / HALF);

  // Sideways only: a photo fills the half's height, so there is nothing above or below to slide to.
  const now = useRef({ photo, focus, half, frameH, from: 0 });
  now.current = { ...now.current, photo, focus, half, frameH };
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      const { photo: p, focus: f, half: w, frameH: h } = now.current;
      if (!p) return;
      // From where it shows, not from a focus past its edge.
      const at = placeIn({ ...p, focus: f }, w, h);
      now.current.from = (w / 2 - at.left) / at.width;
    },
    onPanResponderMove: (_, g) => {
      const { photo: p, focus: f, half: w, frameH: h, from } = now.current;
      if (!p) return;
      const at = placeIn({ ...p, focus: f }, w, h);
      const edge = w / 2 / at.width;
      setX(Math.min(1 - edge, Math.max(edge, from - g.dx / at.width)));
    },
  })).current;

  const save = async () => {
    if (!photo || saving) return;
    setSaving(true);
    try {
      await setMatchPhoto({ ...photo, focus });
      haptics.commit();
      showToast({ title: 'Saved as your head to head photo', icon: 'checkmark-circle-outline' });
      close();
    } catch (e) {
      setSaving(false);
      showToast({ title: 'Couldn’t save that', body: e instanceof Error ? e.message : undefined, icon: 'alert-circle-outline' });
    }
  };
  const stopUsing = async () => {
    try { await setMatchPhoto(null); showToast({ title: 'No longer your head to head photo', icon: 'lock-closed-outline' }); } catch (e) { showToast({ title: 'Couldn’t save that', body: e instanceof Error ? e.message : undefined, icon: 'alert-circle-outline' }); }
  };
  const remove = () => kept && confirm({
    title: 'Delete photo?', message: 'It leaves your photo bank for good. Pictures you already shared stay.', confirmLabel: 'Delete', destructive: true,
    onConfirm: async () => { try { await removeFromBank(kept); close(); } catch (e) { showToast({ title: 'Couldn’t delete it', body: e instanceof Error ? e.message : undefined, icon: 'alert-circle-outline' }); } },
  });

  // Whole, as big as the sheet has room for.
  const maxW = Math.min(width, 640) - spacing.lg * 2;
  const maxH = height * 0.52;
  const shape = photo?.width && photo.height ? photo.width / photo.height : 3 / 4;
  const wholeW = Math.min(maxW, maxH * shape);
  const missing = !photo && ((!!id && bank.status !== 'loading' && !kept) || (!!uri && !mine) || (!id && !uri));

  return (
    <DragSheet fitContent peekFraction={0.9} contentHeight={bodyH || undefined} closeSignal={closeSignal} onDismissed={() => goBack('/photo-bank')}
      header={<SheetTitle title={framing ? 'Slide until you’re in it' : kept?.match ? 'Your head to head photo' : 'Photo'} onClose={close} />}>
      <ScrollView contentContainerStyle={styles.body} onContentSizeChange={(_, h) => setBodyH(Math.ceil(h))}>
        {missing ? <Text style={styles.note}>This photo isn’t here any more.</Text>
          : !photo && kept && bank.failed(kept) ? <>
            <Text style={styles.note}>Couldn’t load this photo. Check your connection and try again.</Text>
            <View style={styles.main}><Submit label="Try again" onPress={bank.retry} /></View>
            <Press accessibilityRole="button" accessibilityLabel="Delete photo" onPress={remove} style={styles.quiet}><Text style={[styles.quietText, styles.danger]}>Delete</Text></Press>
          </>
          : !photo ? <View style={styles.wait}><CourtSpinner size={28} /></View>
          : framing ? <>
            <View style={[styles.pair, { width: half * 2 + 4, height: frameH }]}>
              <View {...pan.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel="Your half. Slide the photo sideways"
                accessibilityActions={[{ name: 'increment', label: 'Move right' }, { name: 'decrement', label: 'Move left' }]}
                onAccessibilityAction={(e) => setX(Math.min(1, Math.max(0, focus.x + (e.nativeEvent.actionName === 'increment' ? 0.05 : -0.05))))} style={styles.grab}>
                {/* Not touchable itself: a mouse would pick the picture up and drag a copy of it away. */}
                <View pointerEvents="none"><CutPhoto photo={{ ...photo, focus }} width={half} height={frameH} /></View>
              </View>
              <View style={[styles.them, { width: half }]}><Text style={styles.themText}>Them</Text></View>
            </View>
            <Text style={styles.note}>{bank.open ? `Players you have a confirmed match with see this.${kept ? '' : ` It joins your photo bank: ${bankAudience(currentUser, bank.friendsOnly).replace(/^[A-Z]/, (c) => c.toLowerCase())} can see it.`}` : 'Players you have a confirmed match with see this one photo. The rest of your bank stays yours.'}</Text>
            <View style={styles.main}><Submit label="Save" busy={saving} busyLabel="Saving…" onPress={() => void save()} /></View>
            <Press accessibilityRole="button" onPress={() => { setFraming(false); setX(null); }} disabled={saving} style={styles.quiet}><Text style={styles.quietText}>Back</Text></Press>
          </> : <>
            <ExpoImage accessible accessibilityLabel="Your photo" source={{ uri: photo.uri }} contentFit="contain" style={{ width: wholeW, height: wholeW / shape, borderRadius: radius.md }} />
            {kept?.hidden ? <Text style={styles.note}>CourtSide hid this photo from other players. Only you see it.</Text> : null}
            {bank.status === 'ready' && !kept?.hidden ? <View style={styles.main}><Submit label={kept?.match ? 'Change how it fits' : 'Use for head to heads'} onPress={() => setFraming(true)} /></View> : null}
            {kept ? <View style={styles.row}>
              {kept.match ? <Press accessibilityRole="button" onPress={() => void stopUsing()} style={styles.quiet}><Text style={styles.quietText}>Stop using it</Text></Press> : null}
              <Press accessibilityRole="button" accessibilityLabel="Delete photo" onPress={remove} style={styles.quiet}><Text style={[styles.quietText, styles.danger]}>Delete</Text></Press>
            </View> : null}
          </>}
      </ScrollView>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  body: { alignItems: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.lg },
  wait: { paddingVertical: 80 },
  pair: { flexDirection: 'row', gap: 4, borderRadius: radius.lg, overflow: 'hidden' },
  grab: { cursor: 'grab' as 'auto', touchAction: 'none' } as object,
  them: { backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  themText: { ...typography.body, color: colors.textMuted },
  note: { ...typography.small, color: colors.textMuted, textAlign: 'center', marginTop: spacing.md, maxWidth: 320 },
  main: { alignSelf: 'stretch', marginTop: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.lg },
  quiet: { minHeight: 44, minWidth: 96, marginTop: spacing.xs, alignItems: 'center', justifyContent: 'center' },
  quietText: { ...typography.bodyStrong, color: colors.textMuted },
  danger: { color: colors.danger },
});
