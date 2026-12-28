import { Platform } from 'react-native';
import { Easing } from 'react-native-reanimated';

/*
 * How every pop-up sheet rises and closes (Oct 20 sweep: "Log it, the map
 * cards and the post menu each slide in at their own speed, so some feel
 * snappy and some feel sluggish"). These are DragSheet's own numbers, which
 * most sheets already use; the few sheets that moved on their own timing now
 * read them from here. The clip handle popup and the activity popup sheet are
 * left exactly as they are (owner, Oct 5).
 */

/** The rise: Apple's sheet spring, quick, with the faintest settle at the top. */
export const SHEET_SPRING = { damping: 24, stiffness: 240, mass: 0.9 } as const;
/** The close: out of the way fast, on an ease-in, the way a card is tossed down. */
export const SHEET_CLOSE_MS = 230;
/** The ease-in for every close, as cubic-bezier control points. */
export const SHEET_CLOSE_CURVE = [0.4, 0, 1, 1] as const;
/** The page behind dims in this long as the sheet rises, and brightens this long as it closes. */
export const SHEET_DIM_IN_MS = 260;
export const SHEET_DIM_OUT_MS = 210;

/*
 * The curves things arrive and leave on (an entering or exiting animation's .easing()), sweep Dec 15. A browser plays
 * those as CSS, which takes a cubic-bezier only: a curve built from others, as Easing.out(Easing.cubic) is, has no form
 * a browser knows, and the website played every such arrival in a straight line, with a warning each time. So on the
 * website they are the same curves as cubic-bezier points; on the phone, exactly the curves they have always been.
 */
const WEB = Platform.OS === 'web';
/** Ease-out: quick, then settling (Easing.out(Easing.cubic)). */
export const EASE_OUT = WEB ? Easing.bezier(0.33, 1, 0.68, 1) : Easing.out(Easing.cubic);
/** Ease-in: a soft start, for something leaving (Easing.in(Easing.quad)). */
export const EASE_IN = WEB ? Easing.bezier(0.11, 0, 0.5, 0) : Easing.in(Easing.quad);

/*
 * Springs (Dec 28 sweep, "is the animation smooth?"): Reanimated 4's withSpring weighs 4 unless told otherwise, where
 * Reanimated 3 and React Native's own Animated.spring weigh 1. A spring given only damping and stiffness, set to
 * settle with no wobble at a weight of 1, ran about 16% past its mark and came back. So every withSpring here says its
 * mass, and to settle without a wobble needs damping of at least 2 x sqrt(stiffness x mass).
 */
