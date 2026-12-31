import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRoute } from 'expo-router';
import { VideoView, type VideoPlayer } from 'expo-video';
import { Image as ExpoImage } from 'expo-image';
import Animated, { FadeOut } from 'react-native-reanimated';

import Home from './(tabs)/index';
import { GlassHoldContext } from '@/components/ui/Glass';
import { keepReelIds, markReelClosed, markReelOpen, onClipCovered, onClipFirstFrame, onClipPlaying, onReelClipReady, takeReelIds, type ReelBridge } from '@/features/feed/reelHandOver';
import { EDGE, MOVE_IN_PARAM, MoveInEdge, useMoveInSteady } from '@/features/motion/moveIn';
import { PageSwipeBack } from '@/components/PageSwipeBack';
import { goBack } from '@/lib/goBack';
import { cropLayer, WIDE_SHAPE, wideBoxIn } from '@/lib/crop';
import { SIM_DRIVER, simLog } from '@/lib/simDriver';
import { useTheme } from '@/theme/ThemeProvider';
import { useApp } from '@/store/AppContext';
import { keepShown, personPosts } from '@/features/posts/personPosts';
import { reelIdsFrom } from '@/features/posts/openTile';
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
  const params = useLocalSearchParams<{ ids?: string; start?: string; of?: string; [MOVE_IN_PARAM]?: string }>();
  const app = useApp();
  const moved = params[MOVE_IN_PARAM] === '1';
  const ids = useRef<string[] | null>(null);
  const bridge = useRef<ReelBridge | null>(null);
  if (!ids.current) {
    // Moved in from a card (features/motion/moveIn): its list was handed over at the tap (reelHandOver), not in the address,
    // with what the card showed (the bridge, below).
    const list = (params.ids ?? '').split(',').filter(Boolean);
    const handed = takeReelIds(params.start);
    // (`of`, openPost since Dec 1: a clip opened from a notification, Saved, Search, a chat: its author's clips round it.)
    const theirs = !handed && !list.length && params.of && params.start
      ? reelIdsFrom(keepShown(personPosts(app.posts, app.currentUserId, params.of, 'own', params.start), { users: app.users, me: app.currentUserId, followingIds: app.followingIds, blockedIds: app.blockedIds, mutedIds: app.mutedIds, person: params.of, start: params.start }), params.start)
      : [];
    ids.current = handed?.ids ?? (list.length ? list : theirs.length ? theirs : params.start ? [params.start] : []);
    bridge.current = moved && Platform.OS === 'ios' ? handed?.bridge ?? null : null;
  }
  const { key: page } = useRoute();
  useEffect(() => keepReelIds(page, ids.current ?? []), [page]);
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
  // A tab tapped from it (instantExit): iOS runs a moved-in page's own close whatever the stack says, so this page slides
  // off to the right over the tab coming in, for about 3 frames (50 ms), the tab drawn under it from the first. It is not
  // hidden: hidden before it goes, the page under it is not drawn yet (a blank page for 0.2 s, then the card see-through
  // over the tab); hidden as it goes, the stack takes it before the change lands (no effect). Simulator proof, Nov 30.
  return (
    // Moved in: a dark ground (a clip's), so nothing light ever shows round the picture as it grows or shrinks.
    <View style={[StyleSheet.absoluteFill, { backgroundColor: moved && Platform.OS === 'ios' ? '#000' : colors.bg }]}>
      {moved ? <MoveInEdge /> : null}
      {/* Back by a drag to the right from anywhere on the clip, as Instagram's reels (Dec 14, owner: "Swiping right here
          should take you out of full screen"); up and down still page the clips. Moved in (Apple's zoom), iOS's own close
          starts only at the left edge (MoveInEdge, which stays), so the page takes the drag itself, beyond that edge, on
          every iPhone, and Back then shrinks it into its card; opened as any page, iOS 26 and later go back from anywhere
          by themselves and older iPhones get the app's own (PageSwipeBack); the website, its own with touch. */}
      <PageSwipeBack onBack={goBack} own={moved} edge={moved ? EDGE : undefined}>
        <GlassHoldContext.Provider value={moved && !steady}>
          <Home scope={{ ids: ids.current, start: params.start, reel: true }} />
        </GlassHoldContext.Provider>
        {bridged && bridge.current ? <Bridge bridge={bridge.current} /> : null}
      </PageSwipeBack>
    </View>
  );
}

/** The card's picture, as the reel's own clip page lays its clip out (ClipPlayback: full screen, a wide clip in a band; the crop). */
function Bridge({ bridge }: { bridge: ReelBridge }) {
  const { width, height } = useWindowDimensions();
  const fit = bridge.landscape && !bridge.boxed ? 'contain' : 'cover';
  const picture = bridge.player
    ? <VideoView player={bridge.player} style={StyleSheet.absoluteFill} contentFit={fit} nativeControls={false} allowsPictureInPicture={false} />
    : bridge.cover
      ? <ExpoImage source={{ uri: bridge.cover }} style={StyleSheet.absoluteFill} contentFit={fit} cachePolicy="memory-disk" transition={0} accessible={false} />
      : null;
  return (
    <Animated.View pointerEvents="none" exiting={BRIDGE_OUT} style={[StyleSheet.absoluteFill, styles.ground]}>
      <View style={bridge.boxed ? wideBoxIn({ w: width, h: height }) : StyleSheet.absoluteFill}><View style={cropLayer(bridge.crop, bridge.boxed ? WIDE_SHAPE : width / height)}>{picture}</View></View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ground: { backgroundColor: '#000' },
});
