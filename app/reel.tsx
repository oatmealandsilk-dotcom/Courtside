import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { VideoView, type VideoPlayer } from 'expo-video';
import { Image as ExpoImage } from 'expo-image';
import Animated, { FadeOut } from 'react-native-reanimated';

import Home from './(tabs)/index';
import { GlassHoldContext } from '@/components/ui/Glass';
import { markReelClosed, markReelOpen, onClipCovered, onClipFirstFrame, onClipPlaying, onReelClipReady, takeReelIds, type ReelBridge } from '@/features/feed/reelHandOver';
import { MOVE_IN_PARAM, MoveInEdge, useMoveInSteady } from '@/features/motion/moveIn';
import { cropLayer } from '@/lib/crop';
import { SIM_DRIVER, simLog } from '@/lib/simDriver';
import { useTheme } from '@/theme/ThemeProvider';
import { colors } from '@/theme';

/** The card's picture leaves this long after the reel's own player can show the clip and has a frame on screen. */
const BRIDGE_AFTER_READY_MS = 200;
/** ...and goes anyway this long after the reel opened (a slow link: the reel's own cover and loading then, as today). */
const BRIDGE_MAX_MS = 1500;
/**
 * ...or this long, when the card was playing the clip's small copy (bridge.small): the reel's sharp file is not on the
 * phone yet (the card never fetched it), so on an ordinary link its first moments take longer than 1.5 s, and lifting
 * then showed the clip's cover (its very start) for a moment before it played on from the card's frame (simulator, 20
 * Mbps, Nov 30). Held on the card's frame instead, the reel plays on from that very frame once it can.
 */
const BRIDGE_MAX_SMALL_MS = 4000;
/** ...and the reel's own picture moving on under it, at most this long. */
const HAND_OVER_MS = 800;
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
    // After a card that played the small copy (b.small): the moment the card was on, which the reel's sharp player seeks
    // to (clipResume) and must have in hand before the bridge lifts. Its "ready" can come while that seek is still
    // fetching (the sharp file is not on the phone), and lifting then showed the clip's first frame for most of a second
    // before the card's moment came in (simulator, Nov 30). The card's own picture stays meanwhile, within the cap.
    let cardAt: number | null = null;
    if (b.small) { try { cardAt = b.player?.currentTime ?? null; } catch { cardAt = null; } }
    let poll: ReturnType<typeof setTimeout> | null = null;
    const inHand = () => {
      if (cardAt === null) return true;
      const p = held;
      if (!p) return false;
      try { return p.status === 'readyToPlay' && Math.abs(p.currentTime - cardAt) < 0.3 && p.bufferedPosition >= p.currentTime + 0.25; } catch { return true; }
    };
    const lift = (why: string) => {
      if (done) return;
      done = true;
      if (SIM_DRIVER) {
        let at = '';
        try { at = held ? ` reel at ${held.currentTime.toFixed(2)} in hand to ${held.bufferedPosition.toFixed(2)}${cardAt !== null ? ` card at ${cardAt.toFixed(2)}` : ''}` : ' no reel player'; } catch { /* gone */ }
        simLog(`[move-in] bridge off ${why}${at}`);
      }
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
    const check = () => {
      if (!ready || !framed || t || done) return;
      if (!inHand()) { if (!poll) poll = setTimeout(() => { poll = null; check(); }, 100); return; }
      if (cardAt === null || !held) { t = setTimeout(() => lift('ready'), BRIDGE_AFTER_READY_MS); return; }
      // After a small copy: the reel's player plays on under the card's frame first, and the frame lifts once its own
      // picture has moved on from the card's moment (its seek there done), never showing the frame it waited on before
      // the seek (a moment earlier, simulator Nov 30). At most HAND_OVER_MS.
      const p = held;
      const from = cardAt;
      const startedAt = Date.now();
      try { p.play(); } catch { /* let go */ }
      const moved = () => {
        let on = true;
        try { on = p.currentTime >= from + 0.06; } catch { /* gone */ }
        if (on || Date.now() - startedAt > HAND_OVER_MS) lift('ready');
        else t = setTimeout(moved, 33);
      };
      t = setTimeout(moved, 33);
    };
    const offReady = onReelClipReady((uri) => { if (uri === b.uri) { ready = true; check(); } });
    const offFrame = onClipFirstFrame((uri) => { if (uri === b.uri) { framed = true; check(); } });
    const cap = setTimeout(() => lift('max'), b.small && b.player ? BRIDGE_MAX_SMALL_MS : BRIDGE_MAX_MS);
    if (SIM_DRIVER) simLog(`[move-in] bridge on ${b.player ? 'player' : 'cover'}${b.small ? ' (small copy)' : ''}`);
    return () => { done = true; offPlaying(); offStopped(); offReady(); offFrame(); clearTimeout(cap); if (t) clearTimeout(t); if (poll) clearTimeout(poll); };
  }, []);
  // A tab tapped from it (instantExit): iOS runs a moved-in page's own close whatever the stack says, so this page slides
  // off to the right over the tab coming in, for about 3 frames (50 ms), the tab drawn under it from the first. It is not
  // hidden: hidden before it goes, the page under it is not drawn yet (a blank page for 0.2 s, then the card see-through
  // over the tab); hidden as it goes, the stack takes it before the change lands (no effect). Simulator proof, Nov 30.
  return (
    // Moved in: a dark ground (a clip's), so nothing light ever shows round the picture as it grows or shrinks.
    <View style={[StyleSheet.absoluteFill, { backgroundColor: moved && Platform.OS === 'ios' ? '#000' : colors.bg }]}>
      {moved ? <MoveInEdge /> : null}
      <GlassHoldContext.Provider value={moved && !steady}>
        <Home scope={{ ids: ids.current, start: params.start, reel: true }} />
      </GlassHoldContext.Provider>
      {bridged && bridge.current ? <Bridge bridge={bridge.current} /> : null}
    </View>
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
