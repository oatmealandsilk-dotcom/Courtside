import React, { createContext, useContext, useEffect, useRef } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Reanimated, { useAnimatedProps, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

import Ionicons from '@expo/vector-icons/Ionicons';

import { Tappable } from '@/components/Tappable';
import { Glass, liquidGlass } from '@/components/ui/Glass';
import { useResponsive } from '@/lib/useResponsive';
import { colors, withAlpha } from '@/theme';
import { useTopBarSlim } from './topBarLook';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';

/*
 * The slim top's own parts (topBarLook 'slim'). Screen puts them over a tab's page; the page's scrollers run up to the
 * top edge of the phone under them, starting `height` points down (where the page started under today's top).
 *
 * Nothing here ever changes the opacity of glass or blur, or of anything holding them (Apple's glass under a fading
 * parent can turn see-through and stay so, Oct 17): the blur comes and goes by its own strength (an iPhone) or by
 * sliding (a browser), and the glass of a pill comes in under a plain fill of about its look that then fades off it.
 */

const WEB = Platform.OS === 'web';

/** Points of scroll for the whole change from the page's top to the slim row (what he saw on his page: 50). */
export const COLLAPSE = 50;
/** The round buttons and the pill: this tall, centred on the title's line. */
export const ROUND = 44;
/** Between two round buttons. */
export const ROUND_GAP = 8;

/** Whether a tab's top is the slim one here (topBarLook 'slim', on a phone): its buttons are then round glass ones. */
export function useSlimTopOn(): boolean {
  const { isPhone } = useResponsive();
  const slim = useTopBarSlim();
  return slim && isPhone;
}

/** Smooth step, 0 to 1. */
export function ease(t: number): number {
  'worklet';
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}
export function clamp01(t: number): number {
  'worklet';
  return Math.max(0, Math.min(1, t));
}

/**
 * What a tab's scrollers need of the slim top (Screen hands it down; null everywhere else, and with 'today').
 *  - height: where the page's content starts, points from the top of the phone (today's header, and Discover's row).
 *  - p: 0 the top as at the page's top, 1 the slim row. A page that scrolls as a whole has it follow its scroll; a page
 *    of sections (PaneScroller) has the section on show move it, and keeps the others in step while they are near their top.
 *  - y: how far down the section on show is (pull strip left out), for the sheet that keeps the open top readable over
 *    a section that is further down than the one it was opened on.
 */
export interface SlimTop {
  height: number;
  p: SharedValue<number>;
  y: SharedValue<number>;
  /**
   * Points of scroll for the whole change (COLLAPSE when left out). The slim line (topFade '8', ShrinkTop) gives exactly
   * how much shorter its top gets, so the page's first row stays right under the top all the way through the change.
   */
  span?: number;
}
export const SlimTopContext = createContext<SlimTop | null>(null);
export function useSlimTop(): SlimTop | null {
  return useContext(SlimTopContext);
}

/** What a row drawn in the slim top (Discover's sections) needs: the change, the title's line, the round buttons' width, the top's height. */
export interface SlimRow { p: SharedValue<number>; rowMid: number; rightW: number; height: number;
  /** Where the page's own row (Screen's topBelow) starts, points from the top of the phone. */
  belowY: number }
export const SlimRowContext = createContext<SlimRow | null>(null);
export function useSlimRow(): SlimRow | null {
  return useContext(SlimRowContext);
}

/** A scroller's own element in a browser (a ScrollView's or a list's), null on a phone. */
export function webNode(node: unknown): HTMLElement | null {
  if (!WEB || !node) return null;
  const n = node as { getScrollableNode?: () => unknown };
  const el = (typeof n.getScrollableNode === 'function' ? n.getScrollableNode() : node) as HTMLElement | null;
  return el && typeof el.addEventListener === 'function' ? el : null;
}

/**
 * In a browser (which has no snap points here): a page left part way through the slim top's change, with no finger on
 * it, glides on to the nearer end, as a phone's snap points do. `strip`: the pull strip above the page's top.
 */
export function useWebSettle(element: () => HTMLElement | null, on: boolean, strip: number, span: number = COLLAPSE) {
  const get = useRef(element);
  get.current = element;
  useEffect(() => {
    if (!on || !WEB) return undefined;
    let el: HTMLElement | null = null;
    let down = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      if (down || !el) return;
      const net = el.scrollTop - strip;
      if (net > 0.5 && net < span - 0.5) el.scrollTo({ top: strip + (net < span / 2 ? 0 : span), behavior: 'smooth' });
    };
    const moved = () => { clearTimeout(timer); timer = setTimeout(check, 160); };
    const press = () => { down = true; clearTimeout(timer); };
    const lift = () => { down = false; moved(); };
    // The scroller is there once the page is drawn; asked again a moment later should it not be yet.
    const attach = () => {
      el = get.current();
      if (!el) return false;
      el.addEventListener('scroll', moved, { passive: true });
      el.addEventListener('touchstart', press, { passive: true });
      el.addEventListener('touchend', lift);
      el.addEventListener('touchcancel', lift);
      return true;
    };
    let retry: ReturnType<typeof setTimeout> | undefined;
    if (!attach()) retry = setTimeout(attach, 300);
    return () => {
      clearTimeout(timer);
      clearTimeout(retry);
      if (!el) return;
      el.removeEventListener('scroll', moved);
      el.removeEventListener('touchstart', press);
      el.removeEventListener('touchend', lift);
      el.removeEventListener('touchcancel', lift);
    };
  }, [on, strip, span]);
}

