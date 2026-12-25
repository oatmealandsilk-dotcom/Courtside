import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';

import { Avatar } from '@/components/ui';
import { agoInWords } from '@/lib/format';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, radius, spacing, typography } from '@/theme';
import { EASE_OUT, EASE_OUT_BACK } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import type { Happening } from './happening';

/** How long each one is on top before the next lands. */
const EVERY_MS = 3400;
const CARD = 68;
const STEP = CARD + spacing.sm;
const HEAD = 40;
/** As many as show at once, room allowing. */
const MOST_SHOWN = 4;

interface Landed { key: number; item: Happening }

/**
 * What is happening in CourtSide, landing over the glass one at a time the way notifications do: each drops in on top
 * with a small bounce (the landing players make on sign-up's court), the rest slide down, the last fades. They go round,
 * newest first; one that comes in while the page is open lands next. Still, with less motion asked for.
 */
export function HappeningStack({ items, span, room }: { items: Happening[]; span: 'today' | 'week'; room: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const fits = Math.max(0, Math.min(MOST_SHOWN, Math.floor((room - HEAD) / STEP), items.length));
  const latest = useRef({ items, fits });
  latest.current = { items, fits };
  const [stack, setStack] = useState<Landed[]>([]);
  const count = useRef(0);
  const lastKey = useRef(0);
  const seen = useRef(new Set<string>());
  const lastId = useRef<string | null>(null);

  const ready = fits > 0;
  useEffect(() => {
    if (!ready || still) return undefined;
    let t: ReturnType<typeof setTimeout>;
    const land = () => {
      const { items: all, fits: n } = latest.current;
      setStack((was) => {
        const here = was.filter((l) => all.some((i) => i.id === l.item.id));
        const up = new Set(here.slice(0, n).map((l) => l.item.id));
        // Not shown yet first, newest of them; then round again from the one after the last to land.
        const from = all.findIndex((i) => i.id === lastId.current) + 1;
        // The first few end with the newest on top.
        const next = (count.current < n ? all[n - 1 - count.current] : undefined) ?? all.find((i) => !seen.current.has(i.id)) ?? [...all.slice(from), ...all.slice(0, from)].find((i) => !up.has(i.id));
        if (!next) return here;
        return [{ key: (lastKey.current += 1), item: next }, ...here].slice(0, n + 1);
      });
      // The first few land in quick succession, then one at a time.
      t = setTimeout(() => { count.current += 1; land(); }, count.current + 1 < n ? 420 : EVERY_MS);
    };
    t = setTimeout(land, 350);
    return () => clearTimeout(t);
  }, [ready, still]);
  const top = stack[0];
  useEffect(() => { if (top) { seen.current.add(top.item.id); lastId.current = top.item.id; } }, [top]);

  if (!ready) return null;
  const shown: Landed[] = still ? items.slice(0, fits).map((item, i) => ({ key: i, item })) : stack;
  return (
    <Animated.View entering={still ? undefined : FadeIn.duration(320)} exiting={still ? undefined : FadeOut.duration(260)} style={styles.stack} pointerEvents="none">
      <View style={styles.head}>
        <Pulse still={still} />
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.headText}>{span === 'today' ? 'Today on CourtSide' : 'This week on CourtSide'}</Text>
      </View>
      {shown.map((l, i) => <Card key={l.key} item={l.item} slot={i} gone={i >= fits} still={still} />)}
    </Animated.View>
  );
}

function Card({ item, slot, gone, still }: { item: Happening; slot: number; gone: boolean; still: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const y = useSharedValue(still ? slot * STEP : -STEP * 0.7);
  const size = useSharedValue(still ? 1 : 0.9);
  const seen = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) { y.value = slot * STEP; return; }
    y.value = withTiming(slot * STEP, { duration: 520, easing: slot === 0 ? EASE_OUT_BACK : EASE_OUT });
    size.value = withTiming(gone ? 0.94 : 1, { duration: 460, easing: EASE_OUT });
    seen.value = withTiming(gone ? 0 : 1, { duration: gone ? 300 : 260, easing: EASE_OUT });
  }, [slot, gone, still, y, size, seen]);
  const place = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ translateY: y.value }, { scale: size.value }] }));
  const name = item.who.name.trim().split(/\s+/)[0] || `@${item.who.handle}`;
  return (
    <Animated.View style={[styles.card, place]} aria-hidden={gone} accessible accessibilityLabel={[`${name} ${item.did}`, item.more, agoInWords(item.at)].filter(Boolean).join('. ')}>
      <Avatar uri={item.who.avatarUrl} name={item.who.name} seed={item.who.avatarSeed ?? item.who.id} size={40} />
      <View style={styles.words}>
        <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CHROME} style={styles.did}><Text style={styles.name}>{name}</Text> {item.did}</Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CHROME} style={styles.more}>{[agoInWords(item.at), item.more].filter(Boolean).join(' · ')}</Text>
      </View>
    </Animated.View>
  );
}

/** A dot with a ring going out from it. */
function Pulse({ still }: { still: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const t = useSharedValue(0);
  useEffect(() => {
    if (still) return undefined;
    t.value = withRepeat(withDelay(500, withTiming(1, { duration: 1300, easing: Easing.out(Easing.quad) })), -1);
    return () => cancelAnimation(t);
  }, [still, t]);
  const ring = useAnimatedStyle(() => ({ opacity: still ? 0 : 0.5 * (1 - t.value), transform: [{ scale: 1 + 1.8 * t.value }] }));
  return <View style={styles.dot}><Animated.View style={[styles.dot, styles.ring, ring]} /></View>;
}

const styleDefinitions = StyleSheet.create({
  stack: { flex: 1, width: '100%', maxWidth: 508, alignSelf: 'center', paddingHorizontal: spacing.lg },
  head: { height: HEAD, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xs },
  headText: { ...typography.smallStrong, color: colors.text },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand },
  ring: { position: 'absolute' },
  card: { position: 'absolute', top: HEAD, left: spacing.lg, right: spacing.lg, height: CARD, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: colors.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 3 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  did: { ...typography.body, color: colors.text },
  name: { ...font('600') },
  more: { ...typography.small, color: colors.textMuted },
});
