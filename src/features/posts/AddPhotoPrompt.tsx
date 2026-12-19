import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';

import { PreparingRing } from '@/components/PreparingRing';
import { RowCourtTile } from '@/components/place/CourtTile';
import { Fold } from '@/components/ui/Fold';
import { markAddPhotoReady } from '@/data/api';
import type { Post } from '@/data/types';
import { dayWords } from '@/features/activity/format';
import { autoTitleOf, postWords } from '@/features/activity/postTitle';
import { localDay } from '@/features/practice/stats';
import { duration } from '@/lib/format';
import { useIsFocused } from '@/lib/useIsFocused';
import { simAction } from '@/lib/simDriver';
import { cancelUpload, finishUpload, setUploadProgress, startUpload, useUploads, type UploadJob } from '@/lib/uploads';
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
  // Nor while a post or photos are on their way up from this phone (Dec 19, owner: "I was adding media and this thing
  // still shows up. It should dissapear after I upload smth or is in the process of. If the process gets cancelled than
  // it will show up again"): from the moment one starts (Share, ••• → Add photo, Notifications' Add photo, this card's
  // own) until it has landed, when the session has its photo and is asked about no more. One that fails, or is called
  // off, brings it back. Read from the strip's own list ("Posting… 77%", lib/uploads).
  const sending = useUploads().some(goingUp);
  const post = useMemo(() => (ready && !isGuest && !held && !sending ? photolessSession(posts, currentUserId, gone, minute * 60_000) : null), [ready, isGuest, held, sending, posts, currentUserId, gone, minute]);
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


/** A post, or photos for one, on its way up or just landed (the strip's "Posting… 77%", then "Posted"): not an Instant or a clip for the coaches. */
const goingUp = (j: UploadJob) => j.state !== 'failed' && j.what !== 'instant' && j.what !== 'coach-question';

/** What useAddPhotoPrompt gives: the session to ask about, and its (x). */
export type AddPhotoAsk = ReturnType<typeof useAddPhotoPrompt>;

