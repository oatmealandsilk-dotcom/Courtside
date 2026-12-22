import { PRESS_DIM } from '@/theme/press';
import React, { useCallback, useContext, useRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Reanimated, { runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { Wash } from '@/components/Wash';
import { PAGE_WASH, PageWashContext } from '@/components/ui/pageWash';
import { useFloatTop } from '@/features/topBar/topFade';
import { TextScale, oneLine } from '@/theme/textScale';
import { compactNumber } from '@/lib/format';
import type { useTabUnderline } from '@/features/navigation/useTabUnderline';
import { PROFILE_POLISH } from '@/features/profile/profilePolish';

/**
 * Which look the row of sections on a profile wears (All · Activity · Clips · Tagged, above the grid).
 * Oct 25, owner, circling the row on his own profile: "This part could look better idk how but it can".
 *
 *   'now'  today's row, unchanged: equal tabs, the count beside each word (the picked one's in the
 *          accent colour), a 3 pt accent line the full width of the tab.
 *   'A'    tighter: a shorter row, the counts quiet beside the word (never coloured), a short 3 pt
 *          accent line centred under the picked tab on the thin full-width line.
 *   'B'    stacked: the word with its count small and quiet under it, the picked word bold, and a
 *          3 pt line in the text colour (no accent), the way Instagram marks its tabs.
 *   'C'    segmented: one quiet track with the picked section raised on a plain card that slides,
 *          the way Apple's own section switches look; counts faint beside the word. No line.
 *
 * 'now' keeps the code that was there before, so nothing changes until this is switched.
 */
export type ProfileTabsLook = 'now' | 'A' | 'B' | 'C';
export const PROFILE_TABS_LOOK: ProfileTabsLook = 'A';

type Tab = { key: string; label: string; count: number };

type Props = {
  look: Exclude<ProfileTabsLook, 'now'>;
  tabs: readonly Tab[];
  /** The posts are still coming, or could not be read: a 0 is not known yet, so it is left blank. A number already here stays. */
  waiting?: boolean;
  selected: string;
  onPress: (key: string) => void;
  /** One tab's width, as measured by the row (0 until it is laid out). */
  tabWidth: number;
  onTabWidth: (width: number) => void;
  /** The line's glide (useTabUnderline().style) on the live page; left out for a still copy. */
  underlineStyle?: ReturnType<typeof useTabUnderline>['style'];
  /**
   * Your own Profile, live, under the floating top (topFade '7b'): scrolled up to the round buttons, the row stays just
   * under them instead of running on under them, where they covered Clips and Tagged (owner's screenshot, Dec 17).
   */
  pin?: boolean;
};

const SHORT_LINE = 28;
/** The row's air above it (row.marginTop), so where the row starts is known from the mark laid just before it. */
const ROW_TOP = 16;
/** Pinned: this far under the round buttons' foot. */
const PIN_BELOW = spacing.xs;
/** The page colour behind the pinned row comes in over the last stretch of scroll before it pins, never all at once. */
const BAND_IN = 40;
const WEB = Platform.OS === 'web';

export function ProfileTabRow({ look, tabs, waiting = false, selected, onPress, tabWidth, onTabWidth, underlineStyle, pin = false }: Props) {
  const styles = useThemedStyles(styleDefinitions);
  // Pinned under the floating top's round buttons (`pin`): on a phone carried down by the page's own scroll on the
  // animation thread, in a browser by sticky positioning. Behind it, from the top of the screen down, the page's colour
  // (and in a browser the page's wash, which stays put there), so nothing scrolling under it shows above or around it.
  const float = useFloatTop();
  const pinOn = pin && !!float && look !== 'C';
  const none = useSharedValue(0);
  const scrollY = float ? float.y : none;
  const line = float ? float.under + PIN_BELOW : 0;
  const room = float ? float.room : 0;
  // Where the row starts in the page, from the mark laid just before it (the row itself moves; the mark never does).
  // A phone hears it from the mark's own layout, which follows anything above it growing; a browser only tells a
  // view's layout when its size changes, so there the mark is measured where it is on the screen as the page moves.
  const at = useSharedValue(1e9);
  const markRef = useRef<View>(null);
  const measureWeb = useCallback((y: number) => {
    const node = markRef.current as unknown as { getBoundingClientRect?: () => DOMRect } | null;
    const top = node?.getBoundingClientRect?.().top;
    if (typeof top === 'number') at.value = top - room + y + ROW_TOP;
  }, [at, room]);
  useAnimatedReaction(() => (WEB && pinOn ? scrollY.value : null), (y) => { if (y !== null) runOnJS(measureWeb)(y); }, [pinOn, measureWeb]);
  const ride = useAnimatedStyle(() => {
    if (!pinOn || WEB) return {};
    return { transform: [{ translateY: Math.max(0, scrollY.value - (room + at.value - line)) }] };
  }, [pinOn, room, line]);
  // How far the row still is from pinning: the band comes in over the last BAND_IN points, scrubbed by the scroll.
  const band = useAnimatedStyle(() => {
    const gap = room + at.value - line - scrollY.value;
    return { opacity: pinOn ? Math.min(1, Math.max(0, 1 - gap / BAND_IN)) : 0 };
  }, [pinOn, room, line]);
  // A browser's wash stays at the top of the screen: drawn in the band where it is, also while the band comes in.
  const washFrame = useContext(PageWashContext);
  const washAt = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.max(0, room + at.value - line - scrollY.value) }] }), [room, line]);
  const index = Math.max(0, tabs.findIndex((t) => t.key === selected));
  // The marker rides in a box one tab wide, moved by the same glide as today's line.
  const place = underlineStyle ? [{ width: tabWidth }, underlineStyle] : [{ width: tabWidth, left: index * tabWidth }];
  const measure = (w: number) => onTabWidth(w / tabs.length);

  const unknown = (t: Tab) => waiting && !t.count;
  const words = (t: Tab, on: boolean) => {
    if (look === 'B') {
      return <View style={styles.stack}>
        <Text {...oneLine(TextScale.TITLE)} style={[typography.body, on ? styles.wordOn : styles.wordOff]}>{t.label}</Text>
        <Text {...oneLine(TextScale.CHROME)} style={styles.countUnder}>{unknown(t) ? ' ' : compactNumber(t.count)}</Text>
      </View>;
    }
    return <Text {...oneLine(TextScale.TITLE)} style={[look === 'C' ? styles.segWord : typography.body, on ? styles.wordOn : styles.wordOff]}>
      {t.label}<Text style={[styles.countBeside, on && styles.countBesideOn]}>{'  '}{unknown(t) ? '' : compactNumber(t.count)}</Text>
    </Text>;
  };

  const buttons = tabs.map((t) => {
    const on = t.key === selected;
    return <Pressable key={t.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={unknown(t) ? t.label : `${t.label}, ${t.count}`} onPress={() => onPress(t.key)} style={({ pressed }) => [look === 'A' ? styles.tabA : look === 'B' ? styles.tabB : styles.tabC, pressed && !on && { opacity: PRESS_DIM }]}>
      {words(t, on)}
    </Pressable>;
  });

  if (look === 'C') {
    return <View style={styles.track}>
      <View style={styles.trackRow} onLayout={(e) => measure(e.nativeEvent.layout.width)}>
        {tabWidth > 0 ? <Reanimated.View pointerEvents="none" style={[styles.thumb, ...place]} /> : null}
        {buttons}
      </View>
    </View>;
  }

  // Polished (profilePolish): VoiceOver hears the four as one set of tabs ("tab, 1 of 4").
  const row = <Reanimated.View accessibilityRole={PROFILE_POLISH ? 'tablist' : undefined} style={[styles.row, pinOn && (WEB ? ({ position: 'sticky', top: line } as unknown as ViewStyle) : ride)]} onLayout={(e) => measure(e.nativeEvent.layout.width)}>
    {pinOn ? <Reanimated.View pointerEvents="none" style={[styles.band, { top: -line }, band]}>
      {WEB && washFrame ? <Reanimated.View style={[styles.bandWash, washAt]}><Wash height={PAGE_WASH.height} strength={PAGE_WASH.strength} /></Reanimated.View> : null}
    </Reanimated.View> : null}
    {buttons}
    {tabWidth > 0 ? <Reanimated.View pointerEvents="none" style={[styles.lineBox, ...place]}>
      <View style={look === 'A' ? styles.lineShort : styles.lineFull} />
    </Reanimated.View> : null}
  </Reanimated.View>;
  if (!pinOn) return row;
  return <>
    <View ref={markRef} pointerEvents="none" style={styles.mark} onLayout={(e) => { if (WEB) measureWeb(scrollY.value); else at.value = e.nativeEvent.layout.y + ROW_TOP; }} />
    {row}
  </>;
}

