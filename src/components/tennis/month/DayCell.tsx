import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { TileCover } from '@/components/TileCover';
import { ShadeGradient } from '@/components/ui/ShadeGradient';
import type { MediaCrop } from '@/data/types';
import type { DayLook } from '@/features/players/month/month';
import type { KeyMark } from '@/features/players/month/words';
import { cropLayer } from '@/lib/crop';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font } from '@/theme';
import type { MonthTones } from './tones';

/** A day's circle; on a phone too narrow for seven of them it gives up what the column is short of. */
export const DISC = 46;
/** Where a small photo is cut: people stand with their heads near the top of a tall one, so a tenth of what is lost comes off the top and the rest off the foot. */
export const PHOTO_SPOT = { top: '10%', left: '50%' } as const;
/** The calendar's words grow a little with the phone's Text Size: seven to a row, "Today" has no more room than this. */
const GROW = 1.15;

/** One day of the calendar, worked out (useDays). */
export interface DayView {
  day: string;
  look?: DayLook;
  /** That day's photo, small. */
  photo?: string;
  /** It is a clip's, cut like this: that part of it, so not PHOTO_SPOT's. */
  crop?: MediaCrop;
  /** Something waits for you on it. */
  dot: boolean;
  today: boolean;
  /** Still to come. */
  next: boolean;
  /** Anything at all on it: a tap shows it. Today with nothing on it logs a session instead. */
  full: boolean;
  /** "Nov", over the first day shown and each first of a month. */
  month?: string;
  spoken: string;
}

/**
 * A day: its number, on a mark that says what it was. Solid green is a match won, a grey ring one lost, pale green any
 * other time on court, pale grey the gym; a photo stands in for the mark, with the match's ring round it. Today says
 * so, over a plus while nothing is on it.
 */
export const DayCell = React.memo(function DayCell({ view: v, chosen, tones, tuck, onPick, onToday }: { view: DayView; chosen: boolean; tones: MonthTones; /** How far out the waiting dot sits on a narrow phone, clear of the number (WeekRow). */ tuck: number; onPick: (day: string) => void; /** Today, with nothing on it yet. */ onToday: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  // A photo that would not load: the day as it is without one.
  const [failed, setFailed] = useState<string | null>(null);
  const photo = v.photo && v.photo !== failed ? v.photo : undefined;
  const ring = v.look === 'won' || v.look === 'lost';
  const add = v.today && !v.full;
  const ink = v.next ? tones.next : add ? tones.link : v.look === 'won' ? tones.onWon : v.look === 'court' ? tones.onCourt : colors.text;
  const number = [styles.number, { color: ink }, (ring || v.look === 'court') && styles.strong];
  // A word over the number: the waiting dot goes up in the corner, clear of it (further out on a narrow phone).
  const over = v.today ? 'Today' : v.month;
  const inside = (
    <View style={styles.disc}>
      {chosen ? <View style={[styles.tile, { backgroundColor: tones.tile }]} /> : null}
      {v.look === 'won' ? <View style={[styles.full, { backgroundColor: tones.won }]} />
        : v.look === 'lost' ? <View style={[styles.full, styles.lost, { borderColor: tones.lost }]} />
        : v.look ? <View style={[styles.inner, { backgroundColor: v.look === 'gym' ? (chosen ? tones.gymOn : tones.gym) : chosen ? tones.courtOn : tones.court }]} /> : null}
      {add ? (
        <>
          <Text maxFontSizeMultiplier={GROW} style={[styles.over, styles.today, { color: ink }]}>Today</Text>
          <Ionicons name="add" size={20} color={ink} style={styles.plus} />
        </>
      ) : (
        <>
          {over ? <Text maxFontSizeMultiplier={GROW} style={[styles.over, { color: ink }]}>{over}</Text> : null}
          <Text maxFontSizeMultiplier={GROW} style={over ? [number, styles.under] : number}>{Number(v.day.slice(8))}</Text>
        </>
      )}
      {photo ? (
        <View style={[styles.photo, ring ? [styles.photoInRing, { borderColor: colors.bg }] : null]}>
          <TileCover accessibilityIgnoresInvertColors uri={photo} contentFit="cover" contentPosition={v.crop ? 'center' : PHOTO_SPOT} recyclingKey={photo} cachePolicy="memory-disk" onError={() => setFailed(photo)} style={cropLayer(v.crop, 1)} />
          {v.today ? (
            <>
              <ShadeGradient colors={tones.shade} locations={[0.35, 0.75]} style={StyleSheet.absoluteFill} />
              <Text maxFontSizeMultiplier={1} style={[styles.over, styles.todayOnPhoto, { color: colors.onMedia }]}>Today</Text>
            </>
          ) : null}
        </View>
      ) : null}
      {v.dot ? <View style={[styles.dot, over ? { top: -5 - tuck / 2, right: -3 - tuck } : tuck ? { top: 1 - tuck, right: 1 - tuck } : null, { backgroundColor: tones.won, borderColor: chosen ? tones.tile : colors.bg }]} /> : null}
    </View>
  );
  // A day still to come is only a number: nothing to press, and nothing for a screen reader to stop at.
  if (v.next) return <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden style={styles.cell}>{inside}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={add ? `${v.spoken}. Log a session` : v.spoken}
      accessibilityState={add ? undefined : { selected: chosen }}
      onPress={() => (add ? onToday() : onPick(v.day))}
      style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
    >
      {inside}
    </Pressable>
  );
});

/** A day of another month, in All your days: its place, empty. */
export function NoDay() {
  const styles = useThemedStyles(styleDefinitions);
  return <View style={styles.cell}><View style={styles.disc} /></View>;
}

/** The mark beside a count ("3 won"): the calendar's own, small. */
export function KeyDot({ mark, tones }: { mark: KeyMark; tones: MonthTones }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View
      style={[styles.keyDot, mark === 'won' ? { backgroundColor: tones.won }
        : mark === 'lost' ? { borderWidth: 2, borderColor: tones.lost }
        : mark === 'gym' ? { backgroundColor: tones.gymOn }
        : { backgroundColor: tones.courtDot, borderWidth: 1, borderColor: tones.courtEdge }]}
    />
  );
}

const styleDefinitions = StyleSheet.create({
  // Half the row's 8 points of air above and below each day, so the whole of it answers a finger.
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2.5, paddingVertical: 4 },
  pressed: { opacity: PRESS_DIM },
  disc: { width: '100%', maxWidth: DISC, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  tile: { position: 'absolute', top: -3.43, left: -3.43, right: -3.43, bottom: -3.43, borderRadius: 15, borderCurve: 'continuous' },
  full: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: DISC / 2 },
  lost: { borderWidth: 2 },
  inner: { position: 'absolute', top: 3, left: 3, right: 3, bottom: 3, borderRadius: DISC / 2 },
  number: { ...font('400'), fontSize: 16, lineHeight: 20, letterSpacing: -0.1 },
  strong: { ...font('600') },
  over: { ...font('500'), fontSize: 12, lineHeight: 13, marginTop: -1 },
  today: { marginTop: 0 },
  under: { lineHeight: 17 },
  plus: { marginTop: -1 },
  photo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: DISC / 2, overflow: 'hidden', justifyContent: 'flex-end', alignItems: 'center' },
  // The match's ring shows round it, with a hair of the page between.
  photoInRing: { top: 2.5, left: 2.5, right: 2.5, bottom: 2.5, borderWidth: 1.5 },
  todayOnPhoto: { marginBottom: 5 },
  dot: { position: 'absolute', top: 1, right: 1, width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  keyDot: { width: 10, height: 10, borderRadius: 5 },
});
