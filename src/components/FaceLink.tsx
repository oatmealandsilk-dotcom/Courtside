import React from 'react';
import { Pressable } from 'react-native';

import { openPlayer } from '@/features/navigation/openPlayer';
import { useTappableFaces } from '@/features/people/discoverPeople';
import { useMyId } from '@/store/AppContext';
import { PRESS_DIM } from '@/theme/press';

/**
 * A person's picture that opens their profile, as the name beside it already does (discoverPeople's TAPPABLE_FACES):
 * a discussion card's picture, say, whose card itself opens the thread. The picture is unchanged; only a tap on it goes
 * to the person (with a finger-sized reach round a small picture). Switch off, or nobody to open: just the picture.
 */
export function FaceLink({ userId, name, children }: { userId?: string; name?: string; children: React.ReactNode }) {
  const on = useTappableFaces();
  const me = useMyId();
  if (!on || !userId) return <>{children}</>;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={name ? `Open ${name}'s profile` : 'Open profile'} hitSlop={7} onPress={() => openPlayer(userId, me)} style={({ pressed }) => (pressed ? { opacity: PRESS_DIM } : null)}>
      {children}
    </Pressable>
  );
}