/** The session's name as its post shows it: its title, or the one made for it ("Morning practice"). */
const nameOf = (post: Post) => (post.session ? postWords(post).title || autoTitleOf(post, post.session) : 'your session');
/** Under the name, when it was and how long, as the session itself says it: "Today · 1h 12m". */
function metaOf(post: Post): string {
  const day = dayWords(post.session?.day ?? localDay(post.createdAt));
  const min = post.session?.minutes;
  return min ? `${day} · ${duration(min)}` : day;
}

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
let proofSending: string | null = null;
let proofCount = 0;
function proof(what: string | undefined) {
  if (what === 'hold' && !proofHeld) proofHeld = holdPromptSlot();
  else if (what === 'free' && proofHeld) { proofHeld(); proofHeld = null; }
  // A photo starting up, on the strip ("upload"), then called off ("cancel") or failing ("fail"): the card goes, and comes back.
  else if (what === 'upload' && !proofSending) { proofSending = `proof-photo-${++proofCount}`; startUpload(proofSending, 'Your photo', undefined, undefined, 'photos'); setUploadProgress(proofSending, 0.42); }
  else if (what === 'cancel' && proofSending) { cancelUpload(proofSending); proofSending = null; }
  else if (what === 'fail' && proofSending) { finishUpload(proofSending, false, 'That didn’t go through. Try again.'); proofSending = null; }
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
 * shuts it the same way, the parts under it gliding back up (and comes back the same way, after an upload that failed). Once the photo is on, the card says so first ("Added to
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
  // Gone: whatever comes next, the same session back included, comes in.
  const gone = useCallback(() => { there.current = null; setShown(null); }, []);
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
 * The prompt itself (Dec 19, owner: "the look of the add photo whole strip needs to be redone to look better and not
 * ai"): the session it asks about, as a row of the page's own, one of the two that come under the map (with "You're at
 * <court>?", PlayingHere's AtCourtRow): a card in the page's surface and hairline, the session's small court with a
 * little + on it, its name over when it was and how long ("Morning practice", "Today · 1h 12m"), a quiet Add photo,
 * and the (x). A tap anywhere on it but the (x) opens the picker, straight away (pickPhotosFor), and the photo goes on
 * that same post. Every finger target is 44pt or more.
 * `done`: the photo is on. The + turns into a tick, the line under the name crosses to "Photo added", and Add photo
 * and the (x) step back; nothing moves but inside the card.
 */
export function AddPhotoPrompt({ post, done = false, onNotNow }: { post: Post; done?: boolean; onNotNow: (postId: string) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { sessions, detectedActivities } = useApp();
  const still = useReducedMotion();
  const [busy, setBusy] = useState(false);
  const name = nameOf(post);
  const go = () => { if (!busy && !done) pickPhotosFor(post, { sessions, activities: detectedActivities }, setBusy); };
  const turn = useSharedValue(done ? 1 : 0);
  const pop = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    if (!done) return;
    turn.value = withTiming(1, { duration: still ? 160 : 320, easing: Easing.out(Easing.cubic) });
    pop.value = still ? 1 : withSpring(1, TICK_SPRING);
    AccessibilityInfo.announceForAccessibility(`Added to ${name}`);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  // One after the other, never both at once: the + and the old line go in the first half, the tick and the new line
  // come in the second (a few points up and out, then in from a few points under).
  const plusLook = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, turn.value * 2), transform: [{ scale: 1 - 0.35 * turn.value }] }));
  const tickLook = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, (turn.value - 0.35) / 0.4)), transform: [{ scale: 0.4 + 0.6 * pop.value }] }));
  const askLook = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, turn.value * 2), transform: [{ translateY: -3 * Math.min(1, turn.value * 2) }] }));
  const doneLook = useAnimatedStyle(() => ({ opacity: Math.max(0, turn.value * 2 - 1), transform: [{ translateY: 3 * (1 - Math.max(0, turn.value * 2 - 1)) }] }));
  const backLook = useAnimatedStyle(() => ({ opacity: 1 - turn.value, transform: [{ scale: 1 - 0.08 * turn.value }] }));
  return (
    <View testID="add-photo-prompt" style={styles.prompt}>
      <Pressable accessibilityRole="button" accessibilityLabel={done ? `Added to ${name}` : `Add a photo to ${name}`} accessibilityHint={done ? undefined : 'Opens your photos. It goes on that post.'} accessibilityState={{ busy, disabled: done }} disabled={done} onPress={go} style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
        <View style={styles.tile}>
          <RowCourtTile id={`ap-${post.id}`} />
          <View style={styles.badge}>
            {busy ? <PreparingRing size={12} /> : (
              <>
                <Reanimated.View style={plusLook}><Ionicons name="add" size={13} color={colors.brandInk} /></Reanimated.View>
                {done ? <Reanimated.View style={[styles.badgeOver, tickLook]}><Ionicons name="checkmark" size={12} color={colors.brandInk} /></Reanimated.View> : null}
              </>
            )}
          </View>
        </View>
        <View style={styles.words}>
          <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>{name}</Text>
          <View>
            <Reanimated.Text style={[styles.meta, askLook]} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>{metaOf(post)}</Reanimated.Text>
            {done ? <Reanimated.Text style={[styles.meta, styles.metaDone, styles.over, doneLook]} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>Photo added</Reanimated.Text> : null}
          </View>
        </View>
        <Reanimated.View style={[styles.button, backLook]}>
          <Text style={styles.buttonText} maxFontSizeMultiplier={TextScale.CARD}>Add photo</Text>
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
  // A card of the page's own (DESIGN: standard card, its surface and hairline, 16 corners), the same as "You're at
  // <court>?"'s (PlayingHere's promptRow), so the two read as one family. (Its room above and below is the fold's:
  // AddPhotoCard's inset.)
  prompt: {
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: 60,
    borderRadius: radius.lg,
    ...buttonShape.curve,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 9, paddingLeft: spacing.md },
  pressed: { transform: [{ scale: 0.98 }] },
  // The session's small court, its + on the corner, in the brand.
  tile: { width: 30, height: 42 },
  badge: { position: 'absolute', right: -6, bottom: -5, width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  badgeOver: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, justifyContent: 'center' },
  name: { ...typography.bodyStrong, lineHeight: 20, color: colors.text },
  meta: { ...typography.small, color: colors.textMuted },
  metaDone: { color: colors.brand },
  // "Photo added" over the line it replaces.
  over: { position: 'absolute', top: 0, left: 0, right: 0 },
  // Add photo: quieter than the green fill (the session is the row's subject, the button its way in), the brand's own
  // pale ground and word, the pill's size and corners.
  button: { minHeight: buttonShape.smallHeight - 4, paddingHorizontal: 12, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  buttonText: { ...typography.smallStrong, color: colors.brand },
  // The (x): the row's full height and 38 wide, so a finger finds it.
  closeWrap: { flexDirection: 'row' },
  close: { width: 38, alignItems: 'center', justifyContent: 'center' },
});
