import React from 'react';
import { View } from 'react-native';

import { Fold, type FoldTogether, type FoldTrack } from './Fold';

/** With `unclip`, the room kept round the contents for a card's soft shadow (the `lift`: 2px down, 10px soft). */
const SHADOW_ROOM = 12;

/**
 * Opens and closes its contents with an eased height and fade, instead of
 * snapping into place. One open from the start is simply there on the first
 * frame.
 *
 * Built on Fold (Oct 23): its contents are built only while open (and while
 * closing), so every opening is a fresh view whose only resting look is the
 * open one, and at rest it is said by a plain style. An iPhone that drops a
 * settled animation value can then never fold an open form shut while you
 * type in it. Everything put in a Collapse is held by its page, so nothing is
 * lost while it is shut.
 *
 * It runs on the animation thread (Reanimated), so a busy moment in the app
 * (setup saving, the keyboard coming up) never makes it stutter.
 */
export function Collapse({ open, children, unclip = false, duration = 260, closeDuration, together, track }: {
  open: boolean;
  children: React.ReactNode;
  /**
   * Leave room round the contents for a card's soft shadow (Oct 22). The fold
   * still clips while it moves, but the shadow sits inside it the whole time, so
   * it never appears all at once when the open ends or is cut the moment a close
   * starts. The room is taken back with negative margins, so the page's spacing
   * is unchanged.
   */
  unclip?: boolean;
  duration?: number;
  /** As Fold's: shut in step with another one opening. */
  closeDuration?: number;
  /** As Fold's: starts in the same frame as the others given it. */
  together?: FoldTogether;
  /** As Fold's: its progress and height, for what moves with it. */
  track?: FoldTrack;
}) {
  const room = unclip ? SHADOW_ROOM : 0;
  // Always there, as the old fold was (shut, at no height), so a parent's gap round it is unchanged.
  // Its room lies over its neighbours, so it never takes a touch meant for them (Dec 28: on the profile of someone you
  // have a streak with, it covered the follower counts, and tapping them did nothing).
  return (
    <View pointerEvents="box-none">
      <Fold open={open} room={room} duration={duration} closeDuration={closeDuration} together={together} track={track} style={room ? { marginHorizontal: -room } : undefined}>
        {room ? <View pointerEvents="box-none" style={{ padding: room }}>{children}</View> : children}
      </Fold>
    </View>
  );
}
