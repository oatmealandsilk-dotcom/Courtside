import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { PickedMedia } from '@/components/MediaPicker';
import { PreparingRing } from '@/components/PreparingRing';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { PRESS_DIM } from '@/theme/press';
import { TextScale, buttonShape, colors, font, radius, spacing, typography } from '@/theme';

/** The feed's picture shape (ActivitiesList GALLERY.portrait): 4 wide, 5 tall. */
const PORTRAIT = 5 / 4;
/** A landscape cover makes every photo's frame 16:9, as the feed will draw them (ActivitiesList isWide). */
const LANDSCAPE = 9 / 16;
/** The room left of each photo, and so between them. */
const GAP = 12;
/**
 * A second tap on an × this soon after one is the same tap: the next photo slides in under the finger with an × of
 * its own, and a quick double tap took two photos away. Kept outside the step, which is drawn again as one goes.
 */
const REMOVE_GUARD_MS = 400;
let removedAt = 0;
/** How much of the screen one photo takes, the next one showing at the edge (Instagram's edit screen). */
const SHARE = 0.84;
/** The + at the end of the row: narrow, as tall as the photos. */
const ADD_W = 76;
/**
 * Dec 22 polish: a 30-high word chip (Crop, Make cover) reaches 7 past its top and bottom, so its target is the full 44
 * points; sideways it keeps 6, clear of the arrows beside it.
 */
const CHIP_REACH = { top: 7, bottom: 7, left: 6, right: 6 } as const;

/**
 * Posting as steps, step 1 with several photos (features/compose/postFlow; owner, Dec 14 round 2: "if its a multi post
 * the editing page should also make it look basically like a regular instagram carousel"): the photos side by side,
 * each at the feed's shape (4:5, or 16:9 with a landscape cover), swiped through with the next one peeking at the edge, as Instagram's edit screen has
 * them. A tap on a photo (or its Crop) opens the photo editor on that one; the × takes one out; "Make cover" puts one
 * first; the + at the end adds more. Next in the top corner goes on to the post.
 *
 * One file for phones and browsers: a sideways scroll that stops on each photo (snapToInterval on a phone; in a
 * browser, react-native-web's pagingEnabled is CSS scroll-snap, each page stopping at its start).
 */
