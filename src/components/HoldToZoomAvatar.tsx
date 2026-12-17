import React, { useEffect, useRef } from 'react';
import { Platform, Pressable, View, type AccessibilityActionEvent, type StyleProp, type ViewStyle } from 'react-native';

import { Avatar } from '@/components/ui';
import { openPhotoZoom, releasePhotoZoom } from '@/features/profile/photoZoom';

/** How long a hold takes to bring the big picture up: well under the phone's usual long press, so it answers quickly. */
const HOLD_MS = 250;

const ACTIONS = [{ name: 'longpress', label: 'See the photo bigger' }];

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
 * itself while it is held (features/profile/photoZoom, PhotoZoomHost). A tap
 * does nothing, as before: only the hold is new. With no photo, the initials
 * disc grows the same way, so a hold always answers.
 *
 * On the website a press and hold with the mouse does it too, and letting go
 * (or a click anywhere) puts it back. Nothing inside takes the press, so a
 * browser never starts dragging the photo or selecting the initials instead.
 */
export function HoldToZoomAvatar({ name, seed, uri, size, ring = false, fill, style }: Props) {
  const ref = useRef<View>(null);
  // Still down: a hold let go before the picture was measured opens nothing.
  const down = useRef(false);
  // The page going while it is held (it never hears the finger lift): the big picture goes with it.
  useEffect(() => () => { if (down.current) releasePhotoZoom(); }, []);

  const open = (mode: 'hold' | 'tap') => {
    const node = ref.current;
    if (!node) return;
    node.measureInWindow((x, y, width, height) => {
      if (mode === 'hold' && !down.current) return;
      if (!(width > 0 && height > 0)) return;
      openPhotoZoom({ from: { x, y, width, height }, name, seed, uri, fill, mode });
    });
  };

  return (
    <Pressable
      ref={ref}
      onPressIn={() => { down.current = true; }}
      onPressOut={() => { down.current = false; releasePhotoZoom(); }}
      onLongPress={() => open('hold')}
      delayLongPress={HOLD_MS}
      pointerEvents="box-only"
      // Not a stop on the website's Tab key (there is nothing for a key to do here); the screen reader's action below.
      focusable={Platform.OS === 'web' ? false : undefined}
      accessibilityRole="image"
      accessibilityLabel={`${name} profile photo`}
      accessibilityHint="Hold to see the photo bigger"
      accessibilityActions={ACTIONS}
      onAccessibilityAction={(e: AccessibilityActionEvent) => { if (e.nativeEvent.actionName === 'longpress') open('tap'); }}
      style={[{ width: size, height: size, borderRadius: size / 2 }, Platform.OS === 'web' && noSelect, style]}
    >
      <Avatar name={name} seed={seed} uri={uri} size={size} ring={ring} style={fill ? { backgroundColor: fill } : undefined} />
    </Pressable>
  );
}

/** The website: a held mouse never selects the initials. */
const noSelect = { userSelect: 'none' } as unknown as ViewStyle;
