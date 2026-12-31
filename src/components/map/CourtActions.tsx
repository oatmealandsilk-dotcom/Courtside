import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { HitGlyph } from '@/components/HitGlyph';
import { PaneFade } from '@/components/PickEase';
import { PlayingHereNote } from '@/components/place/PlayingHere';
import type { CourtAccess } from '@/data/types';
import type { CourtActionsLook } from '@/features/places/courtActionsLook';
import { usePlayingHere } from '@/features/places/playingHere';
import { playHere, postFromCourt } from '@/features/players/courtLink';
import { canCheckIn } from '@/features/players/mapPrivacy';
import { directionsTo } from '@/features/players/openInMaps';
import { PRESS_SHRINK } from '@/theme/press';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale, buttonShape, colors, oneLine, spacing, typography } from '@/theme';

/** The court card's one main button: a little taller than a page's (44), since it is the card's one thing to do. */
const MAIN_H = 48;
/** What sits beside the main button's words: its padding (12 each side in B) and the hit glyph with its gap. */
const MAIN_CHROME = 12 * 2 + 18 + 8;
/** Under this, half a narrow phone's row (320 wide), the pair is drawn closer in (tight). */
const PAIR_ROOM = 160;
/**
 * How far "Schedule a hit here" may shrink to fit before it says "Schedule a hit": 85% on a phone; on the website,
 * where words never shrink to fit (they would go to a second line, as they did on a 390-wide court page), not at all.
 */
const MAY_SHRINK = Platform.OS === 'web' ? 1 : 0.85;
/** The round buttons under it in C, and their word. */
const TILE_DISC = 40;

/**
 * The foot of the map's court card in one of COURT_ACTIONS_LOOK's new looks (features/places/courtActionsLook):
 * Schedule a hit here first (the Ready to go sheet with this court, as Find someone to play opens today), then I'm
 * playing here, Post and Directions. What each offers follows today's card: a members-only or private court has no
 * Schedule a hit, a place with no court on the map no Post, and I'm playing here only where it is on offer.
 */
