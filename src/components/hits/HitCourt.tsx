import { Image } from 'expo-image';
import React, { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui';
import type { FoldTrack } from '@/components/ui/Fold';
import type { HitRequest, SurfacePreference, User } from '@/data/types';
import { MAX_SPOTS } from '@/features/hits/audience';
import { useLoadedSurface } from '@/features/players/courts';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { TextScale, colors, font, spacing } from '@/theme';
import { corner } from '@/theme/look';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';

/*
 * The court on top of Schedule a hit and Edit your hit ("The court is the form", Dec 30: Robert's pick of three, after
 * "This page could use rework"; pictures: /mnt/project-files/hits/schedule-rework). You stand on it, and every player the hit
 * needs is a spot on it: an open one invites, a filled one is who you asked. So Players needed and Invite are the picture
 * itself, not two more lines. It shows the kind of court, never that very court, so nothing on it says it is.
 */

type Kind = Exclude<SurfacePreference, 'indoor'>;
/** Which court photo stands for a surface as the map writes it ("clay", "artificial_turf"…): hard unless it says otherwise. */
const photoFor = (surface?: string): Kind => (/clay/i.test(surface ?? '') ? 'clay' : /grass|turf/i.test(surface ?? '') ? 'grass' : 'hard');
/** Each is 390 by 480 with its net in the middle; `x`: where the middle of the court is across it. */
const COURTS: Record<Kind, { source: ImageSourcePropType; x: number; /** The photo's own color, under it until it is in: the sheet came up white, its words on nothing. */ ground: string }> = {
  hard: { source: require('../../../assets/courts/stage/hard.webp'), x: 0.4625, ground: '#325755' },
  clay: { source: require('../../../assets/courts/stage/clay.webp'), x: 0.342, ground: '#B46926' },
  grass: { source: require('../../../assets/courts/stage/grass.webp'), x: 0.4625, ground: '#527A5B' },
};
const PHOTO_SHAPE = 480 / 390;

/** The court nearly everyone's sheet opens with, read ahead while the Create box is up (unseen, no touch). */
export function CourtAhead() {
  return <Image source={COURTS.hard.source} accessible={false} pointerEvents="none" style={AHEAD} />;
}
const AHEAD = { position: 'absolute', width: 390, height: 480, opacity: 0 } as const;

/** The least that stays of the photo while a line under it is open: the close and the grabber, and a strip of the net. */
const SHORT = 92;
/** The page's rounded top edge, over the photo's foot. */
const LIP = 22;
/** How long it takes to make room for the keyboard or come back: the lines' own time (LINE_MS in HitForm1). */
const MOVE_MS = 300;

/**
 * How tall the court is: all the room the sheet has over `below` (the lines at rest and the button), so everything is in
 * view at once. A line that opens takes its room from the court, and only as much as it needs (`tracks`): read off the folds
 * themselves, so the two are one movement, and what lies under the line never moves (Jan 1, owner: "The animations ...
 * clicking within the schedule hit all have to be optimized way more"; before, the court shut to a strip on a clock of its
 * own, so the lines were pulled up and then pushed down again). `keys`: the keyboard is up, and it goes down to the strip.
 * `giving`: about how much the open line takes (0 with none).
 */
export function useCourtRoom(below: number, tracks: FoldTrack[], giving: number, keys = false) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // On a computer the sheet is a box in the middle (DragSheet.web).
  const box = isDesktopBrowser() && width >= 700;
  const sheetW = box ? Math.min(520, width - 48) : width;
  const sheetH = box ? Math.min(height * 0.78, 680) : height - insets.top - 20 - insets.bottom;
  const tall = Math.round(Math.min(sheetW * PHOTO_SHAPE * 1.12, Math.max(170, sheetH - below)));
  const rest = useSharedValue(tall);
  const shut = useSharedValue(keys ? 1 : 0);
  useEffect(() => { rest.value = withTiming(tall, { duration: MOVE_MS, easing: EASE_OUT }); }, [tall, rest]);
  useEffect(() => { shut.value = withTiming(keys ? 1 : 0, { duration: MOVE_MS, easing: EASE_OUT }); }, [keys, shut]);
  // The photo covers it: a little wider than the sheet where the room is taller than it.
  const photoW = Math.max(sheetW, (tall + 4) / PHOTO_SHAPE);
  return { tracks, rest, shut, tall, width: sheetW, photoW, left: keys ? SHORT : tall - giving };
}

/**
 * How tall the court is this very frame. Worked out inside each look that needs it, never kept in a value of its own
 * (useDerivedValue): a browser then held the lines' own folds back a frame, and the page shook as one shut and another opened.
 */
