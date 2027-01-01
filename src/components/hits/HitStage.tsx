import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { FaceLink } from '@/components/FaceLink';
import { Avatar } from '@/components/ui';
import type { SurfacePreference, User } from '@/data/types';
import { OPEN_COURTS } from '@/features/dayOne/court/openCourts';
import type { Seat } from '@/features/hits/seats';
import { TextScale, font } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';

/*
 * A hit as the court it is on, seen from above, with who is playing standing on it and your spot open (Dec 31, owner:
 * "Make things intuitive and make ppl want to, don't make stuff look like a spreadsheet"). The same photos the first day
 * uses, and the same faces and open spots as Schedule a hit's court (HitCourt). The kind of court, never that very one.
 */

// On a photo, which is the same in every theme: so what lies on it is too.
export const STAGE_INK = '#0F1419';
const SIZES = [84, 84, 68, 56, 46] as const;

/** One place on the court: a face with a first name, someone's without one, or an open spot ("You?" for the one that is yours). */
function Place({ seat, size, x, y, still = false }: { seat: Seat; size: number; x: number; y: number; /** Only a picture: no way to a profile. */ still?: boolean }) {
  // Whoever takes a spot lands on it: you, the moment you say I'm in.
  const kind = seat.user ? 'user' : seat.kind;
  const pop = useSharedValue(1);
  const was = React.useRef(kind);
  useEffect(() => {
    if (was.current === kind) return;
    was.current = kind;
    pop.value = 0.6;
    pop.value = withSpring(1, { damping: 11, stiffness: 190, mass: 0.8 });
  }, [kind, pop]);
  const scale = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const round = { width: size, height: size, borderRadius: size / 2 };
  const words = seat.user ? seat.name : null;
  const face = seat.user ? <Avatar name={seat.user.name} seed={seat.user.avatarSeed} uri={seat.user.avatarUrl} size={size - 6} /> : null;
  return (
    <View pointerEvents="box-none" style={[styles.place, { left: x - 60, top: y - size / 2 }]}>
      <Animated.View style={scale}>
        {seat.user ? (
          <View style={[styles.face, round]}>{still || seat.mine ? face : <FaceLink userId={seat.user.id} name={seat.user.name}>{face}</FaceLink>}</View>
        ) : seat.kind === 'taken' ? (
          <View accessible accessibilityLabel="A player who’s in" style={[styles.face, round]}><Ionicons name="person" size={size * 0.42} color={STAGE_INK} /></View>
        ) : (
          <View accessible accessibilityLabel={seat.mine ? 'Your spot is open' : 'Open spot'}>
            {seat.mine ? <View style={[styles.halo, { left: -11, top: -11, width: size + 22, height: size + 22, borderRadius: size }]} /> : null}
            <View style={[styles.open, round]}>{seat.mine ? <Text maxFontSizeMultiplier={1} style={[styles.you, size < 60 && styles.youSmall]}>You?</Text> : null}</View>
          </View>
        )}
      </Animated.View>
      {words ? <View style={styles.tag}><Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={styles.tagText}>{words}</Text></View> : null}
    </View>
  );
}