/** A round glass button's place: 44 across, the glass behind and the button over it (never inside it). */
export function TopRound({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.round, style]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Glass radius={ROUND / 2} style={[styles.fill, liquidGlass ? null : styles.edge]} />
      </View>
      <View style={styles.roundInner}>{children}</View>
    </View>
  );
}

/** A round glass button holding one icon (the search, Profile's menu). */
export function TopRoundIcon({ icon, label, onPress, role = 'link', children }: {
  icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; role?: 'link' | 'button';
  /** Drawn over the icon (a dot or a count). */
  children?: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <TopRound>
      <Tappable accessibilityRole={role} accessibilityLabel={label} onPress={onPress} dim style={styles.roundTap}>
        <Ionicons name={icon} size={22} color={colors.text} />
        {children}
      </Tappable>
    </TopRound>
  );
}

/**
 * Holds the slim top's title row as tall as today's (whose bell, chats and search made it 8 points taller than the
 * title on Community and Coaching): an unseen copy of the tallest of them, today's chats icon in its padding, so the
 * title and the page under it sit exactly where they do today. Never touched, never read out.
 */
export function TodayRowHold() {
  return (
    <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ padding: 4, opacity: 0 }}>
      <Ionicons name="paper-plane-outline" size={27} color={colors.text} />
    </View>
  );
}

/**
 * The pill's glass at its place (left, top, width): a plain fill of about its look comes in first (p .62 to .85), the
 * glass is put in under it at .85 (moved there, never faded) and the fill goes off it by 1. Back the same way.
 */
export function PillGlass({ p, left, top, width }: { p: SharedValue<number>; left: number; top: number; width: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const glassAt = useAnimatedStyle(() => ({ transform: [{ translateY: p.value >= 0.85 ? 0 : -600 }] }));
  const fillLook = useAnimatedStyle(() => {
    const v = p.value;
    return { opacity: v < 0.85 ? ease((v - 0.62) / 0.23) : 1 - ease((v - 0.85) / 0.15) };
  });
  const box = { left, top, width, height: ROUND, borderRadius: ROUND / 2 };
  return (
    <>
      <Reanimated.View pointerEvents="none" style={[styles.abs, box, glassAt]}>
        <Glass radius={ROUND / 2} style={[styles.fill, liquidGlass ? null : styles.edge]} />
      </Reanimated.View>
      <Reanimated.View pointerEvents="none" style={[styles.abs, box, styles.edge, { backgroundColor: withAlpha(colors.surface, 0.78) }, fillLook]} />
    </>
  );
}

const IOS = Platform.OS === 'ios';
const abs = { position: 'absolute' } as const;
const AnimatedBlur = Reanimated.createAnimatedComponent(BlurView);

/**
 * The blur behind the top, strongest higher up: [how far under the pill's bottom edge, an iPhone's strength, a browser's
 * blur in px]. A line of words going under the top is blurred as it dims, so what is left of it is a smudge, never words.
 * Each ends where the fade over it is still strong, so a step from one strength to the next is not seen as a line
 * across a photo; in a browser each one's last points are feathered off as well.
 */
const BLURS = [[36, 14, 7], [26, 30, 12], [16, 55, 18]] as const;
/** The fade under the pill: solid this far under its bottom edge (nothing shows there, not words, not a coloured avatar)... */
const SOLID_BELOW = 8;
/** ...then gone over this many points, quickly, so a line is either hidden or plainly below the top, never a ghost under it. */
const FADE_OVER = 30;

/** One layer of blur from the top of the phone down to `to`, there in full once the top is slim (p .4). */
function BlurLayer({ p, to, strength, px, dark }: { p: SharedValue<number>; to: number; strength: number; px: number; dark: boolean }) {
  const props = useAnimatedProps(() => ({ intensity: strength * ease(p.value / 0.4) }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: -(to + 4) * (1 - ease(p.value / 0.4)) }] }));
  if (IOS) return <AnimatedBlur pointerEvents="none" animatedProps={props} tint={dark ? 'dark' : 'light'} style={[abs, { left: 0, right: 0, top: 0, height: to }]} />;
  if (WEB) {
    const feather = `linear-gradient(to bottom, #000 calc(100% - 10px), transparent)`;
    return <Reanimated.View pointerEvents="none" style={[abs, { left: 0, right: 0, top: 0, height: to }, { backdropFilter: `blur(${px}px)`, WebkitBackdropFilter: `blur(${px}px)`, maskImage: feather, WebkitMaskImage: feather } as unknown as ViewStyle, slide]} />;
  }
  // Android: no blur without a blur target (see Glass); the fade alone.
  return null;
}