function courtNow(tracks: FoldTrack[], rest: SharedValue<number>, shut: SharedValue<number>) {
  'worklet';
  let taken = 0;
  // (Held to 0 and 1: a browser's first frame can be from just before the move began, and steps it the wrong way.)
  for (const t of tracks) taken += Math.min(1, Math.max(0, t.progress.value)) * Math.max(0, t.height.value);
  const open = Math.max(SHORT, rest.value - taken);
  return open + (SHORT - open) * shut.value;
}

/** Who is where: the far side takes the odd one, you are always on the near side, first. */
function seatsFor(players: number, room: { tall: number; width: number; photoW: number }, centre: number) {
  const { tall, width, photoW } = room;
  // The smallest phones: no room for names, only faces.
  const tight = tall < 250;
  const far = Math.ceil(players / 2);
  const most = far;
  const size = Math.min(tight ? 44 : tall < 330 ? 48 : 64, most > 3 ? 48 : most > 2 ? 54 : 64, width < 360 && most > 3 ? 42 : 64);
  const photo = photoW * PHOTO_SHAPE;
  const net = netAt(tall);
  // As deep as the court goes, with room for a name under the near side and nothing under the close button.
  const deep = Math.min(photo * 0.26, tall - LIP - (tight ? 8 : 38) - size / 2 - net, net - 14 - size / 2);
  const row = (n: number, y: number) => {
    // Clear of the close button, when they stand as high as it.
    const left = y - size / 2 < 62 ? 62 : 12;
    // Side by side on their half of the court; more than two close up, wider than the lines if they must be.
    const step = n > 2 ? size + (width < 360 ? 7 : 12) : size + 26;
    const half = ((n - 1) * step + size) / 2;
    const mid = Math.min(width - 72 - half, Math.max(half + left, centre));
    return Array.from({ length: n }, (_, i) => ({ x: mid + (i - (n - 1) / 2) * step, y }));
  };
  const near = row(players - far, net + deep);
  return { size, net, places: [...near, ...row(far, net - deep)], near: near.length, tight };
}
const netAt = (tall: number) => 12 + (tall - LIP) / 2;

/**
 * The header of the sheet. `asked`: who is on the court with you, in order; the rest of `spots` are open. With `onSpot`, a
 * spot is a button (the invite list); without it (Edit your hit) they only show. `up`: the hit went up, so the open spots
 * stop asking and a ball goes over the net. `locked`: it is being posted as it stood, so nothing on it changes now.
 */
