import React, { forwardRef, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, type GestureResponderEvent, type Insets, type PressableProps, type PressableStateCallbackType, type StyleProp, type View, type ViewStyle } from 'react-native';

import { withWebReach } from '@/components/WebHitSlop';
import { useSwipePressLook } from '@/features/navigation/swipePress';
import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** How long it takes to come back to full after the finger lifts. */
const BACK_MS = 160;

interface Props extends PressableProps {
  /** Off where the button already draws its own reach in a browser (webHitArea), so it never reaches twice as far. */
  reach?: boolean;
  /** A filled button: it shrinks slightly instead of dimming (as Button does), and eases back the same way. */
  dip?: boolean;
}

/**
 * The small buttons that are only words or an icon ("See all", a ×, a face and a name): Pressable's own props, and it
 * answers a finger. It dims at once as it is touched and comes back over a beat as the finger lifts, the way iPhone's
 * own word buttons do, rather than switching on and off (Dec 28 sweep: about 180 small buttons showed nothing at all
 * when tapped, and the rest snapped back in a single frame).
 *
 * Only its opacity moves, so nothing on the page shifts. On a page that swipes sideways it waits as every other button
 * there does (swipePress). In a browser its hitSlop is drawn (WebHitSlop), as a browser ignores the prop.
 * Filled buttons use Tappable or `dip` (they shrink); rows in a list keep their own tint.
 */
export const Press = forwardRef<View, Props>(function Press({ reach = true, dip = false, ...props }, ref) {
  const { style, children, onPress, onPressIn, onPressOut, onTouchStart, onPressMove, hitSlop, delayLongPress } = props;
  const [down, setDown] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  const asks = typeof style === 'function' || typeof children === 'function';
  const look = (on: boolean) => {
    if (on) { fade.stopAnimation(); fade.setValue(dip ? PRESS_SHRINK : PRESS_DIM); } else Animated.timing(fade, { toValue: 1, duration: BACK_MS, useNativeDriver: true }).start();
    // Drawn again only for a button that draws itself differently while held.
    if (asks) setDown(on);
  };
  const press = useSwipePressLook(look, { delayLongPress: delayLongPress ?? undefined });
  // Switched off under the finger (a Save that has started): back to full, as the lift may never be told.
  const off = !!props.disabled;
  useEffect(() => { if (off) { fade.stopAnimation(); fade.setValue(1); setDown(false); } }, [off, fade]);
  const state = { pressed: down, hovered: false } as PressableStateCallbackType;
  const drawn: StyleProp<ViewStyle> = typeof style === 'function' ? style(state) : style;
  // Its own opacity (a button that is off, at 40%) is kept, and dims from there.
  const own = StyleSheet.flatten(drawn)?.opacity;
  const kids = typeof children === 'function' ? children(state) : children;
  return (
    <AnimatedPressable
      ref={ref}
      {...props}
      {...press.delay}
      onTouchStart={(e: GestureResponderEvent) => { press.touchStart(e); onTouchStart?.(e); }}
      onPressMove={(e: GestureResponderEvent) => { press.pressMove(e); onPressMove?.(e); }}
      onPressIn={(e: GestureResponderEvent) => { press.pressIn(); onPressIn?.(e); }}
      onPressOut={(e: GestureResponderEvent) => { press.pressOut(); onPressOut?.(e); }}
      onPress={press.wrapPress(onPress)}
      style={[drawn, dip ? { transform: [{ scale: fade }] } : { opacity: typeof own === 'number' && own !== 1 ? Animated.multiply(fade, own) : fade }]}
    >
      {reach ? withWebReach(kids, hitSlop as number | Insets | null | undefined) : kids}
    </AnimatedPressable>
  );
});