export function CourtActions({ look, court, place, mapCourt, closed, extras, soon = false, access, onHeight, page }: {
  look: Exclude<CourtActionsLook, 'today'>;
  court: { id: string; name: string; lat: number; lng: number };
  /** The court as the hit sheet and the composer take it (an id only for a court on the map). */
  place: { id?: string; name: string; lat: number; lng: number };
  mapCourt: boolean;
  closed: boolean;
  /** The court's own life has loaded (courtExtras): only then is I'm playing here offered, as today. */
  extras: boolean;
  /** Still being asked: I'm playing here's half of the row is held (empty), so Schedule a hit never changes size as it comes. */
  soon?: boolean;
  access: CourtAccess;
  /** How tall the foot is, so the card's middle gives way and the card stays within about 60% of the screen. */
  onHeight?: (h: number) => void;
  /**
   * On a court's own page (courtPage/final, Dec 17, owner: "why is the page when you click on a court. The bottom
   * buttons like direction schedule a hit etc that is not updated to the new"): the page's gutter already pads, its
   * own row under How is it right now says "You're here", and Share (its old row's paper plane) joins Directions and
   * Post. Its own Directions and Post (Post only where a post can be tagged).
   */
  page?: { onDirections: () => void; onPost?: () => void; onShare: () => void };
}) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  const p = usePlayingHere(extras ? court.id : null, access, court.name);
  // Once you're here it is said, with Leave (PlayingHereNote, above the buttons), not offered again.
  const offerPlay = p.can && !p.here;
  const holdPlay = !offerPlay && !extras && soon && (!currentUser || canCheckIn(currentUser, access));
  const startPlaying = () => { void p.start(); };
  const post = page?.onPost ?? (() => postFromCourt({ id: court.id, name: court.name, lat: court.lat, lng: court.lng }));
  const go = page?.onDirections ?? (() => directionsTo(court));
  const flush = !!page;
  const measured = onHeight ? (e: LayoutChangeEvent) => onHeight(Math.ceil(e.nativeEvent.layout.height)) : undefined;
  // B's half-width button says "Schedule a hit" where "Schedule a hit here" would have to shrink past 85% to fit (a
  // 375pt phone, a bigger Text Size), so it is never cut short with "…" and never much smaller than I'm playing here
  // beside it. Measured: the words at their own width (hidden, below), and the button's room for them.
  // (The room comes from the row, which never changes: I'm playing here joining it a moment later is counted in the same
  // draw, or the long words stood on two lines for a frame.)
  const [fit, setFit] = useState({ words: 0, row: 0 });
  const fitTo = (key: 'words' | 'row') => (e: LayoutChangeEvent) => {
    const w = Math.ceil(e.nativeEvent.layout.width);
    setFit((was) => (was[key] === w ? was : { ...was, [key]: w }));
  };
  const inRow = fit.row > 0 ? fit.row - (flush ? 0 : spacing.lg * 2) : 0;
  const button = (offerPlay || holdPlay) && !closed && inRow > 0 ? (inRow - spacing.sm) / 2 : inRow;
  // (Not measured yet, with a button beside it: the shorter words, which fit everywhere, rather than two lines for a moment.)
  const sized = fit.words > 0 && button > 0;
  const short = look === 'B' && (sized ? fit.words * MAY_SHRINK > button - MAIN_CHROME : offerPlay || holdPlay);
  // On a narrow phone (320 wide) the pair's words wrapped onto two lines: closer in from the sides, and Schedule's a size down.
  const tight = look === 'B' && button > 0 && button < PAIR_ROOM;
  const scheduleWords = short ? 'Schedule a hit' : 'Schedule a hit here';

  const schedule = closed ? null : (
    <Pressable accessibilityRole="button" accessibilityLabel={`Schedule a hit at ${court.name}`} onPress={() => playHere(place)} hitSlop={4}
      style={({ pressed }) => [styles.main, flush && styles.flushMain, flush && styles.quietMain, look === 'B' && styles.mainInRow, tight && styles.tight, pressed && styles.pressed]}>
      <HitGlyph size={18} color={flush ? colors.text : colors.bg} />
      <Text {...oneLine(TextScale.TITLE, 0.8)} style={[styles.mainText, flush && styles.quietMainText, tight && styles.tightText]}>{scheduleWords}</Text>
    </Pressable>
  );
  // I'm playing here as a button: today's tint and its green dot (a spinner while it asks).
  // Its half of the row is there before it is (holdPlay); it fades in where it stands.
  const playing = offerPlay || holdPlay ? (
    <PaneFade of={holdPlay ? 'asked' : 'offered'} style={[styles.playHalf, tight && styles.playHalfTight]}>
      {holdPlay ? null : (
        <Pressable accessibilityRole="button" accessibilityLabel="I’m playing here" accessibilityState={{ busy: p.busy }} disabled={p.busy} onPress={startPlaying} hitSlop={4}
          style={({ pressed }) => [styles.play, look === 'B' ? styles.playBig : styles.playSmall, styles.grow, tight && styles.tight, pressed && styles.pressed]}>
          {p.busy ? <ActivityIndicator size="small" color={colors.brand} /> : <View style={styles.dot} />}
          <Text {...oneLine(TextScale.TITLE, 0.8)} style={styles.playText}>I’m playing here</Text>
        </Pressable>
      )}
    </PaneFade>
  ) : null;

  if (look === 'A') {
    return (
      <View style={[styles.block, flush && styles.flushBlock]} onLayout={measured}>
        <PlayingHereNote p={p} access={access} quiet={flush} />
        {schedule}
        <View style={[styles.row, flush && styles.flush]}>
          {playing}
          {mapCourt ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Post a photo or clip from ${court.name}`} onPress={post} hitSlop={4} style={({ pressed }) => [styles.second, styles.grow, pressed && styles.pressed]}>
              <Ionicons name="videocam-outline" size={16} color={colors.text} />
              <Text {...oneLine(TextScale.TITLE, 0.8)} style={styles.secondText}>Post</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="link" accessibilityLabel={`Directions to ${court.name}`} onPress={go} hitSlop={4} style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
            <Ionicons name="car-outline" size={18} color={colors.text} />
          </Pressable>
          {page ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Share ${court.name} in a chat`} onPress={page.onShare} hitSlop={4} style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
              <Ionicons name="paper-plane-outline" size={17} color={colors.text} />
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  if (look === 'B') {
    return (
      <View style={[styles.block, flush && styles.flushBlock]} onLayout={measured}>
        <PlayingHereNote p={p} access={access} quiet={flush} />
        {/* Alone (a members-only court has no Schedule; once you're here, no I'm playing here), the one left is full width. */}
        {schedule || playing ? <View style={[styles.row, flush && styles.flush]} onLayout={fitTo('row')}>{schedule}{playing}</View> : null}
        {/* "Schedule a hit here" at its own width, never seen or read out (see short). */}
        {schedule ? (
          <View pointerEvents="none" style={styles.measure} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
            <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={1} style={styles.mainText} onLayout={fitTo('words')}>Schedule a hit here</Text>
          </View>
        ) : null}
        <View style={[styles.smallRow, flush && styles.flush, page && styles.smallRowThree]}>
          <SmallRound icon="car-outline" label="Directions" a11y={`Directions to ${court.name}`} role="link" onPress={go} />
          {mapCourt ? <SmallRound icon="videocam-outline" label="Post" a11y={`Post a photo or clip from ${court.name}`} onPress={post} /> : null}
          {page ? <SmallRound icon="paper-plane-outline" label="Share" a11y={`Share ${court.name} in a chat`} onPress={page.onShare} /> : null}
        </View>
      </View>
    );
  }

  // C: the main button, then the rest as round buttons with their word underneath.
  return (
    <View style={[styles.block, flush && styles.flushBlock]} onLayout={measured}>
      <PlayingHereNote p={p} access={access} quiet={flush} />
      {schedule}
      <View style={[styles.tray, flush && styles.flush]}>
        {offerPlay ? (
          <Pressable accessibilityRole="button" accessibilityLabel="I’m playing here" accessibilityState={{ busy: p.busy }} disabled={p.busy} onPress={startPlaying} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
            <View style={[styles.tileDisc, styles.tileDiscPlay]}>{p.busy ? <ActivityIndicator size="small" color={colors.brand} /> : <View style={styles.tileDot} />}</View>
            <Text {...oneLine(TextScale.TITLE, 0.75)} style={[styles.tileText, styles.tileTextPlay]}>I’m playing here</Text>
          </Pressable>
        ) : null}
        {mapCourt ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Post a photo or clip from ${court.name}`} onPress={post} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
            <View style={styles.tileDisc}><Ionicons name="videocam-outline" size={19} color={colors.text} /></View>
            <Text {...oneLine(TextScale.TITLE, 0.75)} style={styles.tileText}>Post</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="link" accessibilityLabel={`Directions to ${court.name}`} onPress={go} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
          <View style={styles.tileDisc}><Ionicons name="car-outline" size={19} color={colors.text} /></View>
          <Text {...oneLine(TextScale.TITLE, 0.75)} style={styles.tileText}>Directions</Text>
        </Pressable>
        {page ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Share ${court.name} in a chat`} onPress={page.onShare} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
            <View style={styles.tileDisc}><Ionicons name="paper-plane-outline" size={18} color={colors.text} /></View>
            <Text {...oneLine(TextScale.TITLE, 0.75)} style={styles.tileText}>Share</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** B's Directions and Post: a small round button with its word beside it. */
function SmallRound({ icon, label, a11y, role = 'button', onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; a11y: string; role?: 'button' | 'link'; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={a11y} onPress={onPress} hitSlop={6} style={({ pressed }) => [styles.small, pressed && styles.pressed]}>
      <View style={styles.smallDisc}><Ionicons name={icon} size={16} color={colors.text} /></View>
      <Text {...oneLine(TextScale.TITLE, 0.8)} style={styles.smallText}>{label}</Text>
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  block: { gap: spacing.sm, paddingBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  // On a court's page (page): its gutter pads, so none of the card's own.
  flush: { paddingHorizontal: 0 },
  flushMain: { marginHorizontal: 0 },
  // On a court's own page Start a session here leads, so this one is the quiet grey.
  quietMain: { backgroundColor: colors.surfaceAlt },
  quietMainText: { color: colors.text },
  flushBlock: { paddingBottom: 0, marginTop: spacing.md },
  // Directions, Post and Share: a little closer, and a second line rather than off the edge at the biggest text.
  smallRowThree: { gap: spacing.lg, flexWrap: 'wrap' },
  grow: { flex: 1, minWidth: 0 },
  // Starts from the button's own side padding, as Schedule's does, so the two halves come out the same width.
  playHalf: { flexGrow: 1, flexShrink: 1, flexBasis: 12 * 2, minWidth: 0, flexDirection: 'row' },
  playHalfTight: { flexBasis: 8 * 2 },
  pressed: { transform: [{ scale: PRESS_SHRINK }] },
  // The main button: the brand's fill, its soft top edge (BrandWash) and the page's one shadow (DESIGN.md, Lift).
  main: { minHeight: MAIN_H, marginHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: spacing.lg, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.text },
  measure: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'flex-start', opacity: 0 },
  tight: { paddingHorizontal: 8, gap: 6 },
  tightText: { fontSize: buttonShape.smallLabel },
  mainInRow: { flex: 1, minWidth: 0, marginHorizontal: 0, paddingHorizontal: 12 },
  mainText: { ...typography.smallStrong, fontSize: buttonShape.label, color: colors.bg, flexShrink: 1 },
  // I'm playing here, in today's tint with its green dot.
  play: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12, backgroundColor: colors.brandDim, ...buttonShape.curve },
  playSmall: { minHeight: buttonShape.smallHeight + 6, borderRadius: buttonShape.radius },
  playBig: { minHeight: MAIN_H, borderRadius: buttonShape.radius },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand },
  playText: { ...typography.smallStrong, fontSize: buttonShape.smallLabel, color: colors.brand, flexShrink: 1 },
  // A's Post: the same height and corner as I'm playing here beside it, on the card's own ground with a hairline.
  second: { minHeight: buttonShape.smallHeight + 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, borderRadius: buttonShape.radius, ...buttonShape.curve, borderWidth: 1, borderColor: colors.borderStrong },
  secondText: { ...typography.smallStrong, fontSize: buttonShape.smallLabel, color: colors.text, flexShrink: 1 },
  // A's Directions: a round button at the row's end, as tall as the two beside it (the phone's maps app does the rest).
  round: { width: buttonShape.smallHeight + 6, height: buttonShape.smallHeight + 6, borderRadius: (buttonShape.smallHeight + 6) / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong },
  // B's quiet line under the two big ones.
  smallRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xl, paddingHorizontal: spacing.lg },
  small: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 },
  smallDisc: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  smallText: { ...typography.smallStrong, fontSize: buttonShape.smallLabel, color: colors.textMuted },
  // C's three: a round button, its word under it, a third of the card each.
  tray: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: spacing.lg, paddingTop: 2 },
  tile: { flex: 1, minWidth: 0, alignItems: 'center', gap: 5, paddingVertical: 2 },
  tileDisc: { width: TILE_DISC, height: TILE_DISC, borderRadius: TILE_DISC / 2, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  tileDiscPlay: { backgroundColor: colors.brandDim },
  tileDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand },
  tileText: { ...typography.smallStrong, fontSize: 12, color: colors.text, maxWidth: '100%' },
  tileTextPlay: { color: colors.brand },
});
