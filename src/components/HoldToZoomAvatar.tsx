import React, { useRef } from 'react';
import { Platform, Pressable, View, type AccessibilityActionEvent, type StyleProp, type ViewStyle } from 'react-native';

import { Avatar } from '@/components/ui';
import { NO_SELECT, SEE_BIGGER, zoomFrom } from '@/features/profile/faceIn';

/** How long a hold takes to bring the big picture up: well under the phone's usual long press, so it answers quickly. */
const HOLD_MS = 250;

interface Props {
  name: string;
  seed: string;
  uri?: string;
  size: number;
  /** The coach badge on the small picture (never on the big one: the badge is not the photo). */
  ring?: boolean;
  /** The small picture's own disc colour; the big one is drawn the same. */
  fill?: string;
  /** Where the picture sits in its row or column (alignSelf and the like). */
  style?: StyleProp<ViewStyle>;
}

/**
 * The picture at the top of a profile, which grows into a big round copy of
 * itself when it is held, and stays until it is tapped away
 * (features/profile/photoZoom, PhotoZoomHost). A tap
 * does nothing, as before: only the hold is new. With no photo, the initials
 * disc grows the same way, so a hold always answers.
 *
 * On the website a press and hold with the mouse does it too, and a click
 * anywhere puts it back. Nothing inside takes the press, so a
 * browser never starts dragging the photo or selecting the initials instead.
 */
export function HoldToZoomAvatar({ name, seed, uri, size, ring = false, fill, style }: Props) {
  const ref = useRef<View>(null);
  const open = (spoken: boolean) => zoomFrom(ref.current, { name, seed, uri, fill, size }, spoken);

  return (
    <Pressable
      ref={ref}
      onLongPress={() => open(false)}
      delayLongPress={HOLD_MS}
      pointerEvents="box-only"
      // Not a stop on the website's Tab key (there is nothing for a key to do here); the screen reader's action below.
      focusable={Platform.OS === 'web' ? false : undefined}
      accessibilityRole="image"
      accessibilityLabel={`${name} profile photo`}
      accessibilityHint="Hold to see the photo bigger"
      accessibilityActions={SEE_BIGGER}
      onAccessibilityAction={(e: AccessibilityActionEvent) => { if (e.nativeEvent.actionName === 'longpress') open(true); }}
      style={[{ width: size, height: size, borderRadius: size / 2 }, Platform.OS === 'web' && NO_SELECT, style]}
    >
      <Avatar name={name} seed={seed} uri={uri} size={size} ring={ring} style={fill ? { backgroundColor: fill } : undefined} />
    </Pressable>
  );
}
