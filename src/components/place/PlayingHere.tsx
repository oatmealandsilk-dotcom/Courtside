import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { RowCourtLight, RowCourtTile } from '@/components/place/CourtTile';
import { Tappable } from '@/components/Tappable';
import { Fold } from '@/components/ui/Fold';
import type { CourtAccess } from '@/data/types';
import { useAtCourtPrompt, usePlayingHere } from '@/features/places/playingHere';
import { courtTimeGone } from '@/features/places/courtTime';
import { lightUpZoom } from '@/features/players/checkInZoom';
import type { Court } from '@/features/players/courts';
import { holdPromptSlot } from '@/features/posts/promptSlot';
import { simAction } from '@/lib/simDriver';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useIsFocused } from '@/lib/useIsFocused';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { buttonShape, colors, font, radius, spacing, TextScale, typography } from '@/theme';

/**
 * "I'm playing here" on a court's card on the map (Oct 29, owner: "There's not a I'm playing here button on
 * the courts page ... Like when you go into map"): one tap, under what the card says about the court and above
 * Directions, opens "How long are you here?" (CourtTimeHost). On: "You're here · till 6:30pm" with Leave. Where it is not on offer (someone's home
 * court, a teen, no birthday on file, No one on the map), one quiet line says why. The same tap as the court
 * sheet's switch (usePlayingHere).
 */
export function PlayingHereRow({ courtId, access, name }: { courtId: string; access: CourtAccess; name?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const p = usePlayingHere(courtId, access, name);
  if (p.why && !p.here) {
    return (
      <View style={styles.why} accessibilityLabel={p.why}>
        <Ionicons name={access === 'private' ? 'home-outline' : 'lock-closed-outline'} size={13} color={colors.textFaint} />
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.whyText} numberOfLines={2}>{p.why}</Text>
      </View>
    );
  }
  if (!p.can && !p.here) return null;
  return (
    <View style={styles.wrap}>
      {p.here ? (
        <View style={[styles.row, styles.rowOn]}>
          <View style={styles.dot} />
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.onText} numberOfLines={1}>{p.till ? `You’re here · ${p.till}` : 'You’re here'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Leave: stop showing you’re playing here" hitSlop={10} onPress={() => { void p.leave(); }} style={({ pressed }) => [styles.leave, pressed && styles.pressed]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.leaveText}>Leave</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="I’m playing here" accessibilityState={{ busy: p.busy }} disabled={p.busy} onPress={() => { void p.start(); }} style={({ pressed }) => [styles.row, styles.rowOff, pressed && styles.pressed]}>
          {p.busy ? <ActivityIndicator size="small" color={colors.brand} /> : <View style={styles.dot} />}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.offText} numberOfLines={1}>I’m playing here</Text>
        </Pressable>
      )}
      {p.error ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.error}>{p.error}</Text> : null}
    </View>
  );
}

/** What usePlayingHere says about one court (the card's buttons read the same one: COURT_ACTIONS_LOOK). */
export type PlayingHereState = ReturnType<typeof usePlayingHere>;

/**
 * The court card's new looks (COURT_ACTIONS_LOOK A, B, C), where "I'm playing here" is one of the buttons: this is the
 * rest of today's row, exactly as it is. Why it is not on offer, or "You're here · till 6:30pm" with Leave, and a
 * refused tap's line; nothing while it is simply on offer (the button says it).
 */
export function PlayingHereNote({ p, access, quiet = false }: { p: PlayingHereState; access: CourtAccess; /** A court's page, whose own row says you're here (HereTag): only a refused tap's line. */ quiet?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  if (quiet) return p.error ? <View style={styles.wrapFlush}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.error}>{p.error}</Text></View> : null;
  if (p.why && !p.here) {
    return (
      <View style={styles.why} accessibilityLabel={p.why}>
        <Ionicons name={access === 'private' ? 'home-outline' : 'lock-closed-outline'} size={13} color={colors.textFaint} />
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.whyText} numberOfLines={2}>{p.why}</Text>
      </View>
    );
  }
  if (!p.here && !p.error) return null;
  return (
    <View style={styles.wrap}>
      {p.here ? (
        <View style={[styles.row, styles.rowOn]}>
          <View style={styles.dot} />
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.onText} numberOfLines={1}>{p.till ? `You’re here · ${p.till}` : 'You’re here'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Leave: stop showing you’re playing here" hitSlop={10} onPress={() => { void p.leave(); }} style={({ pressed }) => [styles.leave, pressed && styles.pressed]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.leaveText}>Leave</Text>
          </Pressable>
        </View>
      ) : null}
      {p.error ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.error}>{p.error}</Text> : null}
    </View>
  );
}

