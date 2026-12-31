import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeIn, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { TextAction } from '@/components/plain/Plain';
import { Avatar } from '@/components/ui';
import type { FeedGroup } from '@/data/types';
import { ASK_MEASURE, AskProgress } from '@/features/onboarding/ask/AskPage';
import type { SetupCount } from '@/features/onboarding/setupCount';
import { DAYS_MAX, daysWords } from '@/features/practiceGroup/practiceGroup';
import { WEB_HOLD, useHold } from '@/features/practiceGroup/useHold';
import { show as showToast } from '@/lib/toast';
import { useGateSpace } from '@/lib/useGateSpace';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';

const ACircle = Animated.createAnimatedComponent(Circle);
/** Your face, the ring round it, and the box both are held by. */
const FACE = 128;
const HOLD = 200;
const RING = FACE / 2 + 20;
const LAP = 2 * Math.PI * RING;
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** "Tuesday and Saturday", "Every day", "4 days a week". */
const daysSaid = (days: number[]) => (days.length === DAYS_MAX ? 'Every day' : days.length > 3 ? `${days.length} days a week` : days.length === 1 ? DAY_NAMES[days[0] - 1] : `${days.slice(0, -1).map((d) => DAY_NAMES[d - 1]).join(', ')} and ${DAY_NAMES[days[days.length - 1] - 1]}`);

const listed = (who: string[]) => (!who.length ? '' : who.length > 3 ? `${who[0]}, ${who[1]} and ${who.length - 2} more` : who.length === 1 ? who[0] : `${who.slice(0, -1).join(', ')} and ${who[who.length - 1]}`);