export function PhotosStep({ photos, startAt = 0, max, adding, onBack, onNext, onCrop, onRemove, onCover, onAdd, title = 'New post', nextLabel = 'Next', canCrop, onMove }: {
  /** The post's photos in order, the cover first. */
  photos: PickedMedia[];
  /** The photo to open on (Edit on step 2's photo in view). */
  startAt?: number;
  max: number;
  adding: boolean;
  onBack: () => void;
  onNext: () => void;
  onCrop: (index: number) => void;
  onRemove: (index: number) => void;
  onCover: (index: number) => void;
  onAdd: () => void;
  /** The bar's words: "New post" and Next unless said (adding photos to a post already up: its own words). */
  title?: string;
  nextLabel?: string;
  /** Which photos can be cropped (one already online cannot): all of them unless said. */
  canCrop?: (index: number) => boolean;
  /** Moves a photo one place along (adding photos to a post already up): a pair of arrows under each photo. */
  onMove?: (from: number, to: number) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const [rowW, setRowW] = useState(0);
  const W = rowW || Math.min(screenW, 600);
  const photoW = Math.round(Math.min(W * SHARE, 520));
  const photoH = Math.round(photoW * (photos[0]?.orientation === 'landscape' ? LANDSCAPE : PORTRAIT));
  const step = photoW + GAP;
  const row = useRef<ScrollView>(null);
  const [at, setAt] = useState(Math.max(0, Math.min(photos.length - 1, startAt)));
  const canAdd = photos.length < max;
  const cropOk = (i: number) => (canCrop ? canCrop(i) : true);
  // Photos and videos together since Dec 22: each named as what it is, a video shown by its still with a play mark.
  const word = (i: number) => (photos[i]?.kind === 'video' ? 'Video' : 'Photo');
  const anyVideo = photos.some((p) => p.kind === 'video');
  const things = anyVideo ? 'photos and videos' : 'photos';

  // Opened on a photo (from step 2's Edit): the row starts there, once its width is known.
  const placed = useRef(false);
  useEffect(() => {
    if (placed.current || !rowW || !at) return;
    placed.current = true;
    row.current?.scrollTo({ x: at * step, animated: false });
  }, [rowW]); // eslint-disable-line react-hooks/exhaustive-deps
  // One taken out from the end: the one in view is the new last.
  useEffect(() => { if (at > photos.length - 1) setAt(Math.max(0, photos.length - 1)); }, [photos.length, at]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.max(0, Math.min(photos.length - 1, Math.round(e.nativeEvent.contentOffset.x / step)));
    if (i !== at) setAt(i);
  };
  // Each photo keeps its tile as they change places (its own picture, never redrawn blank); the same photo twice is told
  // apart by which time it comes.
  const seen = new Map<string, number>();
  const keys = photos.map((shot) => {
    const uri = shot.uri ?? 'photo';
    const n = seen.get(uri) ?? 0;
    seen.set(uri, n + 1);
    return `${uri}#${n}`;
  });
  // The new cover moves to the front: the row goes back to the start to show it there, marked Cover.
  const makeCover = (i: number) => {
    onCover(i);
    setAt(0);
    row.current?.scrollTo({ x: 0, animated: true });
  };
  const snap = Platform.OS === 'web'
    ? { pagingEnabled: true }
    : { snapToInterval: step, snapToAlignment: 'start' as const, decelerationRate: 'fast' as const, disableIntervalMomentum: true };

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={onBack} style={styles.barSide}>
          <Ionicons name="chevron-back" size={26} color={colors.onMedia} />
        </Pressable>
        <Text style={styles.barTitle} maxFontSizeMultiplier={TextScale.CARD}>{title}</Text>
        <View style={[styles.barSide, styles.barRight]}>
          <Pressable accessibilityRole="button" accessibilityLabel={nextLabel} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} onPress={onNext} style={({ pressed }) => [styles.next, pressed && { opacity: PRESS_DIM }]}>
            <Text style={styles.nextText} maxFontSizeMultiplier={TextScale.CARD}>{nextLabel}</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.stage} onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w && w !== rowW) setRowW(w); }}>
        <ScrollView
          ref={row}
          horizontal
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={16}
          {...snap}
          {...(Platform.OS === 'web' ? ({ dataSet: { swipeIgnore: 'true' } } as object) : {})}
          contentContainerStyle={{ paddingRight: Math.max(GAP, W - step - (canAdd ? ADD_W + GAP : 0)) }}
          style={{ flexGrow: 0, height: photoH }}
          accessibilityLabel={`Your ${photos.length} ${things}`}
        >
          {photos.map((shot, i) => (
            <View key={keys[i]} style={{ width: step, paddingLeft: GAP, height: photoH }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${word(i)} ${i + 1} of ${photos.length}${i === 0 ? ', the cover' : ''}${cropOk(i) ? '. Crop it' : ''}`}
                disabled={!cropOk(i)}
                onPress={() => onCrop(i)}
                style={({ pressed }) => [styles.photo, { width: photoW, height: photoH }, pressed && { opacity: PRESS_DIM }]}
              >
                {(shot.kind === 'video' ? shot.thumbnailUrl : shot.uri) ? <Image accessibilityIgnoresInvertColors source={{ uri: (shot.kind === 'video' ? shot.thumbnailUrl : shot.uri) as string }} resizeMode="cover" style={StyleSheet.absoluteFill} /> : null}
                {shot.kind === 'video' ? <View pointerEvents="none" style={styles.play}><Ionicons name="play" size={26} color={colors.onMedia} /></View> : null}
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${word(i).toLowerCase()} ${i + 1}`} hitSlop={8} onPress={() => { if (Math.abs(Date.now() - removedAt) < REMOVE_GUARD_MS) return; removedAt = Date.now(); onRemove(i); }} style={({ pressed }) => [styles.chip, styles.remove, pressed && { opacity: PRESS_DIM }]}>
                <Ionicons name="close" size={16} color={colors.onMedia} />
              </Pressable>
              <View pointerEvents="box-none" style={[styles.foot, { width: photoW }]}>
                {cropOk(i) ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Crop photo ${i + 1}`} hitSlop={CHIP_REACH} onPress={() => onCrop(i)} style={({ pressed }) => [styles.chip, styles.chipWords, pressed && { opacity: PRESS_DIM }]}>
                    <Ionicons name="crop" size={15} color={colors.onMedia} />
                    <Text style={styles.chipText} maxFontSizeMultiplier={TextScale.CARD}>Crop</Text>
                  </Pressable>
                ) : <View />}
                {onMove && photos.length > 1 ? (
                  <View style={styles.moves}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Move ${word(i).toLowerCase()} ${i + 1} earlier`} accessibilityState={{ disabled: i === 0 }} disabled={i === 0} hitSlop={6} onPress={() => onMove(i, i - 1)} style={({ pressed }) => [styles.chip, i === 0 && styles.chipOff, pressed && { opacity: PRESS_DIM }]}>
                      <Ionicons name="chevron-back" size={16} color={colors.onMedia} />
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Move ${word(i).toLowerCase()} ${i + 1} later`} accessibilityState={{ disabled: i === photos.length - 1 }} disabled={i === photos.length - 1} hitSlop={6} onPress={() => onMove(i, i + 1)} style={({ pressed }) => [styles.chip, i === photos.length - 1 && styles.chipOff, pressed && { opacity: PRESS_DIM }]}>
                      <Ionicons name="chevron-forward" size={16} color={colors.onMedia} />
                    </Pressable>
                  </View>
                ) : null}
                {i === 0 ? (
                  <View style={[styles.chip, styles.chipWords]} accessible accessibilityLabel="The cover">
                    <Text style={styles.chipText} maxFontSizeMultiplier={TextScale.CARD}>Cover</Text>
                  </View>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Make ${word(i).toLowerCase()} ${i + 1} the cover`} hitSlop={CHIP_REACH} onPress={() => makeCover(i)} style={({ pressed }) => [styles.chip, styles.chipWords, pressed && { opacity: PRESS_DIM }]}>
                    <Text style={styles.chipText} maxFontSizeMultiplier={TextScale.CARD}>Make cover</Text>
                  </Pressable>
                )}
              </View>
            </View>
          ))}
          {canAdd ? (
            <View style={{ paddingLeft: GAP, height: photoH, justifyContent: 'center' }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={anyVideo ? 'Add more photos or videos' : 'Add more photos'}
                accessibilityState={{ busy: adding }}
                onPress={onAdd}
                style={({ pressed }) => [styles.add, { width: ADD_W, height: photoH }, pressed && { opacity: PRESS_DIM }]}
              >
                {adding ? <PreparingRing size={22} /> : <Ionicons name="add" size={28} color={colors.onMedia} />}
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
        <View style={styles.dots} accessible accessibilityLabel={`${word(at)} ${at + 1} of ${photos.length}`}>
          {photos.map((_, i) => <View key={i} style={[styles.dot, i === at && styles.dotOn]} />)}
        </View>
        <Text style={styles.hint} maxFontSizeMultiplier={TextScale.CARD}>{onMove ? `Swipe through your ${things}. The arrows change the order.` : 'Swipe through your photos. Tap one to crop it.'}</Text>
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // The photo editor's own dark deck, so step 1 is one place whichever way it opens.
  root: { flex: 1, backgroundColor: '#000' },
  bar: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  barSide: { minWidth: 72 },
  barRight: { alignItems: 'flex-end' },
  barTitle: { ...typography.smallStrong, color: colors.onMedia },
  next: { paddingHorizontal: spacing.lg, paddingVertical: 8, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.brand },
  nextText: { ...typography.smallStrong, color: colors.brandInk },
  stage: { flex: 1, justifyContent: 'center' },
  photo: { borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  chip: { height: 30, minWidth: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.overlay },
  chipWords: { flexDirection: 'row', gap: 5, paddingHorizontal: 11 },
  chipText: { ...font('600'), fontSize: 13, lineHeight: 17, color: colors.onMedia },
  remove: { position: 'absolute', top: spacing.sm, right: spacing.sm },
  moves: { flexDirection: 'row', gap: 6 },
  chipOff: { opacity: 0.35 },
  foot: { position: 'absolute', bottom: spacing.sm, right: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.sm },
  add: { borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth * 2, borderColor: 'rgba(255,255,255,0.35)' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: spacing.lg },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotOn: { backgroundColor: colors.onMedia },
  play: { position: 'absolute', left: '50%', top: '50%', marginLeft: -28, marginTop: -28, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', paddingLeft: 3 },
  hint: { ...typography.small, color: colors.onMedia, opacity: 0.7, textAlign: 'center', marginTop: spacing.md },
});
