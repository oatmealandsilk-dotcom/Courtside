import { Platform, type ViewStyle } from 'react-native';

/**
 * A bigger tap area on the website for a small button, with nothing moving (Nov 27 audit, A8): the browser
 * build ignores hitSlop, so a 15-23 px word or chip was all there was to hit (WCAG 2.5.8 asks for 24, ideally 44).
 * Padding grows the button's box and an equal negative margin takes the room back, so it draws exactly where it
 * did. Phones keep hitSlop, which works there; this returns nothing on them.
 * `x` is left out of the horizontal margin's left side when the button is pushed right by marginLeft: 'auto'.
 * `top` and `left`: less room on that side, where a neighbouring button sits close (a row right above, say).
 * `own`: the button's own padding, kept under the extra. The button's style must then set it side by side
 * (paddingTop, paddingBottom, paddingLeft, paddingRight), never as paddingVertical or paddingHorizontal, as this does.
 */
export function webHitArea(
  y: number,
  x = y,
  { pushedRight = false, top = y, left = x, own }: { pushedRight?: boolean; top?: number; left?: number; own?: { top?: number; bottom?: number; left?: number; right?: number } } = {},
): ViewStyle | null {
  if (Platform.OS !== 'web') return null;
  if (!own && top === y && left === x) {
    return pushedRight
      ? { paddingVertical: y, marginVertical: -y, paddingHorizontal: x, marginRight: -x }
      : { paddingVertical: y, marginVertical: -y, paddingHorizontal: x, marginHorizontal: -x };
  }
  const o = { top: 0, bottom: 0, left: 0, right: 0, ...own };
  return {
    paddingTop: o.top + top,
    marginTop: -top,
    paddingBottom: o.bottom + y,
    marginBottom: -y,
    paddingLeft: o.left + left,
    ...(pushedRight ? null : { marginLeft: -left }),
    paddingRight: o.right + x,
    marginRight: -x,
  };
}
