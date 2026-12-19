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
import { TextScale, buttonShape, colors, radius, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { pickPhotosFor } from './addPhotos';
import { photolessSession } from './postMedia';
import { usePromptSlotHeld } from './promptSlot';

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
  // This version opens a session's photos page, so the server's "Nice hit. Add a photo to your session." alert may come to this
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
  // Never two prompts under the map: while "You're at <court>?" shows, this waits (promptSlot).
  const held = usePromptSlotHeld();
  const post = useMemo(() => (ready && !isGuest && !held ? photolessSession(posts, currentUserId, gone, minute * 60_000) : null), [ready, isGuest, held, posts, currentUserId, gone, minute]);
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
 * The prompt itself, drawn as its neighbour under the map is ("You're at <court>?", components/place/PlayingHere): the
 * app's quiet green ground, a small disc with the camera, "Add a photo to <session>", Add photo, and the (x). One light
 * line, never a box that says the post is missing something. A tap anywhere on it but the (x) opens the picker, straight
 * away (pickPhotosFor), and the photo goes on that same post. Every finger target is 44pt or more.
 */
export function AddPhotoPrompt({ post, onNotNow }: { post: Post; onNotNow: (postId: string) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { sessions, detectedActivities } = useApp();
  const [busy, setBusy] = useState(false);
  const name = nameOf(post);
  const go = () => { if (!busy) pickPhotosFor(post, { sessions, activities: detectedActivities }, setBusy); };
  return (
    <View testID="add-photo-prompt" style={styles.prompt}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Add a photo to ${name}`} accessibilityHint="Opens your photos. It goes on that post." accessibilityState={{ busy }} onPress={go} style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
        <View style={styles.disc}>
          {busy ? <PreparingRing size={16} /> : <Ionicons name="camera-outline" size={15} color={colors.brand} />}
        </View>
        {/* A short name stays in one piece ("Morning tennis" on its own line, never "tennis" left alone below). */}
        <Text style={styles.text} numberOfLines={2} maxFontSizeMultiplier={TextScale.CARD}>Add a photo to <Text style={styles.name}>{name.length <= 18 ? name.replace(/ /g, ' ') : name}</Text></Text>
        <View style={styles.button}>
          <Text style={styles.buttonText} maxFontSizeMultiplier={TextScale.TITLE}>Add photo</Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Not now" hitSlop={{ top: 0, bottom: 0, left: 2, right: 4 }} onPress={() => onNotNow(post.id)} style={({ pressed }) => [styles.close, pressed && { opacity: PRESS_DIM }]}>
        <Ionicons name="close" size={16} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // In the column under the map, with "You're at <court>?"'s ground, corners and padding (its promptRow), so the two
  // read as one family. The padding is the button's own, so the whole height is the finger's: 46pt.
  prompt: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: radius.lg,
    ...buttonShape.curve,
    backgroundColor: colors.brandDim,
  },
  main: { flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 8, paddingLeft: 8 },
  pressed: { transform: [{ scale: 0.98 }] },
  // The neighbour's 28pt disc: the card's own colour on the green, so it shows in every palette.
  disc: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  // The words at the size of a Notifications row, beside the same pill.
  text: { ...typography.body, lineHeight: 20, flex: 1, color: colors.text },
  name: { ...typography.bodyStrong },
  // Add photo: the pill Notifications uses for "Log it", "Join" and its own Add photo (app/notifications, yesOn), so the
  // two read as one button wherever it shows.
  button: { minWidth: 56, minHeight: 32, paddingHorizontal: spacing.md, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  buttonText: { ...typography.bodyStrong, color: colors.brandInk },
  // The (x): the row's full height and 38 wide, so a finger finds it; the mark sits where the neighbour's does.
  close: { width: 38, alignItems: 'center', justifyContent: 'center' },
});
