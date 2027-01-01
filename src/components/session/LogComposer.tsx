import { flameInk } from '@/features/streak/flameColor';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import Reanimated, { FadeOut, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CourtSpinner } from '@/components/CourtSpinner';
import { PreparingRing } from '@/components/PreparingRing';
import type { ID, Post, SessionDetail, User } from '@/data/types';
import { GalleryCardPreview } from '@/features/activity/feedLooks/ActivitiesList';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { TextScale, buttonShape, colors, font, lift, oneLine, spacing, useLargeText, withAlpha } from '@/theme';
import { SessionCard, type CardPerson } from './SessionCard';
import { CountUp } from './CountUp';
import { DrawnTick } from './DrawnTick';

export type PreviewMedia = { kind: 'photo' | 'video'; uri?: string; thumbnailUrl?: string; label: string };
import { corner } from '@/theme/look';

/** The composer's card: the feed's 358-wide card at about two thirds. */
export const CARD_W = 236;

/**
 * The card and the Photo and Clip tiles beside it, fitted to the phone: on
 * a 390-wide phone the card is 236 and the tiles 110; on a narrower one the
 * tiles give a little first (down to 88), then the card, so nothing runs
 * into the edge. The tiles always stack to the card's height.
 */
export function useLogSizes() {
  const { width } = useWindowDimensions();
  const room = Math.min(width, 600) - 32 - 10;
  const tileW = Math.max(88, Math.min(110, room - CARD_W));
  const cardW = Math.max(150, Math.min(CARD_W, room - tileW));
  const cardH = Math.round(cardW * 1.25);
  return { cardW, cardH, tileW, tileH: (cardH - 10) / 2 };
}

/**
 * The top of the composer opened from a session ("Log it"). With no photo or
 * clip yet: the session's card (what a post with only the stats looks like)
 * with Photo and Clip beside it. Once one is picked: the post exactly as
 * Community's card will show it (Dec 9, owner: "This page needs to be updated
 * for newer ui"), edge to edge, its title and description changing as you
 * write, the editor and the × over the picture. While the session is still on
 * its way (opened cold from an alert), a waiting card stands in, and the
 * tiles wait.
 */
