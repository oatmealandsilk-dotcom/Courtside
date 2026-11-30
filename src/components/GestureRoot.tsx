import React, { useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

/**
 * The iPhone only. When one of the app's sideways swipes (the tab row, a section row: react-native-gesture-handler
 * gestures) takes a finger, the press under that finger (a card, a clip) has to be let go, or lifting the finger there
 * still counts as a tap. react-native-gesture-handler lets it go through a recognizer of its own on the app's root
 * view, which it adds the first time it attaches a gesture whose view is already inside that root. The tabs' pages are
 * built before their screen is put on the window, so none of their gestures ever added it: until a page opened later
 * (the reel, a thread) attached one, no swipe let go of the press under the finger, and a swipe across a clip right
 * after the app opened played it full screen (Nov 29). This gesture sits outside the stack of pages, inside the root
 * the moment it is attached, so the recognizer is there as the app opens. It is never touched (no size, no touches)
 * and never starts.
 */
export function GestureRoot() {
  const anchor = useMemo(() => Gesture.Manual(), []);
  if (Platform.OS !== 'ios') return null;
  return (
    <GestureDetector gesture={anchor}>
      <View collapsable={false} pointerEvents="none" style={styles.anchor} />
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  anchor: { position: 'absolute', width: 0, height: 0 },
});