/** How long "Court's lit" stays on the row, once the court has lit, before the row folds away. */
const LIT_ROW_HOLD_MS = 1500;

/**
 * "You're at <court>? · Light it up" on Find Players (AT_COURT_PROMPT): when the phone already knows you are
 * standing at a court (useAtCourtPrompt), one tap opens "How long are you here?", exactly as the court card's
 * button does. Nothing is shared until Light it up on that card; the (x) puts it away.
 * Its coming and going (Dec 19, owner: "Light it up thing under map needs to have /impeccable and also the animation
 * needs to be super good"): it blooms into its own room (Fold's `bloom`), the rows under it gliding down, and folds
 * away the same way, never taking the map's room (discuss: the map is as tall with it as without). Once the court has
 * lit on that card and the card has gone, the row lights too, as the court does on the map: the small court's
 * floodlights come on, its light opens round it, and the words cross to "Court's lit · till 6:30pm"; a moment later it
 * folds away. With Reduce Motion on, plain fades.
 */
export function AtCourtPrompt({ active, onMap = false }: { active: boolean; /** At the top of Open to hit's panel on the iPhone's Community map (over the map, COMMUNITY_MAP_LOOK 'overlay'; right under it, HOME_LOOK 'map-feed'): the room under it rather than above. */ onMap?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const asked = useAtCourtPrompt(active);
  const { close } = asked;
  // (The proofs' handle, demo builds only: "hide" takes the row away as a court no longer offered would, "show" brings it
  // back, so its coming and going can be filmed. The simulator's "atcourt do=hide|show"; in a browser __courtsideAtCourt.)
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (isSupabaseConfigured) return undefined;
    const to = (what: string | undefined) => { if (what === 'hide' || what === 'show') setAway(what === 'hide'); };
    const off = simAction('atcourt', (q) => to(q.do));
    if (Platform.OS === 'web') (globalThis as { __courtsideAtCourt?: typeof to }).__courtsideAtCourt = to;
    return off;
  }, []);
  const court = away ? null : asked.court;
  // What the row shows: the court offered, kept while it folds away, and while "Court's lit" is on show after the
  // check-in (when the court is no longer offered: you're playing there). `lit`: 'wait' while "How long are you
  // here?" is still going, 'on' once it has gone.
  const [shown, setShown] = useState<Court | null>(court);
  const [open, setOpen] = useState(!!court);
  const [lit, setLit] = useState<'no' | 'wait' | 'on'>('no');
  // Light it up tapped here, until it has gone through or been put away.
  const [going, setGoing] = useState(false);
  const p = usePlayingHere(shown?.id ?? null, shown?.access ?? 'unknown', shown?.name);
  // There as the page was first drawn (back from a search): simply there. Anything after that comes in.
  const there = useRef(court?.id ?? null);
  // No longer offered because you're playing there now (lit on that card, from here or anywhere else): the row lights
  // rather than simply going.
  useEffect(() => {
    if (lit !== 'no') return;
    if (court) {
      if (court !== shown) setShown(court);
      if (!open) setOpen(true);
    } else if (shown && p.here) {
      if (!going) setLit('on');
    } else if (open) setOpen(false);
  }, [court, lit, p.here, going]); // eslint-disable-line react-hooks/exhaustive-deps
  // "Court's lit" is seen before it goes: with the check-in zoom the full map is over Community by then, so the row
  // lights once Community is in front again (back from the map), and folds away a moment after.
  const front = useIsFocused() && active;
  const [seen, setSeen] = useState(false);
  // (A beat after it is in front, so a page sliding back off it has gone before the court lights.)
  useEffect(() => {
    if (lit !== 'on' || !front || seen) return undefined;
    const t = setTimeout(() => setSeen(true), 280);
    return () => clearTimeout(t);
  }, [lit, front, seen]);
  useEffect(() => {
    if (!seen || !front) return undefined;
    const t = setTimeout(() => setOpen(false), LIT_ROW_HOLD_MS);
    return () => clearTimeout(t);
  }, [seen, front]);
  const gone = useCallback(() => {
    there.current = null;
    setShown(null);
    setLit('no');
    setSeen(false);
    setGoing(false);
  }, []);
  const offer = !!shown && (p.can || lit !== 'no');
  // The one prompt under the map while it shows: "Add a photo to…" waits (features/posts/promptSlot), until this has gone.
  useEffect(() => (offer ? holdPromptSlot() : undefined), [offer]);
  // The simulator's proof (simDriver, demo builds only): its "light" is a tap of this row's Light it up.
  const goNow = useRef<() => void>(() => undefined);
  useEffect(() => (offer ? simAction('light', () => goNow.current()) : undefined), [offer]);
  if (!shown || !offer) return null;
  const name = shown.name && shown.name !== 'Tennis courts' ? shown.name : 'a court';
  // "How long are you here?" first; once the court has lit on that card, this row lights as the card goes, then goes
  // itself. With the check-in zoom on (the iPhone's, admins first: lightUpZoom), the card having gone, the Find Players
  // map flies down to the court, as Up to hit does (Oct 30, owner: "When you light up a court it should take you in the
  // map with the zoom animation as well").
  const go = async () => {
    const at = { lat: shown.lat, lng: shown.lng };
    setGoing(true);
    if (!(await p.start())) { setGoing(false); return; }
    setLit('wait');
    close();
    await Promise.race([courtTimeGone(), new Promise<void>((done) => setTimeout(done, 1500))]);
    // (With the zoom, once the full map has taken over: the row lights when Community is back in front.)
    await lightUpZoom()?.(at);
    setLit('on');
  };
  goNow.current = () => { if (!p.busy && !going && open && lit === 'no') void go(); };
  return (
    <Fold key={shown.id} open={open} appear={shown.id !== there.current} bloom onClosed={gone}>
      <View style={onMap ? styles.promptOnMap : styles.prompt}>
        <AtCourtRow id={shown.id} name={name} busy={p.busy || going || (lit !== 'no' && !seen)} lit={seen} till={p.till} onLight={() => { void go(); }} onClose={close} />
        <Fold open={!!p.error}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.promptError}>{p.error}</Text>
        </Fold>
      </View>
    </Fold>
  );
}

