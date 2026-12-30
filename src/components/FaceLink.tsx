import React, { useRef } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { openPlayer } from '@/features/navigation/openPlayer';
import { useTappableFaces } from '@/features/people/discoverPeople';
import { NO_SELECT, SEE_BIGGER, faceIn, zoomFrom } from '@/features/profile/faceIn';
import { useMyId } from '@/store/AppContext';
import { PRESS_DIM } from '@/theme/press';

/**
 * A person's picture that opens their profile, as the name beside it already does (discoverPeople's TAPPABLE_FACES):
 * a discussion card's picture, say, whose card itself opens the thread. The picture is unchanged; only a tap on it goes
 * to the person (with a finger-sized reach round a small picture). Switch off, or nobody to open: just the picture.
 * Held, the picture grows big in the middle of the screen (Dec 30, owner; features/profile/photoZoom).
 * In a row that has a menu of its own when held (a chat on Messages), `onLongPress` is that menu: the picture takes the
 * finger, so the row never hears the hold (sweep Dec 29: letting go opened the profile instead).
 */
export function FaceLink({ userId, name, onLongPress, children }: { userId?: string; name?: string; onLongPress?: () => void; children: React.ReactNode }) {
  const on = useTappableFaces();
  const me = useMyId();
  const ref = useRef<View>(null);
  if (!on || !userId) return <>{children}</>;
  const see = (spoken = false) => zoomFrom(ref.current, faceIn(children), spoken);
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={name ? `Open ${name}'s profile` : 'Open profile'} hitSlop={7} onPress={() => openPlayer(userId, me)} onLongPress={onLongPress ?? (() => see())} delayLongPress={400} accessibilityActions={onLongPress ? undefined : SEE_BIGGER} onAccessibilityAction={onLongPress ? undefined : (e) => { if (e.nativeEvent.actionName === 'longpress') see(true); }} pointerEvents="box-only" style={({ pressed }) => [Platform.OS === 'web' && NO_SELECT, pressed && { opacity: PRESS_DIM }]}>
      <View ref={ref} collapsable={false} style={hug}>{children}</View>
    </Pressable>
  );
}

/** Just round the picture, so what is measured is where the picture is. */
const hug = { alignSelf: 'flex-start' } as const;
