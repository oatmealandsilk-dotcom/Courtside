import React, { useEffect } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors } from '@/theme';
import { EASE_OUT } from '@/theme/motion';

/**
 * The arrow on a row that opens under itself (a Help question, an admin's rating): it turns over as the row opens, in
 * step with the fold, rather than swapping from down to up in one frame. With Reduce Motion on, it is simply turned.
 */
export function FoldChevron({ open, size = 16, color = colors.textFaint }: { open: boolean; size?: number; color?: string }) {
  const still = useReducedMotion();
  const turn = useSharedValue(open ? 1 : 0);
  useEffect(() => { turn.value = still ? (open ? 1 : 0) : withTiming(open ? 1 : 0, { duration: 240, easing: EASE_OUT }); }, [open, still, turn]);
  const look = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 180}deg` }] }));
  return <Animated.View style={look}><Ionicons name="chevron-down" size={size} color={color} /></Animated.View>;
}
