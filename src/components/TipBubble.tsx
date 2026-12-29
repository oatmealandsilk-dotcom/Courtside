import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { tipWords, type TipKey } from '@/features/tips/tips';
import { colors, font, pageIsDark } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { corner } from '@/theme/look';
import { Press } from '@/components/Press';

/**
 * A just-in-time tip: a small dark bubble with one line, a little pointer,
 * and a tap anywhere on it to close it for good. The caller places it
 * (absolute) next to the thing it is about. The tap goes no further, so a
 * tip inside something tappable (a hit card) never opens it as well.
 *
 * `inline` (Oct 5): in the page's own flow instead, so it covers nothing.
 * It opens by easing the page below it down, and closes by easing it back.
 *
 * `on="page"`: it sits on a plain page rather than over a video or a map,
 * so on a dark page (Night, New York) it is drawn a shade lighter than the
 * page, with a hairline, rather than the fixed dark bubble that vanished
 * into it. On a light page it looks the same either way.
 */
export function TipBubble({ tip, words, shown, onClose, style, pointer = 'down', pointerInset, pointerRight, inline = false, on = 'media', actions }: { /** Two answers in place of "Got it" (the No one re-ask's Turn on and Not now): the bubble itself then takes no tap. */ actions?: { label: string; onPress: () => void; strong?: boolean }[]; tip: TipKey; /** Its words now, when they change with the time of day (otherwise the tip's own). */ words?: string; shown: boolean; onClose: () => void; style?: StyleProp<ViewStyle>; pointer?: 'up' | 'down' | 'none'; /** With the bubble lined up on its left (`alignItems: 'flex-start'`): how far in from that edge the pointer sits. */ pointerInset?: number; /** With the bubble lined up on its right (`alignItems: 'flex-end'`): how far in from that edge the pointer sits. */ pointerRight?: number; /** In the page's flow, pushing what follows down while it shows. */ inline?: boolean; /** What it sits on: a video or a map (the fixed dark bubble), or a plain page (the page's own colours when it is dark). */ on?: 'media' | 'page' }) {
  const styles = useThemedStyles(styleDefinitions);
  const lifted = on === 'page' && pageIsDark();
  // Over a clip or a map: a fine light edge, so the dark bubble still has a shape on a dark picture.
  const edged = on === 'media';
  const visible = useSharedValue(0);
  useEffect(() => { visible.value = withTiming(shown ? 1 : 0, { duration: shown ? 260 : 160, easing: Easing.out(Easing.cubic) }); }, [shown, visible]);
  const look = useAnimatedStyle(() => ({ opacity: visible.value, transform: [{ translateY: (1 - visible.value) * (pointer === 'up' ? -6 : 6) }] }));
  // Inline: the room it takes grows with it, so the page eases down rather than jumping.
  const tall = useSharedValue(0);
  const room = useAnimatedStyle(() => ({ height: tall.value * visible.value }));
  const measure = (e: LayoutChangeEvent) => { tall.value = e.nativeEvent.layout.height; };
  // Closed, it still takes touches for a moment: in a browser the tap that closed it
  // is followed by a click at the same spot, which must not land on what is underneath.
  const [catching, setCatching] = useState(shown);
  useEffect(() => {
    if (shown) { setCatching(true); return undefined; }
    const t = setTimeout(() => setCatching(false), Platform.OS === 'web' ? 400 : 0);
    return () => clearTimeout(t);
  }, [shown]);
  // It leaves the page altogether once it has eased shut: unseen, a keyboard and a screen reader still found it, and inline a page's gap would keep room for it.
  const [present, setPresent] = useState(shown);
  useEffect(() => {
    if (shown) { setPresent(true); return undefined; }
    const t = setTimeout(() => setPresent(false), 420);
    return () => clearTimeout(t);
  }, [shown]);
  // Closed and faded away on the website: out of the Tab key's and a screen reader's way too, not only out of sight.
  const away = Platform.OS === 'web' && !shown && !catching ? styles.away : null;
  const pointerStyle = [styles.pointer, edged && styles.pointerEdged, lifted && styles.pointerLifted, pointerInset !== undefined && { marginLeft: pointerInset }, pointerRight !== undefined && { marginRight: pointerRight }];
  const body = (
    <>
      {pointer === 'up' ? <Animated.View style={[pointerStyle, styles.pointerUp, (edged || lifted) && styles.pointerUpLifted]} /> : null}
      {actions ? (
        <Animated.View accessibilityRole="alert" style={[styles.bubble, styles.bubbleAsk, edged && styles.bubbleEdged, lifted && styles.bubbleLifted]}>
          <Text style={[styles.text, lifted && styles.textLifted]}>{words ?? tipWords(tip)}</Text>
          <Animated.View style={styles.asks}>
            {actions.map((a) => (
              <Pressable key={a.label} accessibilityRole="button" hitSlop={8} onPress={(e) => { e.stopPropagation?.(); a.onPress(); }} style={({ pressed }) => [styles.ask, pressed && { opacity: 0.6 }]}>
                <Text style={[a.strong ? styles.ok : styles.askQuiet, a.strong && lifted && styles.okLifted, !a.strong && lifted && styles.askQuietLifted]}>{a.label}</Text>
              </Pressable>
            ))}
          </Animated.View>
        </Animated.View>
      ) : (
        <Press accessibilityRole="button" accessibilityLabel={`Tip: ${words ?? tipWords(tip)} Tap to close.`} onPress={(e) => { e.stopPropagation?.(); onClose(); }} style={[styles.bubble, edged && styles.bubbleEdged, lifted && styles.bubbleLifted]}>
          <Text style={[styles.text, lifted && styles.textLifted]}>{words ?? tipWords(tip)}</Text>
          <Text style={[styles.ok, lifted && styles.okLifted]}>Got it</Text>
        </Press>
      )}
      {pointer === 'down' ? <Animated.View style={[pointerStyle, styles.pointerDown, (edged || lifted) && styles.pointerDownLifted]} /> : null}
    </>
  );
  if (!shown && !present) return null;
  if (inline) {
    return (
      <Animated.View pointerEvents={shown || catching ? 'auto' : 'none'} style={[styles.room, room]}>
        <Animated.View onLayout={measure} style={[styles.inlineWrap, style, look, away]}>{body}</Animated.View>
      </Animated.View>
    );
  }
  return (
    <Animated.View pointerEvents={shown || catching ? 'auto' : 'none'} style={[styles.wrap, style, look, away]}>{body}</Animated.View>
  );
}

