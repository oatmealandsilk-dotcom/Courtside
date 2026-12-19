import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';

import { PreparingRing } from '@/components/PreparingRing';
import { Fold } from '@/components/ui/Fold';
import { markAddPhotoReady } from '@/data/api';
import type { Post } from '@/data/types';
import { autoTitleOf, postWords } from '@/features/activity/postTitle';
import { useIsFocused } from '@/lib/useIsFocused';
import { simAction } from '@/lib/simDriver';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useApp } from '@/store/AppContext';
import { PRESS_DIM } from '@/theme/press';
import { TextScale, buttonShape, colors, radius, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { pickPhotosFor } from './addPhotos';
import { hasMedia, photolessSession, sameSession } from './postMedia';
import { holdPromptSlot, usePromptSlotHeld } from './promptSlot';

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


/** What useAddPhotoPrompt gives: the session to ask about, and its (x). */
export type AddPhotoAsk = ReturnType<typeof useAddPhotoPrompt>;

/** The session's name as its post shows it: its title, or the one made for it ("Morning practice"). */
const nameOf = (post: Post) => (post.session ? postWords(post).title || autoTitleOf(post, post.session) : 'your session');

/** "Added to <session>" stays this long on show before the card folds away: time to see the tick and read the words. */
const DONE_HOLD_MS = 1200;
/** The tick's arrival: a spring with a touch of give, the one bit of play in the card. */
const TICK_SPRING = { duration: 420, dampingRatio: 0.6 } as const;

/**
 * The proofs' handle on the card, in demo builds only (no backend): "hold" puts it away as "You're at <court>?" coming
 * would, "free" lets it come back, so its coming and going can be filmed frame by frame. The simulator's ("photoask",
 * do=hold|free, and x|photo in AddPhotoCard: simDriver) and, in a browser, the auto-tester's (__courtsidePhotoAsk).
 */
let proofHeld: (() => void) | null = null;
function proof(what: string | undefined) {
  if (what === 'hold' && !proofHeld) proofHeld = holdPromptSlot();
  else if (what === 'free' && proofHeld) { proofHeld(); proofHeld = null; }
}
if (!isSupabaseConfigured && Platform.OS === 'web') (globalThis as { __courtsidePhotoAsk?: typeof proof }).__courtsidePhotoAsk = proof;
/** The simulator's photo for "photoask do=photo": one green pixel. */
const SIM_PHOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkaPhfDwAEhgHAWZ0z6QAAAABJRU5ErkJggg==';

/** Whether the photo (or clip) the card asked for is on now: on that post, or on your post of the session it logged. */
function photoLanded(posts: Post[], asked: Post, me: string | null | undefined): boolean {
  const now = posts.find((p) => p.id === asked.id);
  if (now && hasMedia(now)) return true;
  return !!asked.autoLogged && posts.some((q) => q.id !== asked.id && q.authorId === me && !q.autoLogged && sameSession(q, asked) && hasMedia(q));
}

/**
 * The card under Community's map, coming and going (Dec 19, owner: "The add photo thing shouldn't make the map smaller
 * also the animation has to be very very good"). Its own room in the page, never the map's: the room opens and the card
 * blooms in it (Fold's `bloom`), so what is under it glides down; the (x), or a session that is no longer asked about,
 * shuts it the same way, the parts under it gliding back up. Once the photo is on, the card says so first ("Added to
 * <session>", the camera turning into a tick) for a moment while the page is on show, then folds away. The next session
 * waiting comes in after it has gone, never in its place. `active`: its part of the page is the one in front. `inset`:
 * room above and below the card, inside its fold, so it goes with it; `gap`: the column's own gap above it (Fold's).
 */
export function AddPhotoCard({ ask, active: here, gap, inset }: { ask: AddPhotoAsk; active: boolean; gap: number; inset: { top: number; bottom: number } }) {
  const { posts, currentUserId, actions } = useApp();
  // On show: its part of the page in front (`active`), and no page open over the tab.
  const active = useIsFocused() && here;
  const want = ask.post;
  const [shown, setShown] = useState<{ post: Post; done: boolean } | null>(() => (want ? { post: want, done: false } : null));
  const [open, setOpen] = useState(!!want);
  // There as this was first drawn (the page back from a search): simply there. Anything after that comes in.
  const there = useRef(want?.id ?? null);
  useEffect(() => {
    if (!shown) {
      if (want) {
        setShown({ post: want, done: false });
        setOpen(true);
      }
      return;
    }
    if (shown.done) return;
    if (want && want.id === shown.post.id) {
      if (want !== shown.post) setShown({ post: want, done: false });
      if (!open) setOpen(true);
      return;
    }
    if (!open) return;
    if (photoLanded(posts, shown.post, currentUserId)) setShown({ post: shown.post, done: true });
    else setOpen(false);
  }, [want, shown, open, posts, currentUserId]);
  // "Added to…" is seen before it goes: the moment waits while a page is open over Community (the photos page itself).
  const done = !!shown?.done;
  useEffect(() => {
    if (!done || !active) return undefined;
    const t = setTimeout(() => setOpen(false), DONE_HOLD_MS);
    return () => clearTimeout(t);
  }, [done, active]);
  const gone = useCallback(() => setShown(null), []);
  const { notNow: putAway } = ask;
  const notNow = useCallback((postId: string) => {
    setOpen(false);
    putAway(postId);
  }, [putAway]);
  // (The simulator's "photoask do=x" is a tap on the card's (x); "do=photo" puts a photo on its session, as its photos
  // page's Save does.)
  const simNow = useRef<(what: string | undefined) => void>(() => undefined);
  simNow.current = (what) => {
    if (!shown || !open || shown.done) return;
    if (what === 'x') notNow(shown.post.id);
    else void actions.setPostMedia(shown.post.id, { kind: 'photos', photos: [{ uri: SIM_PHOTO }] });
  };
  useEffect(() => simAction('photoask', (q) => (q.do === 'x' || q.do === 'photo' ? simNow.current(q.do) : proof(q.do))), []);
  if (!shown) return null;
  return (
    <Fold key={shown.post.id} open={open} appear={shown.post.id !== there.current} bloom gap={gap} onClosed={gone}>
      <View style={{ paddingTop: inset.top, paddingBottom: inset.bottom }}>
        <AddPhotoPrompt post={shown.post} done={done && active} onNotNow={notNow} />
      </View>
    </Fold>
  );
}

/**
 * The prompt itself, drawn as its neighbour under the map is ("You're at <court>?", components/place/PlayingHere): the
 * app's quiet green ground, a small disc with the camera, "Add a photo to <session>", Add photo, and the (x). One light
 * line, never a box that says the post is missing something. A tap anywhere on it but the (x) opens the picker, straight
 * away (pickPhotosFor), and the photo goes on that same post. Every finger target is 44pt or more.
 * `done`: the photo is on. The camera turns into a tick, the words cross over to "Added to <session>", and Add photo
 * and the (x) step back; nothing moves but inside the card.
 */
export function AddPhotoPrompt({ post, done = false, onNotNow }: { post: Post; done?: boolean; onNotNow: (postId: string) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { sessions, detectedActivities } = useApp();
  const still = useReducedMotion();
  const [busy, setBusy] = useState(false);
  const name = nameOf(post);
  // A short name stays in one piece ("Morning tennis" on its own line, never "tennis" left alone below).
  const kept = name.length <= 18 ? name.replace(/ /g, ' ') : name;
  const go = () => { if (!busy && !done) pickPhotosFor(post, { sessions, activities: detectedActivities }, setBusy); };
  const turn = useSharedValue(done ? 1 : 0);
  const pop = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    if (!done) return;
    turn.value = withTiming(1, { duration: still ? 160 : 320, easing: Easing.out(Easing.cubic) });
    pop.value = still ? 1 : withSpring(1, TICK_SPRING);
    AccessibilityInfo.announceForAccessibility(`Added to ${name}`);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  // One after the other, never both at once: the camera and the old words go in the first half, the tick and the new
  // words come in the second (the words a few points up and out, then in from a few points under).
  const cameraLook = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, turn.value * 2), transform: [{ scale: 1 - 0.35 * turn.value }] }));
  const tickLook = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, (turn.value - 0.35) / 0.4)), transform: [{ scale: 0.4 + 0.6 * pop.value }] }));
  const askLook = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, turn.value * 2), transform: [{ translateY: -4 * Math.min(1, turn.value * 2) }] }));
  const doneLook = useAnimatedStyle(() => ({ opacity: Math.max(0, turn.value * 2 - 1), transform: [{ translateY: 4 * (1 - Math.max(0, turn.value * 2 - 1)) }] }));
  const backLook = useAnimatedStyle(() => ({ opacity: 1 - turn.value, transform: [{ scale: 1 - 0.08 * turn.value }] }));
  return (
    <View testID="add-photo-prompt" style={styles.prompt}>
      <Pressable accessibilityRole="button" accessibilityLabel={done ? `Added to ${name}` : `Add a photo to ${name}`} accessibilityHint={done ? undefined : 'Opens your photos. It goes on that post.'} accessibilityState={{ busy, disabled: done }} disabled={done} onPress={go} style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
        <View style={styles.disc}>
          {busy ? <PreparingRing size={16} /> : (
            <>
              <Reanimated.View style={cameraLook}><Ionicons name="camera-outline" size={15} color={colors.brand} /></Reanimated.View>
              {done ? <Reanimated.View style={[styles.tick, tickLook]}><Ionicons name="checkmark" size={17} color={colors.brand} /></Reanimated.View> : null}
            </>
          )}
        </View>
        <View style={styles.words}>
          <Reanimated.Text style={[styles.text, askLook]} numberOfLines={2} maxFontSizeMultiplier={TextScale.CARD}>Add a photo to <Text style={styles.name}>{kept}</Text></Reanimated.Text>
          {done ? (
            <Reanimated.View style={[styles.doneWords, doneLook]}>
              <Text style={styles.text} numberOfLines={2} maxFontSizeMultiplier={TextScale.CARD}>Added to <Text style={styles.name}>{kept}</Text></Text>
            </Reanimated.View>
          ) : null}
        </View>
        <Reanimated.View style={[styles.button, backLook]}>
          <Text style={styles.buttonText} maxFontSizeMultiplier={TextScale.TITLE}>Add photo</Text>
        </Reanimated.View>
      </Pressable>
      <Reanimated.View style={[styles.closeWrap, backLook]} pointerEvents={done ? 'none' : 'auto'}>
        <Pressable accessibilityRole="button" accessibilityLabel="Not now" accessibilityElementsHidden={done} importantForAccessibility={done ? 'no-hide-descendants' : 'auto'} hitSlop={{ top: 0, bottom: 0, left: 2, right: 4 }} onPress={() => onNotNow(post.id)} style={({ pressed }) => [styles.close, pressed && { opacity: PRESS_DIM }]}>
          <Ionicons name="close" size={16} color={colors.textMuted} />
        </Pressable>
      </Reanimated.View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // In the column under the map, with "You're at <court>?"'s ground, corners and padding (its promptRow), so the two
  // read as one family. The padding is the button's own, so the whole height is the finger's: 46pt. (Its room above
  // and below is the fold's: AddPhotoCard's inset.)
  prompt: {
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
  // The tick over the camera, in the disc's middle.
  tick: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, justifyContent: 'center' },
  // "Added to <session>" over the words it replaces, in their middle.
  doneWords: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center' },
  // The words at the size of a Notifications row, beside the same pill.
  text: { ...typography.body, lineHeight: 20, color: colors.text },
  name: { ...typography.bodyStrong },
  // Add photo: the pill Notifications uses for "Log it", "Join" and its own Add photo (app/notifications, yesOn), so the
  // two read as one button wherever it shows.
  button: { minWidth: 56, minHeight: 32, paddingHorizontal: spacing.md, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  buttonText: { ...typography.bodyStrong, color: colors.brandInk },
  // The (x): the row's full height and 38 wide, so a finger finds it; the mark sits where the neighbour's does.
  closeWrap: { flexDirection: 'row' },
  close: { width: 38, alignItems: 'center', justifyContent: 'center' },
});
