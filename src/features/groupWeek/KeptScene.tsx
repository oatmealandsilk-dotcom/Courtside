import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle } from 'react-native-svg';

import { Avatar } from '@/components/ui';
import type { ID } from '@/data/types';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';
import { themes, useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { HopBall, type Hop } from './HopBall';

const ACircle = Animated.createAnimatedComponent(Circle);
const WAIT = 700;
const EVERY = 420;
/** Faces past this many are a number. */
const FACES = 8;

const landings = (n: number) => Math.min(n, FACES) + 1;
export const keptMs = (people: number) => WAIT + landings(people) * EVERY + 1900;

/** Everyone played their days: the ball lands on each of you and their ring closes, then on the streak, which turns over. */
export function KeptScene({ width, height, top, people, streak }: { width: number; height: number; top: number; people: ID[]; streak: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const { theme } = useTheme();
  const { currentUserId, currentUser, users } = useApp();
  const shown = people.slice(0, FACES);
  const lay = useMemo(() => {
    const across = shown.length <= 4 ? Math.max(1, shown.length) : Math.min(4, Math.ceil(shown.length / 2));
    const pitch = Math.min(104, (width - spacing.xl * 2) / across);
    const face = Math.min(64, pitch - 22);
    const rows = Math.ceil(shown.length / across);
    const rowH = face + 54;
    const from = Math.max(top + 120, height * 0.2);
    const at = shown.map((_, i) => {
      const row = Math.floor(i / across);
      const inRow = Math.min(across, shown.length - row * across);
      return { x: width / 2 + ((i % across) - (inRow - 1) / 2) * pitch, y: from + face / 2 + 10 + row * rowH };
    });
    const under = from + rows * rowH;
    const big = Math.min(148, (height - under) * 0.36);
    return { at, pitch, face, big, streakY: under + (height - under) * 0.42 - big / 2 };
  }, [shown.length, width, height, top]); // eslint-disable-line react-hooks/exhaustive-deps
  const hops: Hop[] = [...lay.at.map((p) => ({ x: p.x, y: p.y - lay.face / 2 - 8 })), { x: width / 2 - lay.big * 0.44, y: lay.streakY + lay.big * 0.16 }];
  const turn = WAIT + shown.length * EVERY;
  const person = (id: ID) => (id === currentUserId ? currentUser : users.find((u) => u.id === id));
  return (
    <Animated.View pointerEvents="none" exiting={FadeOut.duration(180)} style={StyleSheet.absoluteFill}>
      <Animated.Text entering={FadeInDown.duration(380).easing(EASE_OUT)} accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={[styles.title, { top: top + spacing.xl }]}>Everyone played{'\n'}their days</Animated.Text>
      {shown.map((id, i) => <Kept key={id} id={id} at={lay.at[i]} face={lay.face} pitch={lay.pitch} wait={WAIT + i * EVERY} delay={i * 50} name={id === currentUserId ? 'You' : person(id)?.name.split(' ')[0] ?? 'A player'} seed={person(id)?.avatarSeed ?? id} uri={person(id)?.avatarUrl} />)}
      <Animated.View entering={FadeIn.delay(300).duration(300)} style={[styles.streak, { top: lay.streakY }]} accessible accessibilityLabel={`${streak} ${streak === 1 ? 'week' : 'weeks'} in a row`}>
        <View style={styles.pair}>
          <Flame size={lay.big * 0.72} color={themes[theme].clay} wait={turn} />
          <Turning from={streak - 1} to={streak} size={lay.big} wait={turn} />
        </View>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.under}>{streak === 1 ? 'The first week everyone played their days' : `weeks in a row${people.length > FACES ? `, all ${people.length} of you` : ''}`}</Text>
      </Animated.View>
      <HopBall hops={hops} wait={WAIT} every={EVERY} from={{ x: -30, y: (lay.at[0]?.y ?? 0) - 130 }} over={58} />
    </Animated.View>
  );
}

function Kept({ at, face, pitch, wait, delay, name, seed, uri }: { id: ID; at: { x: number; y: number }; face: number; pitch: number; wait: number; delay: number; name: string; seed: string; uri?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const fill = useSharedValue(0);
  const dip = useSharedValue(0);
  useEffect(() => {
    fill.value = withDelay(wait, withTiming(1, { duration: 420, easing: EASE_OUT }));
    dip.value = withDelay(wait, withSequence(withTiming(1, { duration: 70, easing: EASE_OUT }), withTiming(0, { duration: 260, easing: Easing.bezier(0.3, 1.8, 0.5, 1) })));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const box = face + 18;
  const r = face / 2 + 6;
  const lap = 2 * Math.PI * r;
  const ring = useAnimatedProps(() => ({ strokeDasharray: [lap * fill.value + 0.01, lap], opacity: fill.value > 0.01 ? 1 : 0 }));
  const down = useAnimatedStyle(() => ({ transform: [{ translateY: dip.value * 7 }, { scale: 1 - dip.value * 0.05 }] }));
  const said = useAnimatedStyle(() => ({ opacity: 0.5 + 0.5 * fill.value }));
  return (
    <Animated.View entering={FadeInDown.delay(delay).duration(420).easing(EASE_OUT)} style={[styles.who, { left: at.x - pitch / 2, top: at.y - box / 2, width: pitch }]}>
      <Animated.View style={[{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }, down]}>
        <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
          <Circle cx={box / 2} cy={box / 2} r={r} fill="none" stroke={colors.border} strokeWidth={4} />
          <ACircle cx={box / 2} cy={box / 2} r={r} fill="none" stroke={colors.brand} strokeWidth={4} strokeLinecap="round" transform={`rotate(-90 ${box / 2} ${box / 2})`} animatedProps={ring} />
        </Svg>
        <Avatar uri={uri} name={name} seed={seed} size={face} />
      </Animated.View>
      <Animated.Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.name, said]}>{name}</Animated.Text>
    </Animated.View>
  );
}

function Flame({ size, color, wait }: { size: number; color: string; wait: number }) {
  const jump = useSharedValue(0);
  useEffect(() => { jump.value = withDelay(wait, withSequence(withTiming(1, { duration: 90 }), withTiming(0, { duration: 420, easing: Easing.bezier(0.3, 2.2, 0.5, 1) }))); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const look = useAnimatedStyle(() => ({ transform: [{ translateY: (size / 2) * 0.18 * jump.value }, { scaleY: 1 - 0.18 * jump.value }, { scaleX: 1 + 0.1 * jump.value }] }));
  return <Animated.View style={look}><Ionicons name="flame" size={size} color={color} /></Animated.View>;
}

/** Last week's number rolls up and this one's comes in under it. */
function Turning({ from, to, size, wait }: { from: number; to: number; size: number; wait: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const roll = useSharedValue(0);
  useEffect(() => { roll.value = withDelay(wait + 60, withTiming(1, { duration: 520, easing: Easing.bezier(0.3, 1.3, 0.5, 1) })); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const high = Math.round(size * 1.08);
  const look = useAnimatedStyle(() => ({ transform: [{ translateY: -high * roll.value }] }));
  const text = [styles.big, { fontSize: size, lineHeight: high, height: high }];
  return (
    <View style={{ height: high, overflow: 'hidden' }}>
      <Animated.View style={look}><Text maxFontSizeMultiplier={1} style={text}>{from}</Text><Text maxFontSizeMultiplier={1} style={text}>{to}</Text></Animated.View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  title: { ...typography.display, position: 'absolute', left: spacing.xl, right: 64, lineHeight: 36, color: colors.text },
  who: { position: 'absolute', alignItems: 'center', gap: 6 },
  name: { ...typography.bodyStrong, color: colors.text },
  streak: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pair: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  big: { ...font('600'), letterSpacing: -5, paddingRight: 6, color: colors.text, fontVariant: ['tabular-nums'] },
  under: { ...typography.body, color: colors.textMuted },
});
