import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

import { Tappable } from '@/components/Tappable';
import type { ID, SessionDetail } from '@/data/types';
import { headSource, pillPieces, resultWord, spokenDuration } from '@/features/activity/format';
import { spokenScore } from '@/features/activity/score';
import { SwipeArea } from '@/features/navigation/swipePress';
import { localDay } from '@/features/practice/stats';
import * as haptics from '@/lib/haptics';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { GlassFill, liquidGlass, useGlassSteady } from '@/components/ui/Glass';
import { BrandWash } from '@/components/ui';
import { colors, font, pageIsDark, withAlpha } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { sheetBox } from './SessionCard';
import { ZoneGlyph } from './ZoneGlyph';

/** Small words over video wear a crisp dark edge (see ReelCaption); white over media is the one exception to the theme's colours. */
const EDGE_SMALL = { textShadowColor: 'rgba(0, 0, 0, 0.7)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1.25 } as const;
const NUDGE_KEY = 'courtside-stats-pill-nudge';
/** Whether the chevron has already said hello today, on this phone. */
let nudgedOn: string | null = null;

/**
 * A clip's session, on one glass pill over the video, under its words:
 * the time, the result (or what it was), heart rate when shared (or the
 * first player when it is not), then "See stats". As room runs out, the
 * heart rate (or player) goes first, then the result; "See stats" never.
 * One tap raises the stats, the clip still playing above them.
 */
export function StatsPill({ session, hidden = [], onPress, scale = 1, active = false }: {
  session: SessionDetail;
  hidden?: ID[];
  onPress?: () => void;
  /** Smaller, for the composer's preview. */
  scale?: number;
  /** The clip is the page on show: once a day the chevron nudges. */
  active?: boolean;
}) {
  const k = scale;
  const { theme } = useTheme(); // and repaint when the theme changes
  // The neutral dark glass, white words: the dark courts, and Clean, whose session box is no longer
  // green (Oct 25, owner: "clean theme is no longer this green for the card"). Clean's other things
  // over a clip (the level pill) are the same neutral frost, as Instagram's chips over video are.
  // Only Clean's: the quiet light box on the other courts (Oct 25) leaves their pill in the court's colour.
  const neutral = pageIsDark() || sheetBox(theme);
  const p = pillPieces(session, hidden);
  const result = resultWord(session);
  // The pill shows a match's score beside the result (pillPieces, migration 91); said here as "6 to 4".
  const spoken = `Session stats: ${[spokenDuration(session.minutes), result?.toLowerCase(), session.kind === 'match' && session.sets?.length ? spokenScore(session.sets) : null, session.maxHr ? `max heart rate ${session.maxHr}${headSource(session) ? ` from ${headSource(session)}` : ''}` : p.third].filter(Boolean).join(', ')}`;
  // The room there is, so pieces drop out whole rather than being cut: heart
  // rate (or the player) first, then the result. The time and "See stats" stay.
  // Each version (all pieces, without the last, without both) is laid out
  // once out of sight; the longest that fits the room is the one shown.
  const [room, setRoom] = useState(0);
  const all = [p.result, p.third].filter((x): x is string => !!x);
  const versions = all.map((_, i) => all.slice(0, all.length - i).join(' · ')).concat('');
  const [widths, setWidths] = useState<Record<number, number>>({});
  const fits = versions.findIndex((_, i) => widths[i] !== undefined && widths[i] <= room);
  const rest = room > 0 && fits >= 0 ? versions[fits] : versions[0];
  const reduced = useReducedMotion();
  const lift = useSharedValue(0);
  useEffect(() => {
    if (!active || reduced || scale !== 1) return undefined;
    const today = localDay(new Date());
    if (nudgedOn === today) return undefined;
    let live = true;
    const t = setTimeout(() => {
      void AsyncStorage.getItem(NUDGE_KEY).catch(() => null).then((was) => {
        if (!live || was === today || nudgedOn === today) return;
        nudgedOn = today;
        void AsyncStorage.setItem(NUDGE_KEY, today).catch(() => undefined);
        const up = withTiming(-3, { duration: 300, easing: Easing.inOut(Easing.quad) });
        const down = withTiming(0, { duration: 300, easing: Easing.inOut(Easing.quad) });
        lift.value = withDelay(0, withSequence(up, down, withTiming(-3, { duration: 300, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 300, easing: Easing.inOut(Easing.quad) })));
      });
    }, 1200);
    return () => { live = false; clearTimeout(t); };
  }, [active, reduced, scale, lift]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ translateX: -lift.value }] }));

  // Lighter and tighter (Oct 4): the time bold, the rest a quieter medium, as the waitlist page sets type.
  // On the solid colour the words need no shadow (it only muddied them); on the dark glass they keep one.
  const text = { ...font('500'), fontSize: 13 * k, letterSpacing: -0.15 * k, color: '#FFFFFF', fontVariant: ['tabular-nums' as const], ...(neutral ? EDGE_SMALL : null) };
  const row = (words: string, still = false) => (
    // Instagram's "Made with Edits" pill (Oct 4): slim, fully round, one line, a hairline before See stats, a small arrow.
    <View style={[styles.row, { height: 30 * k, paddingLeft: 11 * k, paddingRight: 9 * k, gap: 7 * k }]}>
      <ZoneGlyph size={13 * k} color="#FFFFFF" />
      {/* The time and the rest sit together with no gap between them, so the
          first dot has the same space either side as the others ("1h 24m · Won · 171 bpm"). */}
      <View style={[styles.row, still ? styles.keep : styles.shrink]}>
        <Text style={[text, font('700'), { letterSpacing: -0.2 * k }, styles.keep]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{p.time}</Text>
        {words ? <Text style={[text, { color: 'rgba(255, 255, 255, 0.8)' }, still ? styles.keep : styles.shrink]} numberOfLines={1} ellipsizeMode="clip" maxFontSizeMultiplier={1.2}>{`\u00A0· ${words}`}</Text> : null}
      </View>
      <View style={[styles.divider, { height: 14 * k }]} />
      <Text style={[text, font('600'), styles.keep, { fontSize: 12.5 * k }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>See stats</Text>
      {still ? <Ionicons name="chevron-forward" size={12 * k} color="rgba(255, 255, 255, 0.85)" /> : <Reanimated.View style={chevron}><Ionicons name="chevron-forward" size={12 * k} color="rgba(255, 255, 255, 0.85)" style={EDGE_SMALL} /></Reanimated.View>}
    </View>
  );
  const inner = row(rest);
  // The versions, measured where nobody sees or reaches them.
  const rulers = versions.length > 1 ? (
    <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.rulers}>
      {versions.map((v, i) => (
        <View key={v || '-'} style={styles.ruler} onLayout={(e) => { const w = Math.ceil(e.nativeEvent.layout.width + StyleSheet.hairlineWidth * 2); setWidths((was) => (was[i] === w ? was : { ...was, [i]: w })); }}>
          {row(v, true)}
        </View>
      ))}
    </View>
  ) : null;
  const shell = [styles.pill, { borderRadius: 999 }];
  // While the clip's words fade (comments opening, a pinch), the iPhone's blur
  // stands down for a plain fill of the same colour: blur under a fade can go
  // see-through (Oct 17; Oct 22 sweep, item 5). At rest it looks as it always has.
  const steady = useGlassSteady();
  const blurLayer = Platform.OS === 'ios' && steady ? <BlurView pointerEvents="none" intensity={30} tint="dark" style={StyleSheet.absoluteFill} /> : null;
  // The workout card's own colour (Oct 3): the theme's brand with the same wash,
  // so a clip's stats read as the same thing as a stats post. Dark themes and Clean keep the neutral glass.
  const glass = !neutral
    // Frosted glass tinted the theme's colour, its wash faint over it, no shine (Oct 4, owner: option A in the theme's colour).
    ? liquidGlass
      // iOS 26: Apple's glass carrying the theme's colour, the wash faint inside it.
      ? <View style={[shell, styles.tintEdge]}><GlassFill radius={15 * k} tint={colors.brand} strength={0.4} fill={withAlpha(colors.brand, 0.5)} /><View style={[StyleSheet.absoluteFill, styles.faintWash]}><BrandWash radius={15 * k} glow /></View>{inner}</View>
      // One container either way: only its blur layer comes and goes with a fade, so the
      // contents never remount (the chevron's nudge plays through).
      : <View style={[shell, styles.tintEdge, Platform.OS !== 'ios' && styles.webGlass, { backgroundColor: withAlpha(colors.brand, Platform.OS === 'ios' && steady ? 0.4 : Platform.OS === 'web' ? 0.46 : 0.5) }]}>{blurLayer}<View style={[StyleSheet.absoluteFill, styles.faintWash]}><BrandWash radius={15 * k} glow /></View>{inner}</View>
    : <View style={[shell, Platform.OS === 'ios' && steady ? styles.iosFill : styles.flatFill]}>{blurLayer}{inner}</View>;
  const measure = (node: React.ReactNode) => (
    <View style={styles.room} onLayout={(e) => { const w = Math.floor(e.nativeEvent.layout.width); if (w !== room) setRoom(w); }}>{rulers}{node}</View>
  );
  if (!onPress) return measure(<View accessible accessibilityLabel={spoken} style={styles.self}>{glass}</View>);
  return measure(
    // The clip handle keeps its own press (owner, Oct 5: "The handle that pops up on clips and you click it is perfect, don't change that"):
    // it dips on touch-down, even on the Feed's sideways-swiping tab row, without the swipe pages' wait (swipePress).
    <SwipeArea on={false}>
      <Tappable
        onPress={() => { haptics.tap(); onPress(); }}
        scaleTo={0.96}
        hitSlop={8}
        accessibilityLabel={`${spoken}. Opens the stats.`}
        style={styles.self}
      >
        {glass}
      </Tappable>
    </SwipeArea>,
  );
}

const styles = StyleSheet.create({
  room: { width: '100%' },
  rulers: { position: 'absolute', left: 0, right: 0, top: 0, height: 0, opacity: 0, overflow: 'hidden' },
  ruler: { position: 'absolute', left: 0, top: 0, flexDirection: 'row' },
  self: { alignSelf: 'flex-start', maxWidth: '100%' },
  keep: { flexShrink: 0 },
  pill: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255, 255, 255, 0.28)' },
  iosFill: { backgroundColor: 'rgba(18, 22, 20, 0.34)' },
  flatFill: { backgroundColor: 'rgba(18, 22, 20, 0.46)' },
  tintEdge: { borderColor: 'rgba(255, 255, 255, 0.3)' },
  // A neutral dark veil over the theme's tint: calmer colour, still not very see-through (Oct 4).
  calm: { backgroundColor: 'rgba(16, 18, 17, 0.28)' },
  faintWash: { opacity: 0.35 },
  webGlass: { backdropFilter: 'blur(14px) saturate(1.3)', WebkitBackdropFilter: 'blur(14px) saturate(1.3)' } as object,
  row: { flexDirection: 'row', alignItems: 'center' },
  shrink: { flexShrink: 1, minWidth: 0 },
  divider: { width: 1, backgroundColor: 'rgba(255, 255, 255, 0.35)' },
});
