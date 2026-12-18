import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { FormRow } from '@/components/FormRow';
import { PreparingRing } from '@/components/PreparingRing';
import { CardWash, CourtLines, cardLook } from '@/components/session/SessionCard';
import { Duration } from '@/components/session/Duration';
import type { SessionDetail } from '@/data/types';
import { onCourtWord, sessionHeading, spokenDuration } from '@/features/activity/format';
import { StepNumbers } from '@/features/activity/feedLooks/ActivitiesList';
import { TextScale, colors, font, radius, spacing, withAlpha } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { SessionPhotoLook } from './sessionPhotoLook';

/**
 * The three new places to add a photo to a session's post (features/compose/sessionPhotoLook: SESSION_PHOTO_LOOK), each
 * drawn on both of the session's New post pages: posting in steps (postFlow), where the post shows as it will go up, and
 * the one-page composer. Apple's own photo picker opens from every one of them, as before (the page's openDevice).
 *
 *  - PhotoPlace (A): the photo's own place, empty: a quiet camera mark, "Add photo" and a small "or a clip". On the New
 *    post page it is a small band, "Add photo (optional)" (`compact`); the photos page keeps the whole place.
 *  - SessionCover (B): the session drawn as the live clock is, the time big over court lines, "Add photo" on it.
 *  - PhotoRows (C): "Add photos" and "Add a clip" as two of the page's own rows; with a photo, "Add more photos".
 *
 * PhotoPlace and SessionCover fill the frame they are put in: in steps, the post's own picture frame (GalleryStepPreview's
 * `empty`); on the one-page composer, SessionPhotoTop's 4:5 frame, edge to edge, where the post's picture shows.
 */

/** What is being got ready after a pick ('all': photos or a clip, from one pick). */
type Busy = null | 'photo' | 'video' | 'all';

type AddProps = {
  onPhoto: () => void;
  onClip: () => void;
  /** A pick being got ready: the app's ring turns where the mark was. */
  busy: Busy;
  /** The ring closes fully before it goes. */
  done: boolean;
  /** The session isn't here yet (opened cold from an alert): nothing to post to. */
  disabled?: boolean;
};

const photoBusy = (busy: Busy) => busy === 'photo' || busy === 'all';

/**
 * "or a clip": the second, smaller choice, its own button (never inside the big one: a button inside a button is not
 * allowed in a browser, and a phone's screen reader cannot reach one either).
 */
function ClipLink({ onClip, busy, disabled, color, style }: { onClip: () => void; busy: Busy; disabled?: boolean; color: string; style?: object }) {
  const styles = useThemedStyles(styleDefinitions);
  const getting = busy === 'video';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add a clip"
      accessibilityState={{ disabled: !!disabled || !!busy, busy: getting }}
      disabled={!!disabled || !!busy}
      hitSlop={12}
      onPress={onClip}
      style={({ pressed }) => [styles.clipLink, style, pressed && styles.pressed]}
    >
      {getting ? <PreparingRing size={16} /> : <Ionicons name="videocam-outline" size={16} color={color} />}
      <Text style={[styles.clipLinkText, { color }]} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>{getting ? 'Getting your video ready…' : 'or a clip'}</Text>
    </Pressable>
  );
}

/**
 * A on the New post page, made small (Dec 18, owner: "sometimes you might want to post without a picture"; the lead: the
 * photo "must read as clearly optional and never as a big empty box that pushes you"): one quiet band, the page's
 * "(optional)" as its description and score have, the frame's four corners kept small so it still says where a picture
 * goes. The camera disc, "Add photo (optional)", and "or a clip" at its end. The whole band adds a photo.
 */
export const PLACE_COMPACT_H = 76;

