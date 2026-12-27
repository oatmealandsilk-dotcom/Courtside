import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Avatar } from '@/components/ui';
import { agoInWords, relativeTime } from '@/lib/format';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { ASK_MEASURE } from '@/features/onboarding/ask/AskPage';
import { CREAM } from '@/features/onboarding/ask/CourtPick';
import { font, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';
import type { Happening } from './happening';

/** How long each one is on top before the next lands. */
const EVERY_MS = 3400;
const STEP = 60;
const HEAD = 44;
/** As many as show at once, room allowing. */
const MOST_SHOWN = 8;
/** These many on top read clearly; under them the glass starts, a little thicker with each line. */
const CLEAR = 3;
const BLUR = [1.6, 3, 4.6, 6];
const FADE = [0.85, 0.7, 0.55, 0.4];

interface Landed { key: number; item: Happening }

/**
 * What is happening in CourtSide, one line at a time on the glass: a new one comes in on top, the rest move down,
 * the last fades. The first few read clearly and the ones under them go behind glass, line by line, until `open` (both
 * links are sent) clears it. Lines over the court with a hairline between them, no boxes (DESIGN.md). They go round,
 * newest first; one that comes in while the page is open lands next. Still, with less motion asked for.
 */
export function HappeningStack({ items, span, room, open }: { items: Happening[]; span: 'today' | 'week'; room: number; open: boolean }) {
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
        const start = count.current < n ? all[n - 1 - count.current] : undefined;
        const next = (start && !up.has(start.id) ? start : undefined) ?? all.find((i) => !seen.current.has(i.id) && !up.has(i.id)) ?? [...all.slice(from), ...all.slice(0, from)].find((i) => !up.has(i.id));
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
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.headText}>{span === 'today' ? 'Today on CourtSide' : 'This week on CourtSide'}</Text>
      </View>
      {shown.map((l, i) => <Line key={l.key} item={l.item} slot={i} gone={i >= fits} open={open} still={still} />)}
    </Animated.View>
  );
}

function Line({ item, slot, gone, open, still }: { item: Happening; slot: number; gone: boolean; open: boolean; still: boolean }) {
  const y = useSharedValue(slot * STEP);
  const seen = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) { y.value = slot * STEP; return; }
    y.value = withTiming(slot * STEP, { duration: 520, easing: EASE_OUT });
    // The one arriving waits for the rest to have made room.
    seen.value = gone ? withTiming(0, { duration: 220 }) : withDelay(slot === 0 ? 200 : 0, withTiming(1, { duration: 380, easing: EASE_OUT }));
  }, [slot, gone, still, y, seen]);
  const place = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ translateY: y.value }] }));
  const deep = open ? -1 : Math.min(slot - CLEAR, BLUR.length - 1);
  const glass = deep < 0 ? null : { opacity: FADE[deep] };
  // A phone has no blur for one view, so there the lines only fade.
  const blur = Platform.OS === 'web' ? ({ filter: `blur(${deep < 0 ? 0 : BLUR[deep]}px)`, transition: still ? undefined : 'filter 520ms ease-out, opacity 520ms ease-out' } as unknown as ViewStyle) : null;
  const name = item.who.name.trim().split(/\s+/)[0] || `@${item.who.handle}`;
  return (
    <Animated.View style={[styles.line, place]} aria-hidden={gone || deep >= 0} accessible accessibilityLabel={[`${name} ${item.did}`, item.more, agoInWords(item.at)].filter(Boolean).join('. ')}>
      <View style={[styles.inside, blur, glass]}>
      <Avatar uri={item.who.avatarUrl} name={item.who.name} seed={item.who.avatarSeed ?? item.who.id} size={34} />
      <View style={styles.words}>
        <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CHROME} style={styles.did}><Text style={styles.name}>{name}</Text> {item.did}</Text>
        {item.more ? <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CHROME} style={styles.more}>{item.more}</Text> : null}
      </View>
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.more}>{relativeTime(item.at)}</Text>
      </View>
    </Animated.View>
  );
}

// In cream over the court's picture, in every theme (as CourtPick's words are).
const SOFT = 'rgba(255,253,246,0.74)';
const styles = StyleSheet.create({
  stack: { flex: 1, width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl },
  head: { height: HEAD, justifyContent: 'center' },
  headText: { ...font('500'), fontSize: 17, lineHeight: 23, letterSpacing: -0.2, color: CREAM },
  line: { position: 'absolute', top: HEAD, left: spacing.xl, right: spacing.xl, height: STEP, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,253,246,0.2)' },
  inside: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  words: { flex: 1, minWidth: 0, gap: 1 },
  did: { ...typography.body, color: CREAM },
  name: { ...font('600') },
  more: { ...typography.small, color: SOFT, fontVariant: ['tabular-nums'] },
});
