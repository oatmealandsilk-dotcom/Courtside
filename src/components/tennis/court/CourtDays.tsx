import React, { useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import type { SurfacePreference } from '@/data/types';
import type { DayView } from '@/components/tennis/month/DayCell';
import type { Days } from '@/components/tennis/month/useDays';
import { COURT_DAYS, layCourt } from '@/features/players/court/courtLook';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { font } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { Ball } from './Ball';
import { CourtPicture } from './CourtPicture';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
/** Seven to a row: the numbers grow only a little with the phone's Text Size. */
const GROW = 1.15;
/** A match's ball, and any other day's on court. */
const MATCH = 34;
const PLAYED = 24;
/** From the top of the screen (under the clock) to the baseline: the way back, the count, the days' letters. */
export const LEAD = 166;
/** Under the net, where the photo turns into the page. */
const FOOT = 58;

/**
 * Your court with the last four weeks on it: a column for each day of the week, a row for each week, this week nearest
 * the net. A ball for each day on court, bigger for a match; a small ring for a day at the gym; an empty ball where
 * something waits for you. Today with nothing on it holds a plus, and logs a session.
 */
export function CourtDays({ surface, width, inset, title, line, weeks, days, today, chosen, onPick, onToday }: {
  surface: SurfacePreference;
  width: number;
  /** The clock's strip over the photo. */
  inset: number;
  title: string;
  line: string;
  weeks: string[][];
  days: Days;
  today: string;
  chosen: string | null;
  onPick: (day: string) => void;
  onToday: () => void;
}) {
  const photo = COURT_DAYS[surface];
  const lead = inset + LEAD;
  const at = useMemo(() => layCourt(photo, width, lead), [photo, width, lead]);
  const views = useMemo(() => weeks.flat().map((day) => days.view(day, { next: day > today && !days.things.has(day), month: day.endsWith('-01') })), [weeks, days, today]);
  // The balls come down one after another as the page opens; one logged later comes down by itself, at once.
  const opened = useRef(false);
  useEffect(() => { const t = setTimeout(() => { opened.current = true; }, 900); return () => clearTimeout(t); }, []);
  let nth = 0;
  return (
    <View style={{ height: at.top + at.h + FOOT }}>
      <CourtPicture photo={photo} at={at.photo} height={at.top + at.h + FOOT} />
      <View accessible accessibilityRole="header" accessibilityLabel={`${title}. ${line}`} style={[styles.words, { top: inset + 60 }]}>
        <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} adjustsFontSizeToFit style={styles.title}>{title}</Text>
        <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={2} style={styles.line}>{line}</Text>
      </View>
      <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.letters, { left: at.left, width: at.w, top: at.top - 24 }]}>
        {LETTERS.map((l, i) => <Text key={i} maxFontSizeMultiplier={GROW} style={styles.letter}>{l}</Text>)}
      </View>
      <View style={[styles.court, { left: at.left, top: at.top, width: at.w, height: at.h }]}>
        {weeks.map((week, w) => (
          <View key={week[0]} style={styles.week}>
            {views.slice(w * 7, w * 7 + 7).map((v) => <Spot key={v.day} view={v} size={at.cell} chosen={v.day === chosen} order={v.look && v.look !== 'gym' ? nth++ : 0} opened={opened} onPick={onPick} onToday={onToday} />)}
          </View>
        ))}
      </View>
    </View>
  );
}

/** One day's piece of the court. */
const Spot = React.memo(function Spot({ view: v, size, chosen, order, opened, onPick, onToday }: { view: DayView; size: { w: number; h: number }; chosen: boolean; order: number; opened: React.MutableRefObject<boolean>; onPick: (day: string) => void; onToday: () => void }) {
  const add = v.today && !v.full;
  const ball = v.look === 'won' || v.look === 'lost' ? MATCH : v.look === 'court' ? PLAYED : 0;
  const box = { height: size.h };
  const inside = (
    <>
      {chosen ? <View style={[styles.tile, { width: Math.min(size.w - 2, 50) }]} /> : null}
      <View style={{ ...styles.mark, height: Math.min(42, size.h * 0.45) }}>
        {ball ? <Landed order={order} opened={opened}><Ball size={Math.min(ball, size.w * 0.74)} /></Landed>
          : v.look === 'gym' ? <View style={styles.gym} />
          : add ? <View style={styles.empty}><Ionicons name="add" size={17} color="#FFFFFF" /></View>
          : v.dot ? <View style={styles.empty} /> : null}
        {/* Something to answer on a day that has its ball already. */}
        {v.dot && v.look ? <View style={styles.dot} /> : null}
      </View>
      <Text maxFontSizeMultiplier={GROW} numberOfLines={1} style={[styles.number, v.next ? styles.next : v.full || v.today ? null : styles.quiet]}>{v.today ? 'Today' : v.month ? `${v.month} ${Number(v.day.slice(8))}` : Number(v.day.slice(8))}</Text>
    </>
  );
  if (v.next) return <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden style={[styles.spot, box]}>{inside}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={add ? `${v.spoken}. Log a session` : v.spoken}
      accessibilityState={add ? undefined : { selected: chosen }}
      onPress={() => (add ? onToday() : onPick(v.day))}
      style={({ pressed }) => [styles.spot, box, pressed && styles.pressed]}
    >
      {inside}
    </Pressable>
  );
});

/** A ball coming down onto its spot, once. */
function Landed({ order, opened, children }: { order: number; opened: React.MutableRefObject<boolean>; children: React.ReactNode }) {
  const still = useReducedMotion();
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) { p.value = 1; return; }
    p.value = withDelay(opened.current ? 120 : 140 + order * 28, withTiming(1, { duration: 340, easing: Easing.out(Easing.cubic) }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, p.value * 2), transform: [{ translateY: (p.value - 1) * 16 }, { scale: 1.35 - 0.35 * p.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

// On a photo, which is the same in every theme: so its words and marks are too.
const SHADE = { textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 } as const;
const styles = StyleSheet.create({
  words: { position: 'absolute', left: 24, right: 24, alignItems: 'center' },
  title: { ...font('600'), fontSize: 30, lineHeight: 36, letterSpacing: -0.8, color: '#FFFFFF', textAlign: 'center', ...SHADE },
  line: { fontSize: 14, lineHeight: 19, marginTop: 2, color: '#FFFFFF', textAlign: 'center', ...SHADE },
  letters: { position: 'absolute', flexDirection: 'row' },
  letter: { flex: 1, textAlign: 'center', ...font('600'), fontSize: 13, lineHeight: 16, color: '#FFFFFF', ...SHADE },
  court: { position: 'absolute' },
  // A row of its own for each week, its seven days sharing the width: seven widths in one wrapping row came out a hair
  // too wide on an iPhone, which rounds each to its pixels, and every Sunday fell to the next row (Dec 31).
  week: { flexDirection: 'row' },
  spot: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 4 },
  pressed: { opacity: PRESS_DIM },
  tile: { position: 'absolute', top: '11%', bottom: '11%', borderRadius: 14, borderCurve: 'continuous', borderWidth: 2, borderColor: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.22)' },
  mark: { alignItems: 'center', justifyContent: 'center' },
  empty: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderStyle: 'dashed', borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  gym: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: '#FFFFFF' },
  dot: { position: 'absolute', top: 2, right: -6, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: '#D3E33F', backgroundColor: '#FFFFFF' },
  number: { ...font('600'), fontSize: 12, lineHeight: 15, color: '#FFFFFF', fontVariant: ['tabular-nums'], ...SHADE },
  quiet: { opacity: 0.86 },
  next: { opacity: 0.6 },
});