/** The whole court, upright, filling a page `width` wide down to `foot`; its far line no higher than `top`. */
export function HitStage({ surface, width, height, top, foot, far, near, still, aside = 0 }: { surface: SurfacePreference; width: number; height: number; top: number; foot: number; far: Seat[]; near: Seat[]; still?: boolean; /** Kept clear at the right for a sideline: the court stands in what is left. */ aside?: number }) {
  const { source, shape, court } = OPEN_COURTS[surface];
  // The net halfway down what shows, whatever the screen: so there is always as much of your side as of theirs. As large as
  // it takes for its lines to reach from `top` to `foot`, and never short of an edge.
  const net = (top + foot) / 2;
  const middle = (court.left + court.right) / 2;
  const cx = (width - aside) / 2;
  const tall = Math.max(cx / middle / shape, (width - cx) / (1 - middle) / shape, (foot - top) / (court.foot - court.top), net / court.net, (height - net) / (1 - court.net));
  const photo = { left: cx - middle * tall * shape, top: net - court.net * tall, width: tall * shape, height: tall };
  const most = Math.max(far.length, near.length, 1);
  // Two to a side side by side; a short court (a small phone) has smaller faces, so nobody stands on the net.
  const size = Math.min(SIZES[Math.min(most, SIZES.length - 1)], Math.max(44, (foot - top) * 0.19));
  const step = Math.min(size + (most > 2 ? 10 : 40), (width - aside - 24 - size) / Math.max(1, most - 1));
  const row = (seats: Seat[], y: number) => seats.map((seat, i) => <Place key={i} seat={seat} size={size} x={cx + (i - (seats.length - 1) / 2) * step} y={y} still={still} />);
  // Clear of the net with the name under them, and of the panel.
  const farY = Math.min(net - size / 2 - 34, Math.max(top + size / 2 + 6, net - (net - top) * 0.62));
  const nearY = Math.min(foot - size / 2 - 34, net + (foot - net) * 0.55);
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <Image source={source} contentFit="fill" transition={200} accessible={false} style={{ position: 'absolute', ...photo }} />
      {row(far, farY)}
      {row(near, nearY)}
    </View>
  );
}

/** The court lying on its side, for a card: one player at each end. */
export function HitStageWide({ surface, width, height, left, right }: { surface: SurfacePreference; width: number; height: number; left?: Seat; right?: Seat }) {
  const { source, shape, court } = OPEN_COURTS[surface];
  // Turned a quarter to the left: the photo's height runs across the card. Big enough that the whole court shows with a
  // little ground past each end, and never short of the card's edges.
  const middle = (court.left + court.right) / 2;
  const long = Math.max(width * 0.86 / (court.foot - court.top), width / 2 / Math.min(court.net, 1 - court.net), height / 2 / Math.min(middle, 1 - middle) / shape);
  const deep = long * shape;
  // Turned about its own middle, then moved so the net is in the card's middle, and the court's own middle too.
  const x = width / 2 + (0.5 - court.net) * long;
  const y = height / 2 - (0.5 - middle) * deep;
  const size = 62;
  const end = Math.min(width * 0.27, 150);
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <Image source={source} contentFit="fill" transition={200} accessible={false} style={{ position: 'absolute', width: deep, height: long, left: x - deep / 2, top: y - long / 2, transform: [{ rotate: '-90deg' }] }} />
      {left ? <Place seat={left} size={size} x={width / 2 - end} y={height / 2 - 8} still /> : null}
      {right ? <Place seat={right} size={size} x={width / 2 + end} y={height / 2 - 8} still /> : null}
    </View>
  );
}

/** A white round button on the court: back, the next hit, the one before. */
export function StageButton({ icon, label, onPress, style }: { icon: 'close' | 'chevron-back' | 'chevron-forward'; label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={({ pressed }) => [styles.button, style, pressed && { opacity: PRESS_DIM }]}>
      <Ionicons name={icon} size={21} color={STAGE_INK} />
    </Pressable>
  );
}

/** You, on a court: your own face. */
export const youSeat = (me: User | null | undefined): Seat => (me ? { user: me, name: 'You', mine: true } : { kind: 'open', mine: true });

const styles = StyleSheet.create({
  place: { position: 'absolute', width: 120, alignItems: 'center' },
  face: { backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  open: { borderWidth: 2.5, borderStyle: 'dashed', borderColor: '#FFFFFF', backgroundColor: 'rgba(15,20,25,0.22)', alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.18)' },
  you: { ...font('700'), fontSize: 16, letterSpacing: -0.2, color: '#FFFFFF' },
  youSmall: { fontSize: 13 },
  tag: { marginTop: 6, maxWidth: 116, borderRadius: corner(9), backgroundColor: '#FFFFFF', paddingHorizontal: 9, paddingVertical: 4 },
  tagText: { ...font('600'), fontSize: 13, lineHeight: 17, letterSpacing: -0.1, color: STAGE_INK },
  button: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
});
