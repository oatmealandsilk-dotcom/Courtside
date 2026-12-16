import React from 'react';
import { Platform, View, type Insets } from 'react-native';

/**
 * The website's hitSlop for a button whose own box can't simply be padded (lib/webHitArea pads it and takes the room
 * back with a negative margin, which grows a filled button's fill and shrinks one with a smallest height): an
 * invisible layer, the button's first child, reaching past its edges by the same amounts as the phone's hitSlop.
 * A tap on it is the button's tap (the browser hands a click to the button it sits in), so a tap just outside the
 * button still lands; nothing is drawn and nothing moves. Phones use hitSlop itself: nothing there.
 */
export function WebHitLayer({ slop }: { slop: number | Insets }) {
  if (Platform.OS !== 'web') return null;
  const s = typeof slop === 'number' ? { top: slop, bottom: slop, left: slop, right: slop } : slop;
  return <View style={{ position: 'absolute', top: -(s.top ?? 0), bottom: -(s.bottom ?? 0), left: -(s.left ?? 0), right: -(s.right ?? 0) }} />;
}