export function HitCourt({ title, place, me, asked: players0, texted, unnamed = 0, saved = 0, spots, fewest = 1, onSpots, onSpot, room, up = false, locked = false, onClose }: {
  /** For a screen reader ("Schedule a hit"): the photo stands where a title would. */
  title: string;
  place?: HitRequest['place'] | null; me?: User | null; asked: Face[];
  /** People who aren't on CourtSide, who get your text once it is up: after everyone asked here. */
  texted?: Face[];
  /** Edit your hit: who is in but can't be named here (blocked, or not shown to you), and spots kept for someone invited. */
  unnamed?: number; saved?: number;
  spots: number; fewest?: number; onSpots: (n: number) => void; onSpot?: () => void;
  room: ReturnType<typeof useCourtRoom>; up?: boolean; locked?: boolean; onClose: () => void;
}) {
  const asked: Face[] = texted?.length ? [...players0, ...texted] : players0;
  const kind = photoFor(useLoadedSurface(place?.flexible ? undefined : place?.id));
  const court = COURTS[kind];
  const { tracks, rest, shut, tall, width, photoW, left } = room;
  const photoH = photoW * PHOTO_SHAPE;
  const { size, net, places, near, tight } = useMemo(() => seatsFor(spots + 1, { tall, width, photoW }, court.x * photoW - (photoW - width) / 2), [spots, tall, width, photoW, court]);
  // The other spots, the far side first: whoever you ask first is across the net, not beside you.
  const others = [...places.slice(near), ...places.slice(1, near)];
  const over = asked.length - others.length;
  // The shortest court both sides still stand on whole. Shorter, they fade out first (and come back last), never squeezed.
  const whole = Math.min(tall, 2 * (net - Math.min(...places.map((p) => p.y)) + size / 2) + LIP + (tight ? 0 : 16));
  const small = left < whole;
  // Not only out of sight: a keyboard on the website reaches what a finger can't.
  const off = small || up || locked;
  const frame = useAnimatedStyle(() => ({ height: courtNow(tracks, rest, shut) }));
  // The net stays in the middle of what shows, and the players stand where they stood on the court.
  const middle = netAt(tall);
  const photo = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(courtNow(tracks, rest, shut), [SHORT, tall], [SHORT / 2 + 4, middle]) - photoH / 2 }] }));
  const players = useAnimatedStyle(() => ({
    opacity: interpolate(courtNow(tracks, rest, shut), [whole - 90, whole], [0, 1], 'clamp'),
    transform: [{ translateY: interpolate(courtNow(tracks, rest, shut), [SHORT, tall], [SHORT / 2 + 4, middle]) - middle }],
  }));
  return (
    <Animated.View style={[styles.frame, frame]}>
      <View accessible accessibilityRole="header" accessibilityLabel={title} style={StyleSheet.absoluteFill}>
        <Animated.View style={[{ width: photoW, height: photoH, marginLeft: (width - photoW) / 2 }, photo]}>
          <Image source={court.source} contentFit="cover" transition={160} style={[StyleSheet.absoluteFill, { backgroundColor: court.ground }]} />
        </Animated.View>
      </View>
      <Animated.View pointerEvents={off ? 'none' : 'box-none'} aria-hidden={small} accessibilityElementsHidden={small} importantForAccessibility={small ? 'no-hide-descendants' : 'auto'} style={[StyleSheet.absoluteFill, players]}>
        {me ? <Spot at={places[0]} size={size} user={me} mine say="You" /> : null}
        {others.map((at, i) => {
          const user = asked[i];
          const extra = over > 0 && i === others.length - 1 ? over : 0;
          const after = i - asked.length;
          const taken = !user && after < unnamed;
          const kept = !user && !taken && after < unnamed + saved;
          const say = user ? `${user.name}${onSpot ? (texted?.includes(user) ? ', gets your text' : up ? ', invited' : ', will be invited') : ', in'}${extra ? `, and ${extra} more` : ''}`
            : taken ? 'A player who’s in' : kept ? 'Spot saved for an invited player' : onSpot && !up ? 'Open spot. Invite a player' : 'Open spot';
          const words = tight ? (extra ? `+${extra}` : undefined) : user ? `${user.name.split(' ')[0]}${extra ? ` +${extra}` : ''}` : kept ? 'Saved' : after === 0 && onSpot && !up ? 'Invite' : undefined;
          return <Spot key={i} at={at} size={size} user={user} taken={taken} words={words} over={tight} say={say} onPress={onSpot} off={off} plus={!!onSpot && !up} />;
        })}
        {/* The smallest phones have no room between you for a ball to cross. */}
        {up ? (tight ? null : <Ball from={places[0]} to={others[0]} size={size} />) : (
          <View style={[styles.count, { top: net - 59 }]}>
            <Step label="One more player" icon="add" off={spots >= MAX_SPOTS} locked={off} onPress={() => onSpots(spots + 1)} />
            <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${spots} ${spots === 1 ? 'player' : 'players'} needed`} style={styles.countWords}>
              <Text maxFontSizeMultiplier={1} style={styles.countValue}>{spots}</Text>
              <Text maxFontSizeMultiplier={1} style={styles.countLine}>needed</Text>
            </View>
            <Step label="One fewer player" icon="remove" off={spots <= fewest} locked={off} onPress={() => onSpots(spots - 1)} />
          </View>
        )}
      </Animated.View>
      <View pointerEvents="none" style={[styles.lip, { backgroundColor: colors.bg }]} />
      <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={onClose} style={({ pressed }) => [styles.close, pressed && styles.dim]}>
        <Ionicons name="close" size={22} color={INK} />
      </Pressable>
    </Animated.View>
  );
}

function Step({ label, icon, off, locked, onPress }: { label: string; icon: 'add' | 'remove'; off: boolean; /** Not now, though it looks the same. */ locked: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off || locked }} disabled={off || locked} onPress={onPress} style={({ pressed }) => [styles.step, pressed && styles.dim]}>
      <Ionicons name={icon} size={20} color={off ? OFF : INK} />
    </Pressable>
  );
}

/** One player's place: a face, or an open spot. It glides to its new place as players are added, taken away or the game changes. */
type Face = Pick<User, 'id' | 'name' | 'avatarSeed' | 'avatarUrl'>;

function Spot({ at, size, user, mine = false, taken = false, words, over = false, say, plus = false, off = false, onPress }: {
  at: { x: number; y: number }; size: number; user?: Face; /** You. */ mine?: boolean; /** Someone's, without a face or a name. */ taken?: boolean;
  /** Under it, or over its foot where there is no room (`over`). */
  words?: string; over?: boolean; /** For a screen reader. */ say: string; plus?: boolean; off?: boolean; onPress?: () => void;
}) {
  const x = useSharedValue(at.x);
  const y = useSharedValue(at.y);
  const s = useSharedValue(size);
  const shown = useSharedValue(mine ? 1 : 0);
  useEffect(() => {
    const t = { duration: MOVE_MS, easing: EASE_OUT };
    x.value = withTiming(at.x, t); y.value = withTiming(at.y, t); s.value = withTiming(size, t);
  }, [at.x, at.y, size, x, y, s]);
  useEffect(() => { shown.value = withTiming(1, { duration: 220, easing: EASE_OUT }); }, [shown]);
  const box = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateX: x.value - BASE / 2 }, { translateY: y.value - BASE / 2 }] }));
  const disc = useAnimatedStyle(() => ({ transform: [{ scale: s.value / BASE }] }));
  const tag = useAnimatedStyle(() => ({ transform: [{ translateY: (s.value - BASE) / 2 }] }));
  const inside = (
    <>
      <Animated.View style={[styles.disc, disc]}>
        {user ? (
          <View style={styles.face}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={BASE} grey /></View>
        ) : taken ? <View style={[styles.open, styles.taken]}><Ionicons name="person" size={26} color={INK} /></View> : <View style={styles.open}>{plus ? <Ionicons name="add" size={28} color="#FFFFFF" /> : null}</View>}
      </Animated.View>
      {words ? (
        <Animated.View style={[styles.tagRow, over && styles.tagOver, tag]}>
          <View style={[styles.tag, { maxWidth: size + 22 }]}><Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.tagText, size < 50 && styles.tagSmall]}>{words}</Text></View>
        </Animated.View>
      ) : null}
    </>
  );
  return (
    <Animated.View style={[styles.spot, box]}>
      {onPress && !mine ? (
        <Pressable accessibilityRole="button" accessibilityLabel={say} accessibilityState={{ disabled: off }} disabled={off} accessibilityHint={user && !off ? 'Opens the list to change who you invite' : undefined}
          onPress={onPress} style={({ pressed }) => pressed && styles.dim}>{inside}</Pressable>
      ) : <View accessible accessibilityLabel={say}>{inside}</View>}
    </Animated.View>
  );
}

/** The hit went up: one ball goes from you over the net and comes down across from you. */
function Ball({ from, to, size }: { from: { x: number; y: number }; to: { x: number; y: number }; size: number }) {
  const t: SharedValue<number> = useSharedValue(0);
  useEffect(() => { t.value = withDelay(120, withTiming(1, { duration: 760, easing: Easing.inOut(Easing.quad) })); }, [t]);
  const reach = size / 2 + 14;
  const ball = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.06], [0, 1], 'clamp'),
    transform: [
      { translateX: interpolate(t.value, [0, 1], [from.x + 10, to.x + 6]) - 8 },
      { translateY: interpolate(t.value, [0, 1], [from.y - reach, to.y + reach + 28]) - 8 },
      // Higher over the net is nearer to whoever looks from above.
      { scale: 1 + Math.sin(t.value * Math.PI) * 0.7 },
    ],
  }));
  return <Animated.View pointerEvents="none" style={[styles.ball, ball]} />;
}

/** A face is drawn at this size and scaled to its row's, so it can grow and shrink without being drawn again. */
const BASE = 64;
// On a photo, which is the same in every theme: so its controls are too.
const INK = '#0F1419';
const OFF = '#B4BBC0';
const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  dim: { opacity: PRESS_DIM },
  lip: { position: 'absolute', left: 0, right: 0, bottom: -1, height: LIP + 1, borderTopLeftRadius: corner(LIP), borderTopRightRadius: corner(LIP) },
  close: { position: 'absolute', left: spacing.lg, top: 18, width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  spot: { position: 'absolute', left: 0, top: 0, width: BASE },
  disc: { width: BASE, height: BASE },
  face: { position: 'absolute', left: -3, top: -3, borderRadius: BASE, borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: '#FFFFFF' },
  open: { width: BASE, height: BASE, borderRadius: BASE / 2, borderWidth: 2, borderStyle: 'dashed', borderColor: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  taken: { borderStyle: 'solid', backgroundColor: '#FFFFFF' },
  tagOver: { top: BASE - 12 },
  tagRow: { position: 'absolute', top: BASE + 7, left: -20, right: -20, alignItems: 'center' },
  tag: { borderRadius: corner(9), backgroundColor: '#FFFFFF', paddingHorizontal: 8, paddingVertical: 3 },
  tagText: { ...font('600'), fontSize: 13, lineHeight: 17, letterSpacing: -0.1, color: INK },
  tagSmall: { fontSize: 12, lineHeight: 15 },
  count: { position: 'absolute', right: 10, width: 52, height: 118, borderRadius: corner(26), backgroundColor: '#FFFFFF', alignItems: 'center' },
  step: { width: 52, height: 41, alignItems: 'center', justifyContent: 'center' },
  countWords: { height: 36, alignItems: 'center', justifyContent: 'center' },
  countValue: { ...font('700'), fontSize: 18, lineHeight: 21, color: INK, fontVariant: ['tabular-nums'] },
  countLine: { ...font('500'), fontSize: 12, lineHeight: 14, letterSpacing: -0.2, color: '#536471' },
  ball: { position: 'absolute', left: 0, top: 0, width: 16, height: 16, borderRadius: 8, backgroundColor: '#D9E64A' },
});
