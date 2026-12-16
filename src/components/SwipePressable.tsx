import React, { forwardRef, useState } from 'react';
import { Pressable, type GestureResponderEvent, type PressableProps, type PressableStateCallbackType, type View } from 'react-native';

import { useSwipePressLook } from '@/features/navigation/swipePress';
import { withWebReach } from '@/components/WebHitSlop';

/**
 * A Pressable for cards and rows that can sit on a page that swipes sideways
 * (Discussions / Find Players, the tab row). There, its pressed look waits a
 * beat and never shows under a finger that turns out to be swiping (see
 * features/navigation/swipePress). Anywhere else it is a plain Pressable.
 * Takes exactly Pressable's props; `pressed` in a style or children function
 * is the look on show.
 */
export const SwipePressable = forwardRef<View, PressableProps>(function SwipePressable(props, ref) {
  const [look, setLook] = useState(false);
  const { inSwipe, touchStart, pressMove, pressIn, pressOut, wrapPress, delay } = useSwipePressLook(setLook, { delayLongPress: props.delayLongPress ?? undefined });
  // In a browser its hitSlop is drawn as a layer of its own (WebHitSlop): the browser ignores the prop.
  if (!inSwipe) return <Pressable ref={ref} {...props}>{withWebReach(props.children, props.hitSlop)}</Pressable>;
  const { style, children, onPress, onPressIn, onPressOut, onTouchStart, onPressMove } = props;
  const withLook = (state: PressableStateCallbackType): PressableStateCallbackType => ({ ...state, pressed: look });
  return (
    <Pressable
      ref={ref}
      {...props}
      {...delay}
      onTouchStart={(e: GestureResponderEvent) => { touchStart(e); onTouchStart?.(e); }}
      onPressMove={(e: GestureResponderEvent) => { pressMove(e); onPressMove?.(e); }}
      onPressIn={(e: GestureResponderEvent) => { pressIn(); onPressIn?.(e); }}
      onPressOut={(e: GestureResponderEvent) => { pressOut(); onPressOut?.(e); }}
      // The look is a redraw of its own here: put on screen before the action builds anything (wrapPress).
      onPress={wrapPress(onPress, true)}
      style={typeof style === 'function' ? (state) => style(withLook(state)) : style}
    >
      {withWebReach(typeof children === 'function' ? (state: PressableStateCallbackType) => children(withLook(state)) : children, props.hitSlop)}
    </Pressable>
  );
});
