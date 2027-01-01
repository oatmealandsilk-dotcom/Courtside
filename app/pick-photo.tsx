import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { DragSheet } from '@/components/DragSheet';
import { SheetTitle } from '@/components/sheet/SheetForm';
import { usePhotoBank, type PickedPhoto } from '@/features/photoBank';
import { addFromPhone } from '@/features/photoBank/addFromPhone';
import { DEFAULT_FOCUS, sizeOfPicture } from '@/features/photoBank/bank';
import { takePhotoAsk } from '@/features/photoBank/pick';
import { PhotoGrid, useMyPostPhotos } from '@/features/photoBank/PhotoGrid';
import { pickPostMedia } from '@/components/MediaPicker';
import { goBack } from '@/lib/goBack';
import { show as showToast } from '@/lib/toast';
import { bankAudience } from '@/features/photoBank/audience';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * Pick one photo for a big picture (features/photoBank/pick): one tap on any of yours, or on Add photo, which puts it in
 * your bank and picks it in one go, so the bank fills as it is used.
 */
export default function PickPhoto() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  const [ask] = useState(takePhotoAsk);
  const bank = usePhotoBank();
  const fromPosts = useMyPostPhotos();
  const [closeSignal, setCloseSignal] = useState(0);
  const [contentH, setContentH] = useState(0);
  const chosen = useRef<PickedPhoto | null>(null);
  const busy = useRef(false);
  const choose = (photo: PickedPhoto | null) => { if (!photo || chosen.current) return; chosen.current = photo; setCloseSignal((n) => n + 1); };
  const fromPost = async (uri: string) => choose({ uri, ...(await sizeOfPicture(uri)), focus: DEFAULT_FOCUS });
  const add = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (bank.status === 'ready') { const [photo] = await addFromPhone(1); if (photo) choose(bank.fullOf(photo)); return; }
      // No bank to put it in (yet, or it couldn't be read): used this once, as before there were banks.
      const [one] = (await pickPostMedia(1, { photosOnly: true })) ?? [];
      if (one?.uri) await fromPost(one.uri);
    } catch { showToast({ title: 'Your photos couldn’t be opened', icon: 'alert-circle-outline' }); } finally { busy.current = false; }
  };
  return (
    <DragSheet fitContent peekFraction={0.86} contentHeight={contentH || undefined} closeSignal={closeSignal} onDismissed={() => { goBack(); ask?.done(chosen.current); }}
      header={<SheetTitle title={ask?.title ?? 'Pick a photo'} line={ask?.line} lines={2} onClose={() => setCloseSignal((n) => n + 1)} />}>
      <ScrollView contentContainerStyle={styles.body} onContentSizeChange={(_, h) => setContentH(Math.ceil(h))}>
        {/* Said before one is added here, as adding keeps it. */}
        {bank.status === 'ready' && bank.open && !ask?.said ? <Text style={styles.note}>A photo you add joins your photo bank. {bankAudience(currentUser, bank.friendsOnly)} can see it.</Text> : null}
        <PhotoGrid photos={bank.photos} tileOf={bank.tileOf} adding={bank.adding} fromPosts={fromPosts} onPhoto={(p) => { const photo = bank.fullOf(p); if (photo) choose(photo); else if (bank.failed(p)) { showToast({ title: 'Couldn’t load that photo', body: 'Check your connection and try again.', icon: 'alert-circle-outline' }); bank.retry(); } }} onPost={(uri) => void fromPost(uri)} onAdd={() => void add()} />
      </ScrollView>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  note: { ...typography.small, color: colors.textMuted, marginBottom: spacing.md },
});