const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', marginTop: ROW_TOP, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, zIndex: 1 },
  tabA: { flex: 1, alignItems: 'center', paddingTop: 13, paddingBottom: 14 },
  tabB: { flex: 1, alignItems: 'center', paddingTop: 10, paddingBottom: 11 },
  tabC: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  wordOn: { ...font('600'), color: colors.text },
  wordOff: { color: colors.textMuted },
  stack: { alignItems: 'center', gap: 1 },
  countUnder: { ...font('400'), fontSize: 12, lineHeight: 16, color: colors.textFaint, fontVariant: ['tabular-nums'] },
  countBeside: { ...font('400'), fontSize: 12, color: colors.textFaint, fontVariant: ['tabular-nums'] },
  countBesideOn: { color: colors.textMuted },
  lineBox: { position: 'absolute', left: 0, bottom: -1.5, height: 3, alignItems: 'center' },
  lineShort: { width: SHORT_LINE, height: 3, borderRadius: 1.5, backgroundColor: colors.brand },
  lineFull: { alignSelf: 'stretch', height: 3, borderRadius: 1.5, backgroundColor: colors.text },
  track: { marginTop: 16, marginBottom: 10, padding: 3, borderRadius: 11, backgroundColor: `${colors.text}10` },
  trackRow: { flexDirection: 'row' },
  thumb: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 8, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  segWord: { ...font('400'), fontSize: 14 },
  // Pinned: the page's colour from the top of the screen to the row's foot, out over the page's 16-point gutters.
  band: { position: 'absolute', left: -spacing.lg, right: -spacing.lg, bottom: 0, backgroundColor: colors.bg, overflow: 'hidden' },
  bandWash: { position: 'absolute', top: 0, left: 0, right: 0 },
  mark: { height: 0 },
});