/**
 * Behind the top, over the page: the blur and the soft fade in the page's own colour that the posts run up into (with
 * the slim row: strong enough over the pill's line that no words show through or peek out under it), and the sheet
 * that keeps the open top readable over a page that is further down (`cover`, 0 to 1).
 */
export function SlimBackdrop({ p, cover, rowMid, height }: { p: SharedValue<number>; cover: SharedValue<number>; rowMid: number; height: number }) {
  const { dark } = useTheme();
  const bg = colors.bg;
  // The pill's (and the round buttons') bottom edge.
  const edge = rowMid + ROUND / 2;
  const solid = edge + SOLID_BELOW;
  const veilH = solid + FADE_OVER;
  const at = (y: number) => Math.max(0, Math.min(1, y / veilH));
  // [points from the top, how strong]: the page's own colour, solid behind the clock, the pill and the round buttons and
  // a little under them, then falling off fast (Dec 14 check: at .96 words and avatars still showed through beside and
  // just under the pill).
  const f = (k: number) => solid + FADE_OVER * k;
  const stops: [number, number][] = [[0, 1], [solid, 1], [f(0.15), 0.93], [f(0.3), 0.78], [f(0.5), 0.5], [f(0.7), 0.22], [f(0.85), 0.07], [veilH, 0]];
  const veilLook = useAnimatedStyle(() => ({ opacity: ease(p.value / 0.45) }));
  const coverH = height + 14;
  const coverStops: [number, number][] = [[0, 1], [height - 6, 1], [height + 2, 0.7], [height + 8, 0.28], [coverH, 0]];
  const coverLook = useAnimatedStyle(() => ({ opacity: cover.value }));
  return (
    <>
      {BLURS.map(([below, strength, px]) => <BlurLayer key={below} p={p} to={edge + below} strength={strength} px={px} dark={dark} />)}
      <Reanimated.View pointerEvents="none" style={[abs, { left: 0, right: 0, top: 0, height: veilH }, veilLook]}>
        <LinearGradient pointerEvents="none" colors={stops.map(([, a]) => withAlpha(bg, a)) as [string, string, ...string[]]} locations={stops.map(([y]) => at(y)) as [number, number, ...number[]]} style={StyleSheet.absoluteFill} />
      </Reanimated.View>
      <Reanimated.View pointerEvents="none" style={[abs, { left: 0, right: 0, top: 0, height: coverH }, coverLook]}>
        <LinearGradient pointerEvents="none" colors={coverStops.map(([, a]) => withAlpha(bg, a)) as [string, string, ...string[]]} locations={coverStops.map(([y]) => Math.max(0, Math.min(1, y / coverH))) as [number, number, ...number[]]} style={StyleSheet.absoluteFill} />
      </Reanimated.View>
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  abs: { position: 'absolute' },
  round: { width: ROUND, height: ROUND },
  roundTap: { width: ROUND, height: ROUND, alignItems: 'center', justifyContent: 'center' },
  roundInner: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  fill: { flex: 1 },
  // A hairline round the glass where it is not Apple's own (which draws its own edge).
  edge: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
});
