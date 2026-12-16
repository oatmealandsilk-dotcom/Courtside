import { Platform } from 'react-native';
import { Easing } from 'react-native-reanimated';

/*
 * The curves an entering or leaving animation plays on (a FadeInDown's .easing()), sweep Dec 15. A browser plays
 * those as CSS, which takes a cubic-bezier only: Easing.out(Easing.cubic) there played straight through, with a
 * warning in the console each time. So on the website they are the same curves as cubic-bezier points; on the phone,
 * exactly the curves they have always been.
 */

/** Ease-out cubic: quick, then settling. */
export const EASE_OUT_CUBIC = Platform.OS === 'web' ? Easing.bezier(0.33, 1, 0.68, 1) : Easing.out(Easing.cubic);
/** Ease-in quad: a soft start, for something leaving. */
export const EASE_IN_QUAD = Platform.OS === 'web' ? Easing.bezier(0.11, 0, 0.5, 0) : Easing.in(Easing.quad);
