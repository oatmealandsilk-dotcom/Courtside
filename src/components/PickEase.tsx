import React, { useContext, useEffect, useRef } from 'react';
import { StyleSheet, View, type TextProps, type ViewProps } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { FadeIn, LayoutAnimationConfig, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { LandingPane } from '@/components/ui/landingPane';
import { colors } from '@/theme';
import { EASE_OUT } from '@/theme/motion';

/** How long a choice takes to change its colors, the same as the website's own rule (public/index.html). */
const PICK_MS = 140;
/** How long another tab's contents take to come in. */
const PANE_MS = 180;
/** Where they start from: a light fade, never a blank frame, so nothing blinks (the pages' own rule, RouteTransition). */
const PANE_FROM = 0.35;
const boxEase = { transitionProperty: ['backgroundColor', 'borderColor', 'borderBottomColor'] as ('backgroundColor' | 'borderColor' | 'borderBottomColor')[], transitionDuration: PICK_MS, transitionTimingFunction: 'ease-out' as const };
const fadeEase = { transitionProperty: 'opacity' as const, transitionDuration: PICK_MS, transitionTimingFunction: 'ease-out' as const };
const wordEase = { transitionProperty: 'color' as const, transitionDuration: PICK_MS, transitionTimingFunction: 'ease-out' as const };

/**
 * The part of a choice that fills or gets its ring when picked (a radio's circle, a tick's square, a dot): a View whose
 * fill and edge ease over instead of changing in one frame. Nothing plays when it first comes on screen.
 */
export const PickBox = React.forwardRef<React.ComponentRef<typeof Reanimated.View>, ViewProps>(function PickBox({ style, ...rest }, ref) {
  return <Reanimated.View ref={ref} {...rest} style={[style, boxEase]} />;
});

/** The words of a choice, their color easing over with its box. */
export function PickWords({ style, ...rest }: TextProps) {
  return <Reanimated.Text {...rest} style={[style, wordEase]} />;
}

/** The tick or dot inside a picked choice: it fades in as the choice is made, and is simply there when the page opens on it. `fill`: it covers the whole of the choice (a wash under its words). */
export function PickMark({ on, children, fill = false }: { on: boolean; children: React.ReactNode; fill?: boolean }) {
  return (
    <LayoutAnimationConfig skipEntering>
      {on ? <Reanimated.View pointerEvents={fill ? 'none' : undefined} entering={FadeIn.duration(PICK_MS).easing(EASE_OUT)} style={fill ? StyleSheet.absoluteFill : undefined}>{children}</Reanimated.View> : null}
    </LayoutAnimationConfig>
  );
}

/** The look of a chosen one, laid behind its words (or over the plain look): there all along, it fades in as it is picked and out as another is. */
export function PickFill({ on, style }: { on: boolean } & Pick<ViewProps, 'style'>) {
  return <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style, { opacity: on ? 1 : 0 }, fadeEase]} />;
}

/** The whole look of a chosen one (a face marked here, its tick), laid over the plain one: it fades in as it is picked and out again. */
export function PickOver({ on, children }: { on: boolean; children: React.ReactNode }) {
  return <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: on ? 1 : 0 }, fadeEase]}>{children}</Reanimated.View>;
}

const GLYPHS = {
  radio: { on: 'radio-button-on', off: 'radio-button-off' },
  check: { on: 'checkbox', off: 'square-outline' },
  round: { on: 'checkmark-circle', off: 'ellipse-outline' },
} as const;

/**
 * A radio's circle or a tick's square drawn as an icon: the empty one and the filled one lie on the same spot and cross
 * over, instead of one icon being swapped for the other in a single frame.
 */
export function PickGlyph({ on, kind = 'radio', size = 22, color = colors.brand, off = colors.textFaint }: {
  on: boolean;
  /** A radio, a square tick, or a round tick. */
  kind?: keyof typeof GLYPHS;
  size?: number;
  /** The chosen one's color, and the empty one's. */
  color?: string;
  off?: string;
}) {
  return (
    <View style={{ width: size, height: size }}>
      <Reanimated.View style={[{ opacity: on ? 0 : 1 }, fadeEase]}><Ionicons name={GLYPHS[kind].off} size={size} color={off} /></Reanimated.View>
      <Reanimated.View style={[StyleSheet.absoluteFill, { opacity: on ? 1 : 0 }, fadeEase]}><Ionicons name={GLYPHS[kind].on} size={size} color={color} /></Reanimated.View>
    </View>
  );
}

/**
 * The list or note under a row of tabs: as another tab is picked, what it shows fades in instead of standing there from
 * one frame to the next. Nothing plays when the page first opens, nor for the gap while it loads.
 */
export function PaneFade({ of, ...rest }: { of: string; children: React.ReactNode } & Pick<ViewProps, 'style' | 'onLayout'>) {
  const first = useRef<string | null>(of);
  if (of !== first.current) first.current = null;
  return <Pane key={of} still={first.current !== null} {...rest} />;
}

function Pane({ still, style, ...rest }: { still: boolean; children: React.ReactNode } & Pick<ViewProps, 'style' | 'onLayout'>) {
  const shown = useSharedValue(still ? 1 : PANE_FROM);
  // An empty note in the new contents comes in with them, not by a second fade of its own (EmptyState reads this as it first draws).
  const outer = useContext(LandingPane);
  const arriving = useRef(true);
  useEffect(() => {
    arriving.current = false;
    shown.value = withTiming(1, { duration: PANE_MS, easing: EASE_OUT });
  }, [shown]);
  const ease = useAnimatedStyle(() => ({ opacity: shown.value }));
  return <LandingPane.Provider value={still ? outer : arriving}><Reanimated.View style={[style, ease]} {...rest} /></LandingPane.Provider>;
}
