import React from 'react';
import type { TextProps, ViewProps } from 'react-native';
import Reanimated, { FadeIn, LayoutAnimationConfig } from 'react-native-reanimated';

import { EASE_OUT } from '@/theme/motion';

/** How long a choice takes to change its colors, the same as the website's own rule (public/index.html). */
const PICK_MS = 140;
/** How long another tab's contents take to come in. */
const PANE_MS = 180;
const boxEase = { transitionProperty: ['backgroundColor', 'borderColor', 'borderBottomColor'] as ('backgroundColor' | 'borderColor' | 'borderBottomColor')[], transitionDuration: PICK_MS, transitionTimingFunction: 'ease-out' as const };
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

/** The tick or dot inside a picked choice: it fades in as the choice is made, and is simply there when the page opens on it. */
export function PickMark({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <LayoutAnimationConfig skipEntering>
      {on ? <Reanimated.View entering={FadeIn.duration(PICK_MS).easing(EASE_OUT)}>{children}</Reanimated.View> : null}
    </LayoutAnimationConfig>
  );
}

/**
 * The list or note under a row of tabs: as another tab is picked, what it shows fades in instead of standing there from
 * one frame to the next. Nothing plays when the page first opens, nor for the gap while it loads.
 */
export function PaneFade({ of, children, style, onLayout }: { of: string; children: React.ReactNode } & Pick<ViewProps, 'style' | 'onLayout'>) {
  return (
    <LayoutAnimationConfig skipEntering>
      <Reanimated.View key={of} entering={FadeIn.duration(PANE_MS).easing(EASE_OUT)} style={style} onLayout={onLayout}>{children}</Reanimated.View>
    </LayoutAnimationConfig>
  );
}