/** The floodlights' arrival on the row's court: a quick lift with a touch of give, the one bit of play in it. */
const LIT_POP = { duration: 380, dampingRatio: 0.55 } as const;

/**
 * The row itself, one of the two that come under the map (with "Add a photo to…", AddPhotoPrompt): a card of the
 * page's own (its surface, a hairline, the card corners), the small court at its start, the words, Light it up, and
 * the (x). `busy`: answering the tap (its word holds its place, a spinner over it). `lit`: the court has lit.
 */
function AtCourtRow({ id, name, busy, lit, till, onLight, onClose }: { id: string; name: string; busy: boolean; lit: boolean; till: string | null; onLight: () => void; onClose: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const wait = useSharedValue(busy ? 1 : 0);
  const turn = useSharedValue(lit ? 1 : 0);
  const on = useSharedValue(lit ? 1 : 0);
  const glow = useSharedValue(lit ? 0.7 : 0);
  const pop = useSharedValue(1);
  useEffect(() => {
    wait.value = withTiming(busy ? 1 : 0, { duration: still ? 0 : 150, easing: Easing.out(Easing.quad) });
  }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!lit) return;
    const out = Easing.out(Easing.cubic);
    on.value = withTiming(1, { duration: still ? 160 : 420, easing: out });
    turn.value = withTiming(1, { duration: still ? 160 : 340, easing: out });
    glow.value = still ? withTiming(0.75, { duration: 160 }) : withSequence(withTiming(1, { duration: 480, easing: out }), withTiming(0.75, { duration: 800, easing: Easing.inOut(Easing.quad) }));
    if (!still) pop.value = withSequence(withTiming(1.08, { duration: 150, easing: Easing.out(Easing.quad) }), withSpring(1, LIT_POP));
  }, [lit]); // eslint-disable-line react-hooks/exhaustive-deps
  const labelLook = useAnimatedStyle(() => ({ opacity: 1 - wait.value }));
  const spinLook = useAnimatedStyle(() => ({ opacity: wait.value }));
  // One after the other, never both at once: the question goes in the first half, "Court's lit" comes in the second.
  const askLook = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, turn.value * 2), transform: [{ translateY: -4 * Math.min(1, turn.value * 2) }] }));
  const litLook = useAnimatedStyle(() => ({ opacity: Math.max(0, turn.value * 2 - 1), transform: [{ translateY: 4 * (1 - Math.max(0, turn.value * 2 - 1)) }] }));
  const backLook = useAnimatedStyle(() => ({ opacity: 1 - turn.value, transform: [{ scale: 1 - 0.08 * turn.value }] }));
  return (
    <View style={styles.promptRow}>
      <RowCourtLight id={`atc-${id}`} glow={glow} />
      <RowCourtTile id={`atc-${id}`} lit={on} pop={pop} />
      <View style={styles.promptWords} accessibilityLiveRegion="polite">
        <Reanimated.Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.promptText, askLook]} numberOfLines={2}>You’re at <Text style={styles.promptName}>{name}</Text>?</Reanimated.Text>
        {lit ? (
          <Reanimated.View style={[styles.promptLit, litLook]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.promptLitTitle} numberOfLines={1}>Court’s lit</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.promptLitMeta} numberOfLines={1}>{till ? `${name} · ${till}` : name}</Text>
          </Reanimated.View>
        ) : null}
      </View>
      <Reanimated.View style={[styles.promptActions, backLook]} pointerEvents={lit ? 'none' : 'box-none'} accessibilityElementsHidden={lit} importantForAccessibility={lit ? 'no-hide-descendants' : 'auto'}>
        <Tappable accessibilityLabel={`Light it up: say you’re playing at ${name}`} accessibilityState={{ disabled: busy }} disabled={busy || lit} onPress={onLight} hitSlop={buttonShape.smallSlop} hoverTo={1.02} style={styles.lightUp}>
          <Reanimated.Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.lightUpText, labelLook]}>Light it up</Reanimated.Text>
          <Reanimated.View pointerEvents="none" style={[styles.lightUpSpin, spinLook]}>{busy ? <ActivityIndicator size="small" color={colors.brandInk} /> : null}</Reanimated.View>
        </Tappable>
        <Pressable accessibilityRole="button" accessibilityLabel="Not now" hitSlop={{ top: 9, bottom: 9, left: 2, right: 6 }} disabled={lit} onPress={onClose} style={({ pressed }) => [styles.promptClose, pressed && { opacity: PRESS_DIM }]}>
          <Ionicons name="close" size={16} color={colors.textMuted} />
        </Pressable>
      </Reanimated.View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, gap: 4 },
  wrapFlush: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: buttonShape.smallHeight + 6, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve },
  rowOff: { justifyContent: 'center', backgroundColor: colors.brandDim },
  rowOn: { backgroundColor: colors.brandDim },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand },
  offText: { ...typography.smallStrong, fontSize: buttonShape.smallLabel, color: colors.brand },
  onText: { ...typography.smallStrong, flex: 1, color: colors.brand },
  leave: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.surface },
  leaveText: { ...typography.smallStrong, color: colors.text },
  pressed: { transform: [{ scale: 0.97 }] },
  why: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.lg },
  whyText: { ...typography.small, flex: 1, color: colors.textMuted },
  error: { ...typography.small, color: colors.danger },
  // Its room above it (under the map's card on the website), inside its fold, so it goes with it.
  prompt: { paddingTop: spacing.sm },
  // On the map's panel: as much room under it, above Open to hit's title, as the panel has above it.
  promptOnMap: { paddingBottom: spacing.md - 2 },
  // A card of the page's own (DESIGN: standard card, its surface and hairline, 16 corners), the court's light held
  // inside it. Every finger target 44pt or more.
  promptRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingVertical: 9, paddingLeft: spacing.md, paddingRight: 2, borderRadius: radius.lg, ...buttonShape.curve, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  promptWords: { flex: 1, alignSelf: 'stretch', justifyContent: 'center' },
  promptText: { ...typography.body, lineHeight: 20, color: colors.text },
  promptName: { ...font('600') },
  // "Court's lit" over the question it replaces, in its middle: the name and until when, muted, under it.
  promptLit: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center' },
  promptLitTitle: { ...typography.bodyStrong, lineHeight: 20, color: colors.text },
  promptLitMeta: { ...typography.small, color: colors.textMuted },
  promptActions: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  lightUp: { minHeight: buttonShape.smallHeight - 4, paddingHorizontal: 12, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  lightUpText: { ...typography.smallStrong, color: colors.brandInk },
  // The spinner over the word, which keeps its place, so the button never changes width.
  lightUpSpin: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  promptClose: { width: 38, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  promptError: { ...typography.small, color: colors.danger, paddingTop: 4, paddingHorizontal: spacing.xs },
});
