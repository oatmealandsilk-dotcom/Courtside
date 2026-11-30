import React, { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import Home from './(tabs)/index';
import { GlassHoldContext } from '@/components/ui/Glass';
import { takeReelIds } from '@/features/feed/reelHandOver';
import { MOVE_IN_PARAM, useMoveInEdge, useMoveInSteady } from '@/features/motion/moveIn';
import { useTheme } from '@/theme/ThemeProvider';
import { colors } from '@/theme';

/**
 * A clip tapped in Activities' classic look (owner, Nov 27: "you can only enter the reel style scrolling if it is a
 * video"): the same full-screen feed as For you, starting on that clip, then the feed's other clips below it in the
 * feed's order, ending when they run out. Videos only. The list is fixed when it opens, so a like or a page arriving
 * never reshuffles it; back (the chevron, a swipe back, the browser's back) lands on the feed where it was.
 * `reel`: a video posted as a post (not as a clip) plays here as a clip too, full screen and at once, never as a
 * post's page whose video waits for a second tap (Nov 28; asReelClip in the Feed).
 */
export default function ClipReel() {
  // Hears a theme change, so its own colours never lag the page's.
  useTheme();
  const params = useLocalSearchParams<{ ids?: string; start?: string; [MOVE_IN_PARAM]?: string }>();
  const ids = useRef<string[] | null>(null);
  if (!ids.current) {
    // Moved in from a card (features/motion/moveIn): its list was handed over at the tap (reelHandOver), not in the address.
    const list = (params.ids ?? '').split(',').filter(Boolean);
    ids.current = takeReelIds(params.start) ?? (list.length ? list : params.start ? [params.start] : []);
  }
  // Moved in (Apple's zoom from the card): only a swipe from the left edge shrinks it back, so paging the clips up and
  // down never does; and its glass (the back chevron, the sound disc) is a plain fill until it is at rest, never glass
  // being scaled (Oct 17: glass under a moving parent can turn see-through and stay that way).
  const moved = params[MOVE_IN_PARAM] === '1';
  useMoveInEdge();
  const steady = useMoveInSteady(moved);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
      <GlassHoldContext.Provider value={moved && !steady}>
        <Home scope={{ ids: ids.current, start: params.start, reel: true }} />
      </GlassHoldContext.Provider>
    </View>
  );
}
