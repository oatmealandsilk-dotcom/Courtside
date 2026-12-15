import { useRef } from 'react';
import { Keyboard, Platform, type GestureResponderEvent, type ScrollViewProps } from 'react-native';

/** How far a finger moves on the list before it counts as a drag. */
const DRAG_PX = 10;

/**
 * A list's keyboardDismissMode, kept to a finger's drag on the website.
 * react-native-web's 'on-drag' puts the keyboard away on every scroll, the
 * page's own ones too: a reply brought into sight above the box, a list
 * shortened by a letter typed. That took the focus mid-typing (the reply let
 * go, the keyboard closed after one letter). In a browser, the keyboard goes
 * only once a finger has dragged the list more than 10 points. The app keeps
 * its own mode, unchanged.
 */
export function useDragDismiss(mode: ScrollViewProps['keyboardDismissMode'] = 'on-drag'): Pick<ScrollViewProps, 'keyboardDismissMode' | 'onTouchStart' | 'onTouchMove'> {
  const startY = useRef<number | null>(null);
  if (Platform.OS !== 'web') return { keyboardDismissMode: mode };
  if (mode !== 'on-drag' && mode !== 'interactive') return {};
  return {
    onTouchStart: (e: GestureResponderEvent) => { startY.current = e.nativeEvent.pageY; },
    onTouchMove: (e: GestureResponderEvent) => {
      if (startY.current === null || Math.abs(e.nativeEvent.pageY - startY.current) <= DRAG_PX) return;
      startY.current = null;
      Keyboard.dismiss();
    },
  };
}