/** The fixed dark bubble, over a video or a map (and on every light page). */
const INK = 'rgba(20, 24, 21, 0.92)';
const EDGE = 'rgba(255, 255, 255, 0.28)';

const styleDefinitions = StyleSheet.create({
  wrap: { position: 'absolute', zIndex: 30, alignItems: 'center' },
  away: { visibility: 'hidden' } as object as ViewStyle,
  // Inline: the room in the page, and the tip laid out at its top (not clipped, so its shadow is never cut off).
  room: { zIndex: 1 },
  inlineWrap: { position: 'absolute', left: 0, right: 0, top: 0, paddingVertical: 4, alignItems: 'center' },
  bubble: { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 300, paddingVertical: 10, paddingHorizontal: 14, borderRadius: corner(14), backgroundColor: INK, boxShadow: '0px 6px 20px rgba(0,0,0,0.25)' },
  text: { flexShrink: 1, color: '#FFFFFF', fontSize: 14, lineHeight: 19, ...font('500') },
  // Never squeezed onto two lines by a long tip.
  ok: { flexShrink: 0, color: '#A9D3B0', fontSize: 13, ...font('700') },
  // With two answers: the words, then the answers on their own row at the right.
  bubbleAsk: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
  asks: { flexDirection: 'row', justifyContent: 'flex-end', gap: 18 },
  ask: { paddingVertical: 2 },
  askQuiet: { color: 'rgba(255,255,255,0.7)', fontSize: 13, ...font('600') },
  askQuietLifted: { color: colors.textMuted },
  pointer: { width: 12, height: 12, backgroundColor: INK, transform: [{ rotate: '45deg' }] },
  pointerDown: { marginTop: -7 },
  pointerUp: { marginBottom: -7 },
  bubbleEdged: { borderWidth: StyleSheet.hairlineWidth, borderColor: EDGE },
  pointerEdged: { borderColor: EDGE, zIndex: 1 },
  // On a dark page: a shade lighter than the page, a hairline round it, in the page's own ink.
  bubbleLifted: { backgroundColor: colors.surfaceAlt, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, boxShadow: '0px 6px 20px rgba(0,0,0,0.45)' },
  textLifted: { color: colors.text },
  okLifted: { color: colors.brand },
  // Drawn over the bubble's hairline where the two meet, with the hairline carried round its two outer sides.
  pointerLifted: { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong, zIndex: 1 },
  pointerUpLifted: { borderTopWidth: StyleSheet.hairlineWidth, borderLeftWidth: StyleSheet.hairlineWidth },
  pointerDownLifted: { borderBottomWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth },
});
