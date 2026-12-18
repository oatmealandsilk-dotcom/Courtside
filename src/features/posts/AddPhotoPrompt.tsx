import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';

import { PreparingRing } from '@/components/PreparingRing';
import { markAddPhotoReady } from '@/data/api';
import type { Post } from '@/data/types';
import { autoTitleOf, postWords } from '@/features/activity/postTitle';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';
import { PRESS_DIM } from '@/theme/press';
import { TextScale, buttonShape, colors, font, radius, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { pickPhotosFor } from './addPhotos';
import { photolessSession } from './postMedia';

/** Accounts this launch has told the server about (markAddPhotoReady). */
const toldReady = new Set<string>();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Sessions put away with the (x), per account: never offered again. Only the newest few are kept. */
const KEY = 'courtside-add-photo-not-now';
const KEPT = 60;

/**
 * "Add a photo to <session>" (Dec 18, owner: "if I open the app and have. Session logged, maybe it gives a notification to
 * add a photo or like some very obvious easy way to add photo"): your newest session from the last three days that has
 * no photo or clip, whether you posted it or your watch logged it, one at a time. Gone once it has a photo, or once put
 * away with the (x). Read here; drawn by AddPhotoPrompt.
 */
export function useAddPhotoPrompt(): { post: Post | null; notNow: (postId: string) => void } {
  const { posts, currentUserId, isGuest } = useApp();
  // This version opens a session's photos page, so the server's "Add a photo to your session" alert may come to this
  // account (migration 246 sends it only then). Once a launch per account; never the demo's.
  useEffect(() => {
    if (!isSupabaseConfigured || isGuest || !currentUserId || !UUID.test(currentUserId) || toldReady.has(currentUserId)) return;
    toldReady.add(currentUserId);
    void markAddPhotoReady();
  }, [currentUserId, isGuest]);
  const [away, setAway] = useState<{ who: string; ids: string[] } | null>(null);
  useEffect(() => {
    if (!currentUserId || isGuest) return undefined;
    let on = true;
    void AsyncStorage.getItem(`${KEY}:${currentUserId}`).then((raw) => {
      let ids: string[] = [];
      try { const got: unknown = raw ? JSON.parse(raw) : []; if (Array.isArray(got)) ids = got.filter((x): x is string => typeof x === 'string'); } catch { ids = []; }
      if (on) setAway({ who: currentUserId, ids });
    }).catch(() => { if (on) setAway({ who: currentUserId, ids: [] }); });
    return () => { on = false; };
  }, [currentUserId, isGuest]);
  const ready = !!away && away.who === currentUserId;
  const gone = useMemo(() => new Set(ready ? away!.ids : []), [ready, away]);
  // Worked out once a minute at most: the three days are counted from now.
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60_000));
  useEffect(() => {
    const t = setInterval(() => setMinute(Math.floor(Date.now() / 60_000)), 60_000);
    return () => clearInterval(t);
  }, []);
  const post = useMemo(() => (ready && !isGuest ? photolessSession(posts, currentUserId, gone, minute * 60_000) : null), [ready, isGuest, posts, currentUserId, gone, minute]);
  const notNow = useCallback((postId: string) => {
    if (!currentUserId) return;
    setAway((was) => {
      const ids = [postId, ...(was && was.who === currentUserId ? was.ids : []).filter((x) => x !== postId)].slice(0, KEPT);
      void AsyncStorage.setItem(`${KEY}:${currentUserId}`, JSON.stringify(ids)).catch(() => undefined);
      return { who: currentUserId, ids };
    });
  }, [currentUserId]);
  return { post, notNow };
}

/** The session's name as its post shows it: its title, or the one made for it ("Morning practice"). */
const nameOf = (post: Post) => (post.session ? postWords(post).title || autoTitleOf(post, post.session) : 'your session');

/**
 * The prompt itself: the photo's place (a small 4:5 frame with the camera mark), "Add a photo to <session>", Add photo,
 * and the (x). A tap anywhere on it but the (x) opens the picker, straight away (pickPhotosFor), and the photo goes on
 * that same post. Calm: the app's quiet green ground, as "You're at <court>?" has.
 */
export function AddPhotoPrompt({ post, onNotNow }: { post: Post; onNotNow: (postId: string) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { sessions, detectedActivities } = useApp();
  const [busy, setBusy] = useState(false);
  const name = nameOf(post);
  const go = () => { if (!busy) pickPhotosFor(post, { sessions, activities: detectedActivities }, setBusy); };
  return (
    <View testID="add-photo-prompt" style={styles.prompt}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Add a photo to ${name}`} accessibilityHint="Opens your photos. It goes on that post." onPress={go} style={({ pressed }) => [styles.main, pressed && { opacity: PRESS_DIM }]}>
        <View style={styles.slot}>
          <View pointerEvents="none" style={[styles.corner, styles.cornerTL]} />
          <View pointerEvents="none" style={[styles.corner, styles.cornerTR]} />
          <View pointerEvents="none" style={[styles.corner, styles.cornerBL]} />
          <View pointerEvents="none" style={[styles.corner, styles.cornerBR]} />
          {busy ? <PreparingRing size={18} /> : <Ionicons name="camera-outline" size={18} color={colors.brand} />}
        </View>
        <Text style={styles.text} numberOfLines={2} maxFontSizeMultiplier={TextScale.CARD}>Add a photo to <Text style={styles.name}>{name}</Text></Text>
        <View style={styles.button}>
          <Text style={styles.buttonText} maxFontSizeMultiplier={TextScale.CARD}>Add photo</Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Not now" hitSlop={10} onPress={() => onNotNow(post.id)} style={({ pressed }) => [styles.close, pressed && { opacity: PRESS_DIM }]}>
        <Ionicons name="close" size={16} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

const ARM = 8;
const INSET = 4;

const styleDefinitions = StyleSheet.create({
  // In the column under the map, as "You're at <court>?" is (its padding is the page's).
  prompt: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 8,
    paddingLeft: 8,
    paddingRight: 6,
    borderRadius: radius.lg,
    ...buttonShape.curve,
    backgroundColor: colors.brandDim,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // The photo's place, small: the page's own colour inside the green, so it reads as an empty frame in every palette.
  slot: { width: 40, height: 50, borderRadius: 6, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: ARM, height: ARM, borderColor: colors.borderStrong },
  cornerTL: { top: INSET, left: INSET, borderTopWidth: 1.5, borderLeftWidth: 1.5, borderTopLeftRadius: 2 },
  cornerTR: { top: INSET, right: INSET, borderTopWidth: 1.5, borderRightWidth: 1.5, borderTopRightRadius: 2 },
  cornerBL: { bottom: INSET, left: INSET, borderBottomWidth: 1.5, borderLeftWidth: 1.5, borderBottomLeftRadius: 2 },
  cornerBR: { bottom: INSET, right: INSET, borderBottomWidth: 1.5, borderRightWidth: 1.5, borderBottomRightRadius: 2 },
  text: { ...typography.small, ...font('500'), flex: 1, color: colors.text },
  name: { ...font('700') },
  button: { minHeight: buttonShape.smallHeight - 4, paddingHorizontal: 12, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  buttonText: { ...typography.smallStrong, color: colors.brandInk },
  close: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
});