/** The promise, held: the ring closes round your own face, and a soft warm light spreads from it as it does. */
export function PromisePage({ count, picked, week, group, crew, seenBy, waiting, onPromise, onBack, onDone }: {
  count: SetupCount | null;
  /** The days, 1 to 7. */
  picked: number[];
  week: 'now' | 'next';
  group: FeedGroup;
  /** First names of who it is for. */
  crew: string[];
  /** Who can see the days, by first name; 'friends' for anyone not known to be an adult, whose days only mutual follows see. */
  seenBy: string[] | 'friends';
  /** Nobody else is in the group yet. */
  waiting: boolean;
  /** Saves it: which week it starts in. Throws a sentence. */
  onPromise: () => Promise<'now' | 'next'>;
  onBack: () => void;
  onDone: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const { currentUser } = useApp();
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const [starts, setStarts] = useState(week);
  const days = picked.length;
  const done = useRef(onDone);
  done.current = onDone;
  const { state, burst, short, fill, press, make, handlers } = useHold({
    days,
    onPromise: async () => {
      try { setStarts(await onPromise()); return true; } catch (e) {
        showToast({ title: e instanceof Error ? e.message : 'That didn’t save. Try again.', icon: 'alert-circle-outline' });
        return false;
      }
    },
    onFinished: () => done.current(),
  });
  const made = state === 'made';
  const closed = made || state === 'saving';

  // The light: drawn once, large, and scaled, so its soft edge stays soft.
  const spread = useSharedValue(0);
  useEffect(() => { spread.value = withTiming(made ? 1 : 0, { duration: 900, easing: EASE_OUT }); }, [made, spread]);
  const light = Math.round(Math.min(width, 520) * 2.4);
  const warm = useAnimatedStyle(() => ({ opacity: Math.min(1, fill.value * 4), transform: [{ scale: 0.16 + 0.3 * fill.value + 0.54 * spread.value }] }));
  const ring = useAnimatedProps(() => ({ strokeDasharray: [LAP * fill.value + 0.01, LAP], opacity: fill.value > 0.01 ? 1 : 0 }));
  const top = useAnimatedStyle(() => ({ opacity: 1 - spread.value }));
  const face = useAnimatedStyle(() => ({ transform: [{ scale: press.value + 0.06 * spread.value }] }));
  const glow = `promise-${theme.replace(/[^a-zA-Z0-9]/g, '')}`;

  const names = listed(crew);
  const seen = seenBy === 'friends' ? 'Friends in your group' : listed(seenBy);
  const label = `Hold to promise ${daysWords(days)}`;
  return (
    <View style={styles.root}>
      <Animated.View pointerEvents={closed ? 'none' : 'auto'} style={[styles.bar, { paddingTop: space.header - spacing.sm }, top]}>
        <View style={styles.side}><Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} disabled={closed} onPress={onBack} style={({ pressed }) => [styles.back, pressed && { opacity: PRESS_DIM }]}><Ionicons name="chevron-back" size={24} color={colors.text} /></Pressable></View>
        {count ? <AskProgress count={count} /> : null}
        <View style={styles.side} />
      </Animated.View>
      <View style={styles.words} accessibilityLiveRegion="polite">
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{made ? 'Promised' : daysSaid(picked)}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{made ? (waiting || !seen ? (seenBy === 'friends' ? 'Friends in your group see it when they join.' : 'Your group sees it when they join.') : `${seen} can see it.`) : names ? `Hold to promise ${names}.` : 'Hold to promise your group.'}</Text>
      </View>
      <View style={styles.middle}>
        <Animated.View pointerEvents="none" style={[styles.light, { width: light, height: light, marginLeft: -light / 2, marginTop: -light / 2 }, warm]}>
          <Svg width={light} height={light} viewBox="0 0 100 100">
            <Defs>
              <RadialGradient id={glow} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor={colors.clay} stopOpacity={0.28} />
                <Stop offset="0.4" stopColor={colors.clay} stopOpacity={0.18} />
                <Stop offset="0.68" stopColor={colors.brand} stopOpacity={0.1} />
                <Stop offset="1" stopColor={colors.brand} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx="50" cy="50" r="50" fill={`url(#${glow})`} />
          </Svg>
        </Animated.View>
        {burst ? [0, 1].map((i) => <Wave key={`${burst}-${i}`} wait={i * 140} />) : null}
        <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy: state === 'saving', disabled: made }} accessibilityActions={[{ name: 'activate', label }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate') void make(); }} {...handlers} style={[styles.hold, WEB_HOLD]}>
          <Animated.View pointerEvents="none" style={[styles.hold, face]}>
            <Svg width={HOLD} height={HOLD} style={StyleSheet.absoluteFill}>
              <Circle cx={HOLD / 2} cy={HOLD / 2} r={RING} fill="none" stroke={colors.border} strokeWidth={7} />
              <ACircle cx={HOLD / 2} cy={HOLD / 2} r={RING} fill="none" stroke={colors.brand} strokeWidth={7} strokeLinecap="round" transform={`rotate(-90 ${HOLD / 2} ${HOLD / 2})`} animatedProps={ring} />
            </Svg>
            <Avatar uri={currentUser?.avatarUrl} name={currentUser?.name ?? 'You'} seed={currentUser?.avatarSeed ?? 'you'} size={FACE} />
          </Animated.View>
        </Pressable>
      </View>
      <View style={[styles.foot, { paddingBottom: space.bottom }]}>
        <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={styles.hint}>
          {made ? (starts === 'now' ? 'This week counts' : 'It starts Monday') : state === 'saving' ? 'Saving…' : state === 'holding' ? 'Keep holding…' : ''}
        </Text>
        {short && state === 'idle' ? <Animated.View entering={FadeIn.duration(180)}><TextAction small tone="muted" label="Can’t hold? Promise with a tap" onPress={() => { void make(); }} /></Animated.View> : null}
      </View>
    </View>
  );
}

/** One thin ring leaving the face as the promise is made. */
function Wave({ wait }: { wait: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const go = useSharedValue(0);
  useEffect(() => { go.value = withDelay(wait, withTiming(1, { duration: 850, easing: EASE_OUT })); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const look = useAnimatedStyle(() => ({ opacity: go.value ? 0.7 * (1 - go.value) : 0, transform: [{ scale: 1 + go.value * 1.6 }] }));
  return <Animated.View pointerEvents="none" style={[styles.wave, look]} />;
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  bar: { flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl },
  side: { width: 44, height: 40, justifyContent: 'center' },
  back: { width: 44, height: 40, marginLeft: -9, justifyContent: 'center' },
  words: { width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
  title: { ...typography.display, fontSize: 28, lineHeight: 34, color: colors.text, textAlign: 'center' },
  lead: { ...typography.body, fontSize: 16, lineHeight: 23, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hold: { width: HOLD, height: HOLD, borderRadius: HOLD / 2, alignItems: 'center', justifyContent: 'center' },
  foot: { minHeight: 120, alignItems: 'center', gap: spacing.sm },
  light: { position: 'absolute', left: '50%', top: '50%' },
  wave: { position: 'absolute', width: RING * 2, height: RING * 2, borderRadius: RING, borderWidth: 2.5, borderColor: colors.brand },
  hint: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
});
