import React, { useEffect, useRef } from 'react';
import Reanimated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

/**
 * The save ribbon in a row of post buttons. As it fills it grows a touch and settles, the way the heart answers a like;
 * taking a save back only empties it. Nothing plays when a saved post first comes on screen, only when it changes.
 */
export function SaveMark({ saved, size, color }: { saved: boolean; size: number; color: string }) {
  const pop = useSharedValue(1);
  const was = useRef(saved);
  useEffect(() => {
    if (saved && !was.current) pop.value = withSequence(withTiming(1.18, { duration: 90 }), withTiming(1, { duration: 150 }));
    was.current = saved;
  }, [saved, pop]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <Reanimated.View style={animated}>
      <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={size} color={color} />
    </Reanimated.View>
  );
}
