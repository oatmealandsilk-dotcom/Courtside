import React, { useRef } from 'react';
import { Platform, Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { NO_SELECT, SEE_BIGGER, faceIn, zoomFrom } from '@/features/profile/faceIn';
import { PRESS_DIM } from '@/theme/press';

/** Longer than on a profile page (HoldToZoomAvatar), where a tap does nothing: here a slow tap still opens the person. */
export const FACE_HOLD_MS = 400;

interface Props extends Omit<PressableProps, 'onLongPress' | 'delayLongPress' | 'children' | 'style'> {
  /**
   * The picture sits inside a bigger button (a row, a post's header) that already says who it is: a screen reader and
   * the Tab key pass over the picture. Give it the row's own `onPress`, as it takes the finger from the row.
   */
  nested?: boolean;
  style?: StyleProp<ViewStyle>;
  /** The Avatar. */
  children: React.ReactNode;
}

/**
 * Somebody's picture that a tap opens and a hold shows big (Dec 30, owner: "Clicking holding pfp should allow u to see it
 * like on instagram"): the big round copy of features/profile/photoZoom, which stays until it is tapped away. FaceLink
 * does the same for the faces it wraps. Not where a hold already has a menu of its own (a chat on Messages).
 */
export function HoldFace({ nested = false, style, children, ...props }: Props) {
  const ref = useRef<View>(null);
  const see = (spoken = false) => zoomFrom(ref.current, faceIn(children), spoken);
  return (
    <Pressable
      {...(nested
        ? { accessible: false, tabIndex: -1 as const }
        : { accessibilityActions: SEE_BIGGER, onAccessibilityAction: (e) => { if (e.nativeEvent.actionName === 'longpress') see(true); } } as PressableProps)}
      {...props}
      onLongPress={() => see()}
      delayLongPress={FACE_HOLD_MS}
      pointerEvents="box-only"
      style={({ pressed }) => [Platform.OS === 'web' && NO_SELECT, style, pressed && { opacity: PRESS_DIM }]}
    >
      <View ref={ref} collapsable={false} style={hug}>{children}</View>
    </Pressable>
  );
}

/** Just round the picture, whatever its row stretches the button to: what is measured is where the picture is. */
const hug = { alignSelf: 'flex-start' } as const;
