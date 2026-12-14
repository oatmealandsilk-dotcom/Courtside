import { Easing, FadeIn } from 'react-native-reanimated';

/** A review or a result added while you look fades in where it lands; the ones there on arrival just show. */
export const ARRIVE = FadeIn.duration(240).easing(Easing.bezier(0.33, 1, 0.68, 1));