export function LogComposerTop({ session, people, hidden, waiting, media, preparing, prepDone, onPhoto, onClip, onEdit, onRemove, onAddMore, adding = false, error, preview, replay = 0, writing }: {
  session: SessionDetail | null;
  people?: CardPerson[];
  hidden: ID[];
  waiting: boolean;
  media: PreviewMedia | null;
  preparing: null | 'video' | 'photo' | 'all';
  prepDone: boolean;
  onPhoto: () => void;
  onClip: () => void;
  onEdit: () => void;
  onRemove: () => void;
  /** A photo that can have more beside it (Dec 14): "Add more photos" in the picture's other corner. Left out, there is none. */
  onAddMore?: () => void;
  /** The photos just picked are still being got ready: the app's ring turns in place of its +. */
  adding?: boolean;
  error?: string;
  /** The post as it will go up (with a picture), and who posts it. */
  preview: { post: Post | null; author?: User };
  /** Changed once saved: the card's numbers count up again, the moment it is logged (Oct 7). */
  replay?: number;
  /**
   * The improved New post page (features/compose/newPostPage): the title and description, written in the preview
   * where the post will show them, and "Edit" in words on the picture. Left out, the page as before.
   */
  writing?: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const size = useLogSizes();
  // The card counts up once, a moment after the composer opens.
  const [play, setPlay] = useState(false);
  useEffect(() => { if (session && !play) setPlay(true); }, [!!session]); // eslint-disable-line react-hooks/exhaustive-deps
  // The preview's width: the page's, edge to edge.
  const [rowW, setRowW] = useState(0);

  if (media) {
    const what = media.kind === 'video' ? 'clip' : 'photo';
    // The picture's tools: a tap on it opens the editor, as do the scissors; the × takes it off.
    const tools = (
      <>
        <Pressable accessibilityRole="button" accessibilityLabel={media.kind === 'video' ? 'Your clip. Edit it' : 'Your photo. Edit it'} onPress={onEdit} style={StyleSheet.absoluteFill} />
        <View style={[styles.tools, media.kind === 'video' ? styles.toolsLeft : styles.toolsRight]} pointerEvents="box-none">
          <Pressable accessibilityRole="button" accessibilityLabel={media.kind === 'video' ? 'Trim or edit the clip' : 'Edit the photo'} hitSlop={8} onPress={onEdit} style={({ pressed }) => [styles.tool, writing ? styles.toolEdit : null, pressed && styles.pressed]}>
            {writing ? (
              <>
                <Ionicons name="crop" size={16} color={colors.onMedia} />
                <Text style={styles.toolEditText} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>Edit</Text>
              </>
            ) : <Ionicons name="cut-outline" size={15} color={colors.onMedia} />}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove the ${what}`} hitSlop={8} onPress={onRemove} style={({ pressed }) => [styles.tool, writing ? styles.toolRound : null, pressed && styles.pressed]}>
            <Ionicons name="close" size={16} color={colors.onMedia} />
          </Pressable>
        </View>
        {onAddMore && media.kind === 'photo' ? (
          <View style={[styles.tools, styles.toolsLeft]} pointerEvents="box-none">
            <Pressable accessibilityRole="button" accessibilityLabel="Add more photos" accessibilityState={{ busy: adding }} onPress={onAddMore} style={({ pressed }) => [styles.toolRoom, pressed && styles.pressed]}>
              <View style={[styles.tool, styles.toolWords]}>
                {adding ? <PreparingRing size={17} /> : <Ionicons name="add" size={17} color={colors.onMedia} />}
                <Text style={styles.toolText} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>Add more photos</Text>
              </View>
            </Pressable>
          </View>
        ) : null}
      </>
    );
    return (
      <View style={styles.bleed} onLayout={(e) => setRowW(Math.round(e.nativeEvent.layout.width))}>
        {preview.post && preview.author && rowW ? <GalleryCardPreview post={preview.post} author={preview.author} width={rowW} tools={tools} writing={writing} /> : null}
        {error ? <Text style={[styles.error, styles.errorBled]}>{error}</Text> : null}
      </View>
    );
  }
  return (
    <View>
      <View style={styles.top}>
        {session ? (
          <SessionCard key={replay} session={session} width={size.cardW} play={play} people={people} hidden={hidden} author={preview.author?.name} />
        ) : (
          <View style={[styles.waitCard, { width: size.cardW, height: size.cardH, borderRadius: 20 * (size.cardW / 358), backgroundColor: colors.surfaceAlt }]} accessible accessibilityLabel={waiting ? 'Getting your session' : 'No session'}>
            {waiting ? <CourtSpinner size={34} /> : null}
          </View>
        )}
        <View style={[styles.tiles, { width: size.tileW }]}>
          <Tile icon="images-outline" label="Photo" height={size.tileH} busy={preparing === 'photo' || preparing === 'all'} done={prepDone} disabled={!session} onPress={onPhoto} />
          <Tile icon="videocam-outline" label="Clip" height={size.tileH} busy={preparing === 'video'} done={prepDone} disabled={!session} onPress={onClip} />
        </View>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function Tile({ icon, label, height, busy, done, disabled, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; height: number; busy: boolean; done: boolean; disabled: boolean; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Reanimated.View exiting={FadeOut.duration(160)} style={{ flex: 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add a ${label.toLowerCase()}`}
        accessibilityState={{ disabled, busy }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [styles.tile, { height }, disabled && styles.off, pressed && styles.pressed]}
      >
        {busy ? <PreparingRing size={24} done={done} /> : <Ionicons name={icon} size={24} color={colors.textMuted} />}
        <Text style={styles.tileLabel}>{label}</Text>
      </Pressable>
    </Reanimated.View>
  );
}

/**
 * The ground under the dock (Dec 15, owner, of the New post page's foot: "This should be much more better faded", then
 * "The fading should be even lower a bit, we want to maximize space"): the page's own colour (Night and the city courts
 * follow), faded in over DOCK_FADE points down an ease-in-out curve (smoothstep, 3t² − 2t³, drawn as DOCK_FADE_STEPS + 1
 * stops), so it has no edge where it starts and none where it turns solid; solid from the first line in the dock (the
 * streak line's words, or the buttons where there is none) to the foot of the screen. Short and low: the photo runs
 * down to that line, and the dock is a little shorter than it was before Dec 15. Until Dec 15 it was one straight ramp
 * over the dock's top quarter (about 40 points), which turned solid halfway down the streak line, so the line sat on a
 * hard-looking band; the first fix's 120-point fade, solid from 10 points over the line, took too much of the photo.
 * The iPhone draws it with expo-linear-gradient (a gradient through these stops) and a plain View; the website gets
 * the same stops as a CSS linear-gradient. Never takes a touch, and nothing in it animates.
 */
const DOCK_FADE = 24;
/**
 * The streak line's row is 28 points tall around its 19-point line of words, so its top few points are empty: when it is
 * first in the dock it starts DOCK_TUCK points before the fade ends, and the fade turns solid right where its words begin.
 */
const DOCK_TUCK = 4;
const DOCK_FADE_STEPS = 16;
const DOCK_FADE_AT = Array.from({ length: DOCK_FADE_STEPS + 1 }, (_, i) => i / DOCK_FADE_STEPS) as unknown as readonly [number, number, ...number[]];
const DOCK_FADE_ALPHA = DOCK_FADE_AT.map((t) => Number((t * t * (3 - 2 * t)).toFixed(4)));

/**
 * The two buttons pinned to the bottom of the composer: the quiet one
 * ("Save privately" on a session's "Log it": it goes in your log and your
 * streak, nothing is posted) and the green one ("Post session"). Already
 * logged, the green one alone. Every posting screen has this green button
 * (a New post or New clip too, with Share alone; an Instant's says "Post
 * Instant").
 *
 * On a session (Oct 7, owner: logging "has to feel more rewarding through
 * the buttons"), the streak it makes sits over the two, with the app's
 * flame: "Day 6 streak". Once saved, the button that did it draws a tick in
 * place of its words, and the streak line gives a small bump in a soft
 * green pill, its number rolling up when this session made it grow. With
 * Reduce Motion it simply changes.
 */
export function LogDock({ canJustLog, busy, ticked, error, onJustLog, onShare, shareDisabled, label = 'Share', quietLabel = 'Save privately', quietIcon = 'lock-closed-outline', quietHint = 'Only you see it, and it counts toward your streak', streak, shareA11y }: {
  canJustLog: boolean;
  busy: null | 'log' | 'share';
  /** Saved, and by which button (false: not yet). */
  ticked: false | 'log' | 'share';
  error: string;
  onJustLog: () => void;
  onShare: () => void;
  shareDisabled?: boolean;
  /** The green button's word: Share, "Post session", or "Post Instant". */
  label?: string;
  /** What a screen reader hears for it, when that says more than its word ("Post session" for "Post"). */
  shareA11y?: string;
  /** The quiet button's word. */
  quietLabel?: string;
  /** The quiet button's mark: a lock while only you see it; a tick for a session that logged itself which others see (migration 193). */
  quietIcon?: keyof typeof Ionicons.glyphMap;
  /** What the quiet button keeps it as, for a screen reader. */
  quietHint?: string;
  /** The streak with this session in it (`now`), and before it: the line over the buttons. */
  streak?: { now: number; before: number } | null;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const off = !!busy || !!ticked;
  const waiting = !!shareDisabled && !off;
  // The phone's text set above the normal size: both buttons keep a margin inside their edges (walk Dec 17: "Save
  // privately" ran edge to edge). At the normal size, and in a browser, they are as they always were.
  const roomy = useLargeText(1);
  // The streak line's bump, the moment it is saved.
  const bump = useSharedValue(1);
  useEffect(() => {
    if (!ticked || reduced) return;
    bump.value = withSequence(withTiming(1.05, { duration: 170 }), withSpring(1, { damping: 29, stiffness: 210, mass: 1 }));
  }, [ticked, reduced, bump]);
  const bumpStyle = useAnimatedStyle(() => ({ transform: [{ scale: bump.value }] }));
  const grew = !!streak && streak.now > streak.before;
  // No line when the session's day isn't part of a streak running to today (one from days ago, logged
  // late): it neither starts nor adds to one, so nothing is claimed. "Starts" only when it does start one.
  const hasStreak = !!streak && streak.now >= 1;
  const streakWords = !streak ? '' : streak.now >= 2 ? `Day ${streak.now} streak` : grew && !ticked ? 'Starts your streak' : 'Day 1 streak';
  // The page's colour as it is now: the fade's every stop and the solid under it are this one colour.
  const ground = colors.bg;
  const fade = useMemo(() => DOCK_FADE_ALPHA.map((a) => withAlpha(ground, a)) as unknown as readonly [string, string, ...string[]], [ground]);
  // The streak line first (no error over it): its row's empty top sits in the fade's last points (DOCK_TUCK).
  const tuck = streak && hasStreak && !error ? DOCK_TUCK : 0;
  return (
    <View pointerEvents="box-none" style={[styles.dock, { paddingTop: DOCK_FADE - tuck, paddingBottom: insets.bottom + 8 }]}>
      <LinearGradient pointerEvents="none" colors={fade} locations={DOCK_FADE_AT} style={styles.dockFade} />
      <View pointerEvents="none" style={[styles.dockSolid, { backgroundColor: ground }]} />
      {error ? <Text style={styles.dockError} accessibilityLiveRegion="polite">{error}</Text> : null}
      {streak && hasStreak ? (
        <Reanimated.View
          style={[styles.streak, ticked ? styles.streakSaved : null, bumpStyle]}
          accessible
          accessibilityLabel={ticked ? `Saved. ${streakWords}` : grew ? `${streakWords} with this session` : streakWords}
          accessibilityLiveRegion="polite"
        >
          <Ionicons name="flame" size={16} color={flameInk(streak.now)} />
          {streak.now >= 2 ? (
            <View style={styles.streakWords}>
              <Text style={styles.streakText}>Day </Text>
              {/* The streak with this session is on show before saving, so once saved it only takes the bump:
                  rolling up from the streak before would first drop it a day (10, 9, 10). */}
              <CountUp value={streak.now} from={streak.now} play={false} duration={650} style={styles.streakText} maxFontSizeMultiplier={1.3} />
              <Text style={styles.streakText}> streak</Text>
              {grew && !ticked ? <Text style={styles.streakMore}> with this session</Text> : null}
            </View>
          ) : <Text style={styles.streakText}>{streakWords}</Text>}
        </Reanimated.View>
      ) : null}
      <View style={styles.dockRow}>
        {canJustLog ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${quietLabel}. ${quietHint}`}
            accessibilityState={{ disabled: off, busy: busy === 'log' }}
            disabled={off}
            onPress={onJustLog}
            style={({ pressed }) => [styles.pill, roomy && styles.pillRoomy, styles.quiet, pressed && styles.pressed, off && busy !== 'log' && ticked !== 'log' && styles.off]}
          >
            {ticked === 'log' ? (
              <DrawnTick size={22} color={colors.brand} />
            ) : busy === 'log' ? <ActivityIndicator size="small" color={colors.text} /> : (
              <>
                <Ionicons name={quietIcon} size={15} color={colors.textMuted} />
                {/* At large text "Save privately" shrinks a little to fit inside the button's margin (pillRoomy), never edge to edge
                    (walk Dec 17), with the cap it always had; one line in a browser too, as before (oneLine leaves a browser's text free to wrap). */}
                <Text style={styles.quietText} {...oneLine(TextScale.DEFAULT)} numberOfLines={1}>{quietLabel}</Text>
              </>
            )}
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={shareA11y ?? label}
          accessibilityState={{ disabled: off || shareDisabled, busy: busy === 'share' }}
          disabled={off || shareDisabled}
          onPress={onShare}
          style={({ pressed }) => [styles.pill, roomy && styles.pillRoomy, styles.share, { flex: canJustLog ? 1.25 : 1 }, pressed && styles.pressed, waiting ? styles.shareOff : off && busy !== 'share' && ticked !== 'share' && styles.off]}
        >
          {ticked === 'share' ? <DrawnTick size={22} color={colors.brandInk} />
            : busy === 'share' ? <ActivityIndicator size="small" color={colors.brandInk} /> : <Text style={[styles.shareText, waiting && styles.shareTextOff]} numberOfLines={1}>{label}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

/**
 * How much room the rows leave under them, so the last can scroll clear of the dock: the buttons and their foot, the
 * streak line over them and the fade over that (less the streak line's tuck into it), with the same 14 points to spare
 * as before Dec 15; the page's own foot (Screen keeps spacing.xxxl under the last row) comes on top, as it always has.
 * So, scrolled to the end, the last row sits as far over the fade as it always did, and nothing is under it.
 */
export const DOCK_ROOM = 54 + 8 + 34 + DOCK_FADE - DOCK_TUCK + 14;

const styleDefinitions = StyleSheet.create({
  top: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  waitCard: { alignItems: 'center', justifyContent: 'center' },
  tiles: { gap: 10 },
  tile: { ...lift, borderRadius: corner(16), borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 8 },
  tileLabel: { ...font('600'), fontSize: 13, color: colors.text },
  off: { opacity: 0.45 },
  pressed: { opacity: PRESS_DIM },
  error: { ...font('500'), fontSize: 13, color: colors.danger, marginTop: spacing.sm },
  // The preview runs to the page's edges, as the card does in Community.
  bleed: { marginHorizontal: -spacing.lg },
  errorBled: { marginHorizontal: spacing.lg },
  // The editor and the ×, together in the picture's top corner (a clip's, the left one: its play mark has the right).
  tools: { position: 'absolute', top: spacing.md, flexDirection: 'row', gap: spacing.sm },
  toolsRight: { right: spacing.md },
  toolsLeft: { left: spacing.md },
  tool: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.overlay },
  // The one with words ("Add more photos"): the same dark glass, as long as its words, inside a finger's 44.
  toolRoom: { padding: 6, margin: -6 },
  toolWords: { width: 'auto', flexDirection: 'row', gap: 4, paddingLeft: 9, paddingRight: 13 },
  toolText: { ...font('600'), fontSize: 13, color: colors.onMedia },
  // The improved page's: "Edit" in words (crop mark first), and the × beside it, both 36 round.
  toolEdit: { width: 'auto', height: 36, borderRadius: 18, flexDirection: 'row', gap: 5, paddingLeft: 11, paddingRight: 14 },
  toolEditText: { ...font('600'), fontSize: 15, color: colors.onMedia },
  toolRound: { width: 36, height: 36, borderRadius: 18 },
  // The fade fills the dock's top; whatever is first in it (the error, the streak line or the buttons) starts where the
  // fade ends (the streak line DOCK_TUCK sooner: LogDock sets the top padding). The solid starts a point before the fade
  // ends (where the fade is solid already, to the eye), so no seam can show between the two.
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16 },
  dockFade: { position: 'absolute', left: 0, right: 0, top: 0, height: DOCK_FADE },
  dockSolid: { position: 'absolute', left: 0, right: 0, top: DOCK_FADE - 1, bottom: 0 },
  dockError: { ...font('500'), fontSize: 13, color: colors.danger, textAlign: 'center', marginBottom: 8 },
  dockRow: { flexDirection: 'row', gap: 10 },
  pill: { height: 54, borderRadius: buttonShape.radius, ...buttonShape.curve, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  // At large text: the same room inside both buttons' edges, so the words never touch them (the quiet one's shrink to fit).
  pillRoomy: { paddingHorizontal: spacing.md },
  quiet: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong },
  // flexShrink: held to the room inside the button's padding, so at large text it shrinks to fit there (oneLine).
  quietText: { ...font('600'), fontSize: 16, color: colors.text, flexShrink: 1 },
  share: { backgroundColor: colors.brand },
  // Nothing to share yet: quiet grey, as every button that is waiting.
  shareOff: { backgroundColor: colors.surfaceAlt, boxShadow: 'none' },
  shareTextOff: { color: colors.textMuted },
  shareText: { ...font('600'), fontSize: 16, color: colors.brandInk },
  streak: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', gap: 5, marginBottom: 6, minHeight: 28, paddingHorizontal: 12, borderRadius: 14 },
  // Saved: the line sits in a soft green pill for the moment before the page goes.
  streakSaved: { backgroundColor: colors.brandDim },
  streakWords: { flexDirection: 'row', alignItems: 'baseline' },
  streakText: { ...font('600'), fontSize: 14, lineHeight: 19, color: colors.text, padding: 0, margin: 0 },
  streakMore: { ...font('500'), fontSize: 14, lineHeight: 19, color: colors.textMuted },
});

