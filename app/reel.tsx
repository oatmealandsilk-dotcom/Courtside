import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { VideoView, type VideoPlayer } from 'expo-video';
import { Image as ExpoImage } from 'expo-image';
import Animated, { FadeOut, runOnJS, runOnUI, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import Home from './(tabs)/index';
import { GlassHoldContext } from '@/components/ui/Glass';
import { markReelClosed, markReelOpen, onClipCovered, onClipFirstFrame, onClipPlaying, onReelClipReady, takeReelIds, type ReelBridge } from '@/features/feed/reelHandOver';
import { MOVE_IN_PARAM, MoveInEdge, useMoveInSteady } from '@/features/motion/moveIn';
import { cropLayer } from '@/lib/crop';
import { instantExitNow } from '@/features/navigation/instantExit';
import { SIM_DRIVER, simLog } from '@/lib/simDriver';
import { useTheme } from '@/theme/ThemeProvider';
import { colors } from '@/theme';

/** The card's picture leaves this long after the reel's own player can show the clip and has a frame on screen. */
const BRIDGE_AFTER_READY_MS = 200;
/** ...and goes anyway this long after the reel opened (a slow link: the reel's own cover and loading then, as today). */
const BRIDGE_MAX_MS = 1500;
const BRIDGE_OUT = FadeOut.duration(120);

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
  const moved = params[MOVE_IN_PARAM] === '1';
  const ids = useRef<string[] | null>(null);
  const bridge = useRef<ReelBridge | null>(null);
  if (!ids.current) {
    // Moved in from a card (features/motion/moveIn): its list was handed over at the tap (reelHandOver), not in the address,
    // with what the card showed (the bridge, below).
    const list = (params.ids ?? '').split(',').filter(Boolean);
    const handed = takeReelIds(params.start);
    ids.current = handed?.ids ?? (list.length ? list : params.start ? [params.start] : []);
    bridge.current = moved && Platform.OS === 'ios' ? handed?.bridge ?? null : null;
  }
  // Moved in (Apple's zoom from the card): only a swipe from the left edge shrinks it back, so paging the clips up and
  // down never does (MoveInEdge, below); and its glass (the back chevron, the sound disc) is a plain fill until it is at
  // rest, never glass being scaled (Oct 17: glass under a moving parent can turn see-through and stay that way).
  const steady = useMoveInSteady(moved);
  useEffect(() => { if (SIM_DRIVER && moved) simLog(`[move-in] reel steady ${steady ? 1 : 0}`); }, [steady, moved]);
  // While it is up, the card it grew out of holds its player on its frame, and takes the frame this reel stops on.
  useEffect(() => {
    if (!moved || !params.start) return undefined;
    const id = params.start;
    markReelOpen(id);
    return () => markReelClosed(id);
  }, [moved, params.start]);
  // The bridge: what the card showed (its own player, held on the frame on show, or its cover), framed as the reel frames
  // the clip, over the whole reel from its very first frame until the reel's own player can show the clip. So the page
  // that grows out of the card is the card's picture growing (simulator proof, Nov 30: a blank page grew, the clip popping
  // in as it landed), and the reel's own picture takes over on that same moment.
  const [bridged, setBridged] = useState(!!bridge.current);
  useEffect(() => {
    const b = bridge.current;
    if (!b) return undefined;
    // Its player can play the clip (its cover going) and its picture has a frame on screen: both, then a moment for the
    // frame it waits on to be the one drawn.
    let t: ReturnType<typeof setTimeout> | null = null;
    let ready = false;
    let framed = false;
    let done = false;
    // The reel's own player waits on the card's frame (where it starts) until the bridge lifts, then plays on: the picture
    // under the bridge is then the very frame on it, never a moment further on.
    let held: VideoPlayer | null = null;
    const lift = (why: string) => {
      if (done) return;
      done = true;
      if (SIM_DRIVER) simLog(`[move-in] bridge off ${why}`);
      setBridged(false);
      if (held) { try { held.play(); } catch { /* let go */ } }
    };
    const offPlaying = onClipPlaying((uri, from) => {
      if (uri !== b.uri || from === b.player || done) return;
      held = from;
      try { from.pause(); } catch { /* let go */ }
    });
    // Stopped meanwhile (swiped on to the next clip, a page over it): not started again here.
    const offStopped = onClipCovered((uri, _time, from) => { if (from && from === held) held = null; });
    const check = () => { if (ready && framed && !t) t = setTimeout(() => lift('ready'), BRIDGE_AFTER_READY_MS); };
    const offReady = onReelClipReady((uri) => { if (uri === b.uri) { ready = true; check(); } });
    const offFrame = onClipFirstFrame((uri) => { if (uri === b.uri) { framed = true; check(); } });
    const cap = setTimeout(() => lift('max'), BRIDGE_MAX_MS);
    if (SIM_DRIVER) simLog(`[move-in] bridge on ${b.player ? 'player' : 'cover'}`);
    return () => { done = true; offPlaying(); offStopped(); offReady(); offFrame(); clearTimeout(cap); if (t) clearTimeout(t); };
  }, []);
  // A tab tapped from it (instantExit): iOS runs a moved-in page's own close whatever the stack says (with the card off
  // screen, a slide), so this page goes see-through as it is taken away (its screen is see-through already:
  // app/_layout.tsx) and the tab under it is all that shows, as with every page. Only this page, and only as it goes:
  // its removal waits until the phone has drawn it see-through (a frame or so), then goes on. Never earlier (the page
  // under it is not drawn until the close starts: a blank page for a moment, simulator proof, Nov 30), never later (set
  // in the same moment as the removal, iOS slid the reel away still drawn: the removal takes it before the change lands),
  // and never another reel (one opened meanwhile).
  const navigation = useNavigation();
  const shown = useSharedValue(1);
  const shownStyle = useAnimatedStyle(() => ({ opacity: shown.value }));
  useEffect(() => {
    if (!moved || Platform.OS !== 'ios') return undefined;
    let going = false;
    type Leaving = { preventDefault: () => void; data: { action: Parameters<typeof navigation.dispatch>[0] } };
    return navigation.addListener('beforeRemove', (e: Leaving) => {
      if (going || !instantExitNow()) return;
      going = true;
      e.preventDefault();
      let done = false;
      const go = () => {
        if (done) return;
        done = true;
        clearTimeout(cap);
        if (SIM_DRIVER) simLog('[move-in] reel leaves at once (tab)');
        navigation.dispatch(e.data.action);
      };
      const cap = setTimeout(go, 150);
      runOnUI(() => {
        'worklet';
        shown.value = 0;
        runOnJS(go)();
      })();
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    // Moved in: a dark ground (a clip's), so nothing light ever shows round the picture as it grows or shrinks.
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: moved && Platform.OS === 'ios' ? '#000' : colors.bg }, shownStyle]}>
      {moved ? <MoveInEdge /> : null}
      <GlassHoldContext.Provider value={moved && !steady}>
        <Home scope={{ ids: ids.current, start: params.start, reel: true }} />
      </GlassHoldContext.Provider>
      {bridged && bridge.current ? <Bridge bridge={bridge.current} /> : null}
    </Animated.View>
  );
}

/** The card's picture, as the reel's own clip page lays its clip out (ClipPlayback: full screen, a wide clip in a band; the crop). */
function Bridge({ bridge }: { bridge: ReelBridge }) {
  const fit = bridge.landscape ? 'contain' : 'cover';
  const picture = bridge.player
    ? <VideoView player={bridge.player} style={StyleSheet.absoluteFill} contentFit={fit} nativeControls={false} allowsPictureInPicture={false} />
    : bridge.cover
      ? <ExpoImage source={{ uri: bridge.cover }} style={StyleSheet.absoluteFill} contentFit={fit} cachePolicy="memory-disk" transition={0} accessible={false} />
      : null;
  return (
    <Animated.View pointerEvents="none" exiting={BRIDGE_OUT} style={[StyleSheet.absoluteFill, styles.ground]}>
      <View style={cropLayer(bridge.crop)}>{picture}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ground: { backgroundColor: '#000' },
});
