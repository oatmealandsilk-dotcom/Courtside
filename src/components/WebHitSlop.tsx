import React from 'react';
import { Platform, StyleSheet, View, type Insets, type PressableStateCallbackType } from 'react-native';

type Slop = number | Insets | null | undefined;
type Kids = React.ReactNode | ((state: PressableStateCallbackType) => React.ReactNode);

/**
 * A browser ignores hitSlop (react-native-web 0.21), so a small button's reach past its edges, there on a phone, was
 * missing on the website (Dec 15 sweep: Search 23×27, a reply's Helpful and Report 18 high, and the like). In a
 * browser the shared buttons (Tappable, SwipePressable, TextAction) and coaching's small links draw that reach as an
 * invisible layer under their own content: a tap in it is the button's, and nothing on screen moves or grows (a
 * pressed look stays the button's own size). It comes first, so whatever is inside the button stays on top of it, and
 * a button drawn after it keeps its own edge, as on a phone. Phones keep hitSlop, and get nothing here.
 */
function reachOf(slop: Slop): React.ReactElement | null {
  if (!slop) return null;
  const s = typeof slop === 'number' ? { top: slop, bottom: slop, left: slop, right: slop } : slop;
  if (!s.top && !s.bottom && !s.left && !s.right) return null;
  return <View aria-hidden style={[styles.reach, { top: -(s.top ?? 0), bottom: -(s.bottom ?? 0), left: -(s.left ?? 0), right: -(s.right ?? 0) }]} />;
}

// The same shape whether or not there is a reach (an empty first place when there is none), so a button whose reach
// comes and goes never redraws what is inside it; several children stay side by side, as they were.
const withReach = (reach: React.ReactElement | null, kids: React.ReactNode): React.ReactElement =>
  Array.isArray(kids) ? React.createElement(React.Fragment, null, reach, ...kids) : React.createElement(React.Fragment, null, reach, kids);

/** A button's children with its reach drawn under them in a browser (unchanged on a phone). */
export function withWebReach<K extends Kids>(children: K, slop: Slop): K {
  if (Platform.OS !== 'web') return children;
  const reach = reachOf(slop);
  if (typeof children === 'function') return ((state: PressableStateCallbackType) => withReach(reach, children(state))) as K;
  return withReach(reach, children as React.ReactNode) as K;
}

const styles = StyleSheet.create({
  reach: { position: 'absolute' },
});