/** A: the photo's place, empty, in the shape it will have. The corners of a frame, the camera mark, the two choices. */
export function PhotoPlace({ onPhoto, onClip, busy, done, disabled, compact = false }: AddProps & { /** The New post page's quiet band (PLACE_COMPACT_H) rather than the photo's whole place. */ compact?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const ready = photoBusy(busy);
  if (compact) {
    return (
      <View style={styles.fill}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add photo"
          accessibilityHint="Optional. Your post's picture."
          accessibilityState={{ disabled: !!disabled || !!busy, busy: ready }}
          disabled={!!disabled || !!busy}
          onPress={onPhoto}
          style={({ pressed }) => [StyleSheet.absoluteFill, pressed && { backgroundColor: withAlpha(colors.text, 0.05) }]}
        />
        <View pointerEvents="none" style={[styles.cornerS, styles.cornerSTL]} />
        <View pointerEvents="none" style={[styles.cornerS, styles.cornerSTR]} />
        <View pointerEvents="none" style={[styles.cornerS, styles.cornerSBL]} />
        <View pointerEvents="none" style={[styles.cornerS, styles.cornerSBR]} />
        <View pointerEvents="box-none" style={[styles.bandRow, disabled && styles.off]}>
          <View pointerEvents="none" style={styles.bandWords}>
            <View style={styles.markSmall}>
              {ready ? <PreparingRing size={20} done={done} /> : <Ionicons name="camera-outline" size={20} color={colors.brand} />}
            </View>
            <Text style={styles.bandTitle} numberOfLines={2} maxFontSizeMultiplier={TextScale.CARD}>
              {ready ? 'Getting your photos ready…' : <>Add photo<Text style={styles.bandOptional}> (optional)</Text></>}
            </Text>
          </View>
          <ClipLink onClip={onClip} busy={busy} disabled={disabled} color={colors.textMuted} style={styles.bandClip} />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.fill}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add photo"
        accessibilityHint="Your post's picture, where it will show"
        accessibilityState={{ disabled: !!disabled || !!busy, busy: ready }}
        disabled={!!disabled || !!busy}
        onPress={onPhoto}
        style={({ pressed }) => [StyleSheet.absoluteFill, pressed && { backgroundColor: withAlpha(colors.text, 0.05) }]}
      />
      {/* A frame's four corners, as the photo editor draws its crop: the picture goes here. */}
      <View pointerEvents="none" style={[styles.corner, styles.cornerTL]} />
      <View pointerEvents="none" style={[styles.corner, styles.cornerTR]} />
      <View pointerEvents="none" style={[styles.corner, styles.cornerBL]} />
      <View pointerEvents="none" style={[styles.corner, styles.cornerBR]} />
      <View pointerEvents="box-none" style={[styles.placeMiddle, disabled && styles.off]}>
        <View pointerEvents="none" style={styles.placeWords}>
          <View style={styles.mark}>
            {ready ? <PreparingRing size={30} done={done} /> : <Ionicons name="camera-outline" size={28} color={colors.brand} />}
          </View>
          <Text style={styles.placeTitle} maxFontSizeMultiplier={TextScale.CARD}>{ready ? 'Getting your photos ready…' : 'Add photo'}</Text>
        </View>
        <ClipLink onClip={onClip} busy={busy} disabled={disabled} color={colors.textMuted} />
      </View>
    </View>
  );
}

/**
 * B: the session as the post's cover until a photo takes its place: the live clock's box (the court's colours, its
 * fade, the court lines along the foot), what and when, the time big, and "Add photo" on it. The whole cover adds a photo.
 */
export function SessionCover({ session, onPhoto, onClip, busy, done, disabled, play = false }: AddProps & { session: SessionDetail | null; play?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { theme } = useTheme();
  const look = cardLook(theme);
  const ready = photoBusy(busy);
  return (
    <View style={[styles.fill, { backgroundColor: look.fill }]}>
      <CardWash look={look} radius={0} edge={false} />
      <CourtLines color={look.lines} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add a photo"
        accessibilityHint={session ? `Until you do, your post's picture is your session: ${sessionHeading(session)}, ${spokenDuration(session.minutes)} ${onCourtWord(session)}` : undefined}
        accessibilityState={{ disabled: !!disabled || !!busy || !session, busy: ready }}
        disabled={!!disabled || !!busy || !session}
        onPress={onPhoto}
        style={({ pressed }) => [StyleSheet.absoluteFill, pressed && { backgroundColor: withAlpha(look.ink, 0.06) }]}
      />
      {session ? (
        <View pointerEvents="box-none" style={styles.coverBody}>
          <View pointerEvents="none">
            <Text style={[styles.coverWhat, { color: look.eyebrow }]} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>{sessionHeading(session)}</Text>
            <Duration minutes={session.minutes} size={96} color={look.figure} unitColor={look.muted} play={play} style={styles.coverTime} maxGrow={1.1} />
            <Text style={[styles.coverUnder, { color: look.muted }]} maxFontSizeMultiplier={TextScale.CARD}>{onCourtWord(session)}</Text>
          </View>
          <View pointerEvents="box-none" style={[styles.coverFoot, disabled && styles.off]}>
            {/* The pill is the cover's own button drawn small: the tap is the cover's, so there is one "Add a photo". */}
            <View pointerEvents="none" style={[styles.coverPill, { backgroundColor: look.pillFill }]}>
              {ready ? <PreparingRing size={18} done={done} /> : <Ionicons name="camera" size={18} color={look.pillInk} />}
              <Text style={[styles.coverPillText, { color: look.pillInk }]} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>{ready ? 'Getting it ready…' : 'Add photo'}</Text>
            </View>
            <ClipLink onClip={onClip} busy={busy} disabled={disabled} color={look.muted} />
          </View>
        </View>
      ) : (
        <View pointerEvents="none" style={styles.coverWait} accessible accessibilityLabel="Getting your session">
          <CourtSpinner size={34} ink={look.figure} />
        </View>
      )}
    </View>
  );
}

/**
 * C: the two ways to add a picture as rows of the page, the icons and lines of Who was there and Add location. With a
 * photo on the post (`more`), one row for more photos; with a clip, none.
 */
export function PhotoRows({ onPhoto, onClip, busy, done, disabled, more, error, lineFirst = true }: Omit<AddProps, 'onPhoto' | 'onClip'> & {
  onPhoto?: () => void;
  onClip?: () => void;
  /** A photo is on: "Add more photos" in their place (left out: no row). */
  more?: () => void;
  error?: string;
  /** A line over the first row too, to part it from the post above it. */
  lineFirst?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const ring = (on: boolean) => (on ? <PreparingRing size={20} done={done} /> : undefined);
  const off = !!disabled || !!busy;
  return (
    <View style={styles.rows}>
      {more ? (
        <FormRow line={lineFirst} lead={ring(photoBusy(busy))} icon="add-circle-outline" label="Add more photos" accessibilityState={{ disabled: off, busy: photoBusy(busy) }} onPress={off ? undefined : more} chevron />
      ) : (
        <>
          {onPhoto ? <FormRow line={lineFirst} lead={ring(photoBusy(busy))} icon="images-outline" label={photoBusy(busy) ? 'Getting your photos ready…' : 'Add photos'} accessibilityLabel="Add photos" accessibilityState={{ disabled: off, busy: photoBusy(busy) }} onPress={off ? undefined : onPhoto} chevron /> : null}
          {onClip ? <FormRow line={lineFirst || !!onPhoto} lead={ring(busy === 'video')} icon="videocam-outline" label={busy === 'video' ? 'Getting your video ready…' : 'Add a clip'} accessibilityLabel="Add a clip" accessibilityState={{ disabled: off, busy: busy === 'video' }} onPress={off ? undefined : onClip} chevron /> : null}
        </>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

/** The one-page composer's frame at its tallest: 4:5 of the page's width, up to this (a computer's wide page). */
export const TOP_FRAME_MAX = 560;

/**
 * The one-page composer's top with no photo or clip yet, in the new looks (today's is LogComposerTop's card and tiles).
 * A and B in the post's own 4:5 frame, edge to edge, where its picture shows once there is one; C the session's numbers
 * as the post shows them, then the rows. `height`: A's frame drawn shorter than 4:5 (a screen too short for it and the
 * line under it, app/compose).
 */
export function SessionPhotoTop({ look, session, error, height, ...add }: AddProps & { look: Exclude<SessionPhotoLook, 'today'>; session: SessionDetail | null; error?: string; play?: boolean; height?: number }) {
  const styles = useThemedStyles(styleDefinitions);
  if (look === 'C') {
    return (
      <View>
        {session ? (
          <View style={styles.quietNumbers}>
            <Text style={styles.quietWhat} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>{sessionHeading(session)}</Text>
            <StepNumbers session={session} picture={false} />
          </View>
        ) : null}
        <PhotoRows {...add} error={error} lineFirst={!!session} />
      </View>
    );
  }
  return (
    <View>
      {/* A: the numbers on one line over the photo's place, as the post shows them over its photo. */}
      {look === 'A' && session ? (
        <View style={styles.placeNumbers}>
          <Text style={styles.quietWhat} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>{sessionHeading(session)}</Text>
          <StepNumbers session={session} picture />
        </View>
      ) : null}
      {/* A: the quiet band, inside the page's margins as its fields are (PLACE_COMPACT_H); `height` was its whole place's. */}
      <View style={look === 'A' ? styles.band : height ? [styles.frameEdge, { height }] : [styles.frameEdge, styles.frame]}>
        {look === 'A' ? <PhotoPlace compact {...add} /> : <SessionCover {...add} session={session} />}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

/** The whole frame (StyleSheet.absoluteFill, as a style to build on). */
const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
const ARM = 26;
const INSET = 18;
const styleDefinitions = StyleSheet.create({
  fill: { ...FILL, overflow: 'hidden' },
  pressed: { opacity: PRESS_DIM },
  off: { opacity: 0.45 },
  // The one-page composer's frame: the post's picture, edge to edge at 4:5.
  frameEdge: { marginHorizontal: -spacing.lg, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  frame: { aspectRatio: 4 / 5, maxHeight: TOP_FRAME_MAX },
  // A.
  corner: { position: 'absolute', width: ARM, height: ARM, borderColor: colors.borderStrong },
  cornerTL: { top: INSET, left: INSET, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 6 },
  cornerTR: { top: INSET, right: INSET, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 6 },
  cornerBL: { bottom: INSET, left: INSET, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: 6 },
  cornerBR: { bottom: INSET, right: INSET, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: 6 },
  placeMiddle: { ...FILL, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingHorizontal: spacing.xl },
  placeWords: { alignItems: 'center', gap: 14 },
  // The page's own colour, so the disc shows on the frame's grey in every palette (Dim Green on it all but vanished:
  // #E8F3EC on #F0F1F1 in Clean, #1F2E25 on #232C27 in Night).
  mark: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  placeTitle: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.text, textAlign: 'center' },
  // A, small: a field's corners and fill, inside the page's margins.
  band: { height: PLACE_COMPACT_H, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  cornerS: { position: 'absolute', width: 10, height: 10, borderColor: colors.borderStrong },
  cornerSTL: { top: 7, left: 7, borderTopWidth: 1.5, borderLeftWidth: 1.5, borderTopLeftRadius: 3 },
  cornerSTR: { top: 7, right: 7, borderTopWidth: 1.5, borderRightWidth: 1.5, borderTopRightRadius: 3 },
  cornerSBL: { bottom: 7, left: 7, borderBottomWidth: 1.5, borderLeftWidth: 1.5, borderBottomLeftRadius: 3 },
  cornerSBR: { bottom: 7, right: 7, borderBottomWidth: 1.5, borderRightWidth: 1.5, borderBottomRightRadius: 3 },
  bandRow: { ...FILL, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.sm },
  bandWords: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  markSmall: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  bandTitle: { ...font('600'), flexShrink: 1, fontSize: 16, lineHeight: 21, letterSpacing: -0.15, color: colors.text },
  bandOptional: { ...font('500'), color: colors.textMuted, letterSpacing: 0 },
  // "or a clip" at the band's end, 44 to a finger.
  bandClip: { minHeight: 44 },
  clipLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: spacing.sm },
  clipLinkText: { ...font('600'), fontSize: 15, lineHeight: 20 },
  // B: the live clock's box, as the post's picture.
  // Ends where the court lines begin (CourtLines: the foot 24% of the height). A percentage `bottom` is of the frame's
  // height; a percentage padding is of its width, which had put "Add photo" and "or a clip" on the far baseline.
  coverBody: { ...FILL, bottom: '24%', paddingHorizontal: 22, paddingTop: 22, paddingBottom: 18, justifyContent: 'space-between' },
  coverWhat: { ...font('600'), fontSize: 15, lineHeight: 20, letterSpacing: -0.1 },
  coverTime: { marginTop: spacing.lg },
  coverUnder: { ...font('500'), fontSize: 16, lineHeight: 21, marginTop: 2 },
  coverFoot: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.md },
  coverPill: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingLeft: 16, paddingRight: 20, borderRadius: 22 },
  coverPillText: { ...font('600'), fontSize: 16, lineHeight: 20, letterSpacing: -0.1 },
  coverWait: { ...FILL, alignItems: 'center', justifyContent: 'center' },
  // C.
  rows: { marginTop: spacing.xs },
  quietNumbers: { paddingTop: spacing.sm, paddingBottom: spacing.md },
  placeNumbers: { gap: 2, paddingTop: spacing.xs, paddingBottom: spacing.md },
  quietWhat: { ...font('500'), fontSize: 14, lineHeight: 19, color: colors.textMuted },
  error: { ...font('500'), fontSize: 13, lineHeight: 18, color: colors.danger, marginTop: spacing.sm },
});
