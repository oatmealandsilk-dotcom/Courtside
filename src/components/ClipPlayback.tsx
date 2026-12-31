import React, { useCallback, useContext, useEffect, useRef, useState, memo } from 'react';
import { useSoundMuted } from '@/features/feed/sound';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { Press } from '@/components/Press';
import * as haptics from '@/lib/haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, FadeOut, runOnJS, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { Image as ExpoImage } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { GlassFill, liquidGlass } from '@/components/ui/Glass';
import { useRestKey } from '@/components/ui/restMotion';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { ShadeGradient } from '@/components/ui/ShadeGradient';

import { ClipVideo } from './ClipVideo';
import { noteReelClipReady } from '@/features/feed/reelHandOver';
import { moveInSwallowsTap } from '@/features/motion/moveIn';
import { CourtSpinner } from './CourtSpinner';
import { TOP_SHADE } from './ReelCaption';
import { cropLayer, cropped, inWideBox, WIDE_SHAPE, wideBoxIn } from '@/lib/crop';
import type { MediaCrop } from '@/data/types';
import { colors, font } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { onSpaceBar } from '@/features/feed/keyboard';
import { onSide } from '@/features/feed/holdSides';
import { STAGE_ON_ANDROID } from '@/features/feed/commentStage';
import { StageChromeContext } from '@/features/feed/useStageMotion';
import { TopBandContext } from '@/features/feed/topBand';
import { usePageHeading } from '@/features/feed/pageLeaving';

/**
 * A tap this soon after the player opened is the second half of the quick double tap that opened it from a Feed card,
 * not a pause: it is let go, so the clip keeps playing (sweep Dec 15: it opened paused). The same in a browser.
 */
const OPEN_TAP_MS = 300;

/**
 * The play badge and the "2×" pill: a quick zoom and fade in (160 ms) and out
 * (120 ms) rather than blinking (Oct 22 sweep, item 24). Neither is glass.
 * Kept built while the way out plays; the same motion as the browser's.
 *
 * Built afresh for each showing and gone once hidden, and shown and still it
 * is also said by a plain style: a phone that drops the settled animation
 * values (Reanimated keeps the first frame's, or an older showing's) can then
 * never hide a badge that is up, or keep one up that has gone, on a later re-render.
 */
function Pop({ on, children }: { on: boolean; children: React.ReactNode }) {
  const v = useSharedValue(on ? 1 : 0);
  const [drawn, setDrawn] = useState(on);
  const [still, setStill] = useState(on);
  // Taken down once hidden, and only then not still: the draw that starts the way out keeps the plain
  // shown look (the way out's own values win over it as they run).
  const gone = useCallback(() => { setDrawn(false); setStill(false); }, []);
  useEffect(() => {
    if (on) {
      setDrawn(true);
      v.value = withTiming(1, { duration: 160, easing: Easing.out(Easing.quad) }, (done) => { if (done) runOnJS(setStill)(true); });
      return;
    }
    v.value = withTiming(0, { duration: 120, easing: Easing.in(Easing.quad) }, (done) => { if (done) runOnJS(gone)(); });
  }, [on, v, gone]);
  const look = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ scale: 0.8 + 0.2 * v.value }] }));
  if (!drawn && !on) return null;
  return <Animated.View pointerEvents="none" style={[look, still && Platform.OS !== 'web' && POP_SHOWN]}>{children}</Animated.View>;
}

const POP_SHOWN = { opacity: 1, transform: [{ scale: 1 }] };

/**
 * How long a clip on screen may still be fetching before the loading disc shows over its cover.
 * Until then its cover stands in for it, as on Instagram (Oct 25, owner: "I don't ever hit a video
 * that's not loaded"); a clip with no cover shows the disc at once, as before. 2.2 s since Oct 28
 * (owner: "Also rn scrolling fast on the feed I almost immediatly get hit with loading screen"):
 * a clip that is a second or two behind reads as its cover, still, not as a loading page.
 */
const SPIN_AFTER_MS = 2200;
/** The cover leaves as the clip's own first frame takes its place: a short fade, never a cut. */
const POSTER_OUT = FadeOut.duration(160);

/**
 * A clip in the feed on a phone: plays itself when it is the page on screen,
 * one tap pauses, two likes, a small disc top-right toggles the sound, and a
 * hairline along the bottom shows how far through it is.
 */
function ClipPlaybackInner({ uri, poster, active: wanted, onDeck = false, preload = false, onDoubleTap, fit = 'cover', trimStart, trimEnd, speed, volume, silent = false, bare = false, stilled = false, discInk, discPinned = false, letterbox = false, onReady, crop, held = false, onStage = false, onPaused }: {
  uri: string; poster?: string; active: boolean; preload?: boolean; onDoubleTap?: () => void; fit?: 'cover' | 'contain';
  /**
   * The swipe followed (features/feed/swipeFollow): the Feed would play this clip were it the page
   * on show. A swipe decided onto its page (pageLeaving's `heading`) then starts it at once, sound
   * and all, as it slides in, rather than once it has landed.
   */
  onDeck?: boolean;
  trimStart?: number; trimEnd?: number;
  /** The browser's Feed warming up out of sight (ClipPlayback.web). A phone builds its feed from the start, so it never is. */
  warmOnly?: boolean;
  /** The page a swipe lands on next: a browser wakes its paused player ahead of time (ClipPlayback.web). A phone's player never sleeps, so it is unused here. */
  next?: boolean;
  /**
   * A browser's clip has three seconds in hand (ClipPlayback.web). On a phone `onReady` already
   * means that: a clip there counts as ready, and starts, once its first seconds are in.
   */
  onSteady?: (onScreen: boolean) => void;
  /** The author's rate (1 is normal) and level (0–1), honoured at playback. */
  speed?: number; volume?: number;
  /** Posted without sound: plays muted and offers no way to unmute. */
  silent?: boolean;
  /** Nothing over the picture at all: no sound disc, no length line. */
  bare?: boolean;
  /** Held still by its page for as long as a finger rests on it (an Instant): not a pause the viewer chose, so no play mark. */
  stilled?: boolean;
  /**
   * Colour of the sound icon; with it the disc wears the page colour, like the
   * mark's tile. Only the feed passes it, and only the feed has the mark, the
   * disc and the phone's clock over the top of the picture, so it also brings
   * the light top shade that keeps them readable on a bright sky.
   */
  discInk?: string;
  /** Keep the sound disc showing instead of fading it — the very first reel, so it is found. */
  discPinned?: boolean;
  /** A landscape clip: the picture sits in a wide box mid-screen with black around; the disc and line keep to the screen's edges. */
  letterbox?: boolean;
  /**
   * True once the first frame is in and it can play; the feed uses this to
   * know a page is warm. False only when its player is freed, so a rebuilt
   * page is known to be fetching again (a stall mid-play is not reported).
   */
  onReady?: (ready: boolean) => void;
  /** A zoom and shift inside the frame, chosen in the editor. */
  crop?: MediaCrop;
  /** On the comments stage: plays on, shrunk above the sheet, although the comments page is on top. */
  held?: boolean;
  /** Its page is on the comments stage, held or not (a page opened over the comments holds it still): a pause the viewer chose stays. */
  onStage?: boolean;
  /** The viewer paused (true) or played (false) this clip with a tap: the Feed's top row comes back on a pause, as on Reels. */
  onPaused?: (paused: boolean) => void;
}) {
  // On show, or (the swipe followed) its page is where a decided swipe is heading.
  const heading = usePageHeading(onDeck);
  const active = wanted || heading;
  const insets = useSafeAreaInsets();
  // Under the Feed's top row the disc steps down out of its band (features/feed/topBand).
  const drop = useContext(TopBandContext);
  const styles = useThemedStyles(styleDefinitions);
  const [upright, setUpright] = useState(false);
  const [page, setPage] = useState<{ w: number; h: number } | null>(null);
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [paused, setPaused] = useState(false);
  const onPausedRef = useRef(onPaused);
  onPausedRef.current = onPaused;
  const pausedNow = useRef(paused);
  pausedNow.current = paused;
  // A pause the viewer chose (a tap, the space bar), never one the browser forced (autoplay refused).
  const togglePause = () => { const next = !pausedNow.current; pausedNow.current = next; setPaused(next); onPausedRef.current?.(next); };
  // Hold either side of a clip and it plays at double speed until you let
  // go, the way Instagram's Reels do. A hold in the middle does nothing.
  const [fast, setFast] = useState(false);
  const width = useRef(1);
  const pressX = useRef(0);
  // A press held past the long-press delay that did not start 2× (the middle,
  // or paused) is still a tap: RN drops onPress after any long press, so a
  // slightly slow tap used to neither pause nor play. Where it started, so a
  // hold that turned into a swipe is not taken for one.
  const slowTap = useRef<{ x: number; y: number } | null>(null);
  const pressAt = useRef({ x: 0, y: 0 });
  const [ready, setReadyState] = useState(false);
  // Once a clip has been ready it counts as ready: a moment of re-buffering mid-play is not a loading disc.
  // (`noteReelClipReady`: a reel moved in out of a card lifts the card's picture off it now: features/feed/reelHandOver.)
  const setReady = (ok: boolean) => { setReadyState((was) => was || ok); if (ok) { onReady?.(true); noteReelClipReady(uri); } };
  // Its player was freed: a new one starts its fetch from nothing.
  const gone = () => { broke.current = false; setFailed(false); setReadyState(false); onReady?.(false); };
  // It could not load: its cover stays up with a small note, and a tap, or coming back to its page, tries again.
  // Stopped part way instead, it holds its last frame and tries again the same two ways (`broke` covers both).
  // Trying again is a fresh player (a new key): the old one never asks for the file a second time.
  const [failed, setFailed] = useState(false);
  const broke = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const cannotPlay = (atLoad: boolean) => { broke.current = true; if (atLoad) setFailed(true); };
  const tryAgain = () => {
    broke.current = false;
    if (pausedNow.current) togglePause();
    setAttempt((n) => n + 1);
  };
  // The loading disc only for a wait you would notice: a clip with a cover shows that until then.
  const [spin, setSpin] = useState(false);
  useEffect(() => {
    if (ready || !active) { setSpin(false); return undefined; }
    const t = setTimeout(() => setSpin(true), poster ? SPIN_AFTER_MS : 0);
    return () => clearTimeout(t);
  }, [ready, active, poster]);
  // Sound on, the way a feed on a phone should be; a tap on the disc mutes it.
  // Sound is one switch for every clip; a clip posted without sound stays silent regardless.
  const [muted, setMuted] = useSoundMuted();
  const lastTap = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  // When this player opened (OPEN_TAP_MS).
  const openedAt = useRef(Date.now());
  // Swiped away or covered, a pause is forgotten; held still under a page
  // opened over the comments stage, a pause the viewer chose is kept.
  useEffect(() => { if (!active && !onStage) setPaused(false); }, [active, onStage]);
  useEffect(() => { if (active && broke.current) tryAgain(); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  // Space bar on a computer: play / pause the clip on screen.
  useEffect(() => { if (!active) return; return onSpaceBar(togglePause); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (pending.current) clearTimeout(pending.current); }, []);

  // The progress line glides between the player's reports rather than
  // stepping — each report starts a short straight run to the next one.
  const progress = useSharedValue(0);
  const onProgress = (fraction: number, _seconds: number, length: number) => {
    const step = Math.min(1, fraction + 0.2 / Math.max(0.2, length));
    progress.value = fraction < progress.value - 0.05 ? fraction : withTiming(step, { duration: 200, easing: Easing.linear });
  };
  // Scaled, not resized: a transform each frame, never a layout.
  const barStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.value }] }));

  // The sound disc is not furniture: it eases in for a moment when the clip
  // starts, fades out quickly, and comes back the same way whenever the sound
  // is toggled. (Hearing the phone's own volume buttons or silent switch needs
  // a native module the Expo Go build cannot carry — it is on the list for
  // the App Store build.)
  const disc = useSharedValue(0);
  const discTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showDisc = () => {
    disc.value = withTiming(1, { duration: 160, easing: Easing.out(Easing.quad) });
    if (discTimer.current) clearTimeout(discTimer.current);
    discTimer.current = setTimeout(() => { disc.value = withTiming(0, { duration: 140 }); }, 1800);
  };
  useEffect(() => {
    if (discPinned) { disc.value = withTiming(1, { duration: 160 }); return; }
    if (active && !silent && !bare) showDisc();
    return () => { if (discTimer.current) clearTimeout(discTimer.current); };
  }, [active, silent, bare, discPinned]); // eslint-disable-line react-hooks/exhaustive-deps
  // A feed disc also fades with the words as its own page goes onto the
  // comments stage, a pinned one too (worked out by the page: StagePage).
  const pageChrome = useContext(StageChromeContext);
  // On iOS 26 the feed's disc is glass, and glass must never fade (Oct 17): it
  // grows in from its middle and shrinks away instead, never changing its
  // opacity, and its glass is only drawn while it is there at all.
  // With Reduce Motion on it only fades (a grow and shrink is a zoom): it is
  // still glass at rest, and a plain fill only while it fades. (The app's own answer, lib/useReducedMotion: since
  // Oct 5 every phone gets the same motion, the owner's "all animation should look like the one on my phone".)
  const reduceMotion = useReducedMotion();
  const glassDisc = !!discInk && liquidGlass;
  const growDisc = glassDisc && !reduceMotion;
  const discShown = useDerivedValue(() => disc.value * (pageChrome ? pageChrome.value : 1));
  // A pinned disc rests shown, and hidden while its page is on the comments stage. On a phone it is
  // built afresh each time it comes to rest in the other look (Oct 23), so an iPhone that drops a settled
  // animation value can never leave it shrunk away (or shown over the stage) on a later re-render.
  const [discKey, bumpDisc] = useRestKey();
  const discRest = useSharedValue(-1);
  useAnimatedReaction(() => (!discPinned ? -1 : discShown.value >= 0.999 ? 1 : discShown.value <= 0.001 ? 0 : -1), (now, before) => {
    if (now < 0) return;
    if (before === null || discRest.value < 0) { discRest.value = now; return; }
    if (now !== discRest.value) { discRest.value = now; runOnJS(bumpDisc)(); }
  }, [discPinned]);
  const discStyle = useAnimatedStyle(() => (growDisc
    ? { opacity: 1, transform: [{ scale: discShown.value }] }
    : { opacity: discShown.value, transform: [{ scale: 0.86 + 0.14 * disc.value }] }), [growDisc]);
  // Android draws the feed's videos on a texture, the one surface that can
  // shrink and move smoothly onto the comments stage (a slight battery cost).
  // A plain full-screen clip (a story, a hit) keeps the lighter surface: nothing clips or scales it.
  const surfaceType = Platform.OS === 'android' ? (STAGE_ON_ANDROID && discInk ? 'textureView' as const : 'surfaceView' as const) : undefined;

  const tap = () => {
    // The lift of a swipe back on a page that moved in (it follows the finger), not a tap (features/motion/moveIn).
    if (moveInSwallowsTap()) return;
    // The rest of the double tap that opened it (OPEN_TAP_MS).
    if (Date.now() - openedAt.current < OPEN_TAP_MS) return;
    // One tap plays or pauses, two likes. The pause waits out the double-tap
    // window, or every like would also stop the video.
    const now = Date.now();
    if (onDoubleTap && now - lastTap.current < 280) {
      lastTap.current = 0;
      if (pending.current) { clearTimeout(pending.current); pending.current = null; }
      onDoubleTap();
      return;
    }
    lastTap.current = now;
    if (pending.current) clearTimeout(pending.current);
    pending.current = setTimeout(() => { pending.current = null; if (broke.current) tryAgain(); else togglePause(); }, onDoubleTap ? 280 : 0);
  };

  // Landscape: a wide video whole, with black around. An upright one given the wide frame (or one zoomed in the editor) shows
  // only what that frame kept, as everywhere else it is drawn. Its cover says which it is: a phone can report a wide recording
  // as an upright one (MediaPostPage's onSize).
  const boxed = letterbox && inWideBox(upright ? 0.5 : 0, crop);
  const wideFit = !letterbox ? fit : boxed ? 'cover' as const : 'contain' as const;
  // A cropped clip is laid out by the shape of the place it fills (lib/crop's clipIn): the screen's until that is measured.
  const measure = (e: LayoutChangeEvent) => { const { width: w, height: h } = e.nativeEvent.layout; setPage((was) => (was && was.w === w && was.h === h ? was : { w, h })); };
  const shape = page && page.w > 0 && page.h > 0 ? page.w / page.h : screenW / screenH;

  // Pages either side stay mounted so their first frame is ready to go.
  if (!active && !preload) return <View style={StyleSheet.absoluteFill} />;
  // The clip's cover, over the player and under everything else (the caption, the buttons, the
  // disc), from the moment the page is built until the clip can play: a page whose clip is still
  // fetching looks whole, never blank. The Feed fetches covers ten pages ahead (postersAhead), so
  // it is already on the phone. Inside the crop, so it sits exactly where the picture will.
  const posterLayer = (!ready || failed) && poster ? (
    <Animated.View key="poster" exiting={POSTER_OUT} pointerEvents="none" style={StyleSheet.absoluteFill}>
      <ExpoImage accessibilityIgnoresInvertColors source={{ uri: poster }} style={StyleSheet.absoluteFill} contentFit={wideFit} cachePolicy="memory-disk" onLoad={letterbox ? (e) => { if (e.source.height > e.source.width) setUpright(true); } : undefined} />
    </Animated.View>
  ) : null;
  return (
    <View style={StyleSheet.absoluteFill} onLayout={!letterbox && cropped(crop) ? measure : undefined}>
      {letterbox ? (
        <View style={styles.wideFrame} onLayout={measure}><View style={boxed && page ? wideBoxIn(page) : StyleSheet.absoluteFill}><View style={cropLayer(crop, boxed && page ? WIDE_SHAPE : undefined)}>
          <ClipVideo key={attempt} uri={uri} poster={poster} active={active} muted={muted || silent || !active} paused={paused || stilled} fit={wideFit} trimStart={trimStart} trimEnd={trimEnd} speed={(speed ?? 1) * (fast ? 2 : 1)} volume={volume} onProgress={onProgress} onReady={setReady} onGone={gone} onFailed={cannotPlay} held={held} surfaceType={surfaceType} />
          {posterLayer}
        </View></View></View>
      ) : (
        <View style={cropLayer(crop, shape)}>
          <ClipVideo key={attempt} uri={uri} poster={poster} active={active} muted={muted || silent || !active} paused={paused || stilled} fit={fit} trimStart={trimStart} trimEnd={trimEnd} speed={(speed ?? 1) * (fast ? 2 : 1)} volume={volume} onProgress={onProgress} onReady={setReady} onGone={gone} onFailed={cannotPlay} held={held} surfaceType={surfaceType} />
          {posterLayer}
        </View>
      )}
      {/* Over the picture, under the disc: the top shade darkens the video, never the disc. */}
      {discInk && !bare ? <ShadeGradient pointerEvents="none" colors={TOP_SHADE.colors} locations={TOP_SHADE.locations} style={[styles.topShade, { height: insets.top + TOP_SHADE.below }]} /> : null}
      {spin && !ready && active ? <View pointerEvents="none" style={styles.centre}><CourtSpinner ink={discInk ?? 'white'} /></View> : null}
      <View pointerEvents="none" style={[styles.fastWrap, { top: insets.top + drop + 24 }]}>
        <Pop on={fast}>
          <View style={styles.fastPill}><Ionicons name="play-forward" size={13} color="white" /><Text style={styles.fastText}>2×</Text></View>
        </Pop>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={failed ? 'This video didn’t load. Try again' : paused ? 'Play clip' : 'Pause clip'}
        accessibilityHint="Hold either side to play at double speed"
        onPress={tap}
        onLayout={(e) => { width.current = e.nativeEvent.layout.width || 1; }}
        onPressIn={(e) => { pressX.current = e.nativeEvent.locationX; pressAt.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }; slowTap.current = null; }}
        delayLongPress={250}
        onLongPress={() => { if (!paused && !broke.current && onSide(pressX.current, width.current)) { haptics.tap(); setFast(true); } else slowTap.current = pressAt.current; }}
        onPressOut={(e) => {
          if (fast) setFast(false);
          const from = slowTap.current;
          slowTap.current = null;
          if (from && active && Math.abs(e.nativeEvent.pageX - from.x) < 12 && Math.abs(e.nativeEvent.pageY - from.y) < 12) tap();
        }}
        style={StyleSheet.absoluteFill}
      >
        <View pointerEvents="none" style={styles.centre}>
          {failed ? <View style={styles.failedPill}><Text style={styles.failedText}>This video didn’t load</Text></View> : null}
          <Pop on={paused && !failed}>
            <View style={styles.playBadge}><Ionicons name="play" size={30} color="white" /></View>
          </Pop>
        </View>
      </Pressable>
      {silent || bare ? null : (
        <Press accessibilityRole="button" accessibilityLabel={muted ? 'Unmute clip' : 'Mute clip'} hitSlop={12} onPress={() => { setMuted((v) => !v); if (!discPinned) showDisc(); }} style={[styles.soundHit, { top: insets.top + drop + (discInk ? 25 : 22) }]}>
          <Animated.View key={discKey} style={[styles.sound, discInk ? styles.soundThemed : null, glassDisc ? styles.soundLiquid : null, discStyle]}>
            {glassDisc ? <GlassFill radius={18} tint={colors.brand} strength={0.22} present={growDisc ? discShown : undefined} fade={growDisc ? undefined : discShown} /> : null}
            <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={17} color="white" />
          </Animated.View>
        </Press>
      )}
      {bare ? null : <View pointerEvents="none" style={styles.track}>
        <Animated.View style={[styles.bar, barStyle]} />
      </View>}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  fastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  fastPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.55)' },
  fastText: { color: 'white', fontSize: 14, ...font('700') },
  centre: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  wideFrame: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000' },
  // The website's note for the same thing (ClipPlayback.web).
  failedPill: { maxWidth: '86%', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.55)' },
  failedText: { color: 'white', fontSize: 13, textAlign: 'center', ...font('600') },
  playBadge: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#0008', alignItems: 'center', justifyContent: 'center', paddingLeft: 4 },
  // Top right, level with the wordmark: out of the caption's way and never
  // behind the bottom bar. A quiet disc, not a button that shouts.
  soundHit: { position: 'absolute', right: 16, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sound: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  // Level with the mark and in the same tile: the page colour, the theme's ink.
  // The same rounded square as the mark's tile at the other corner, nearly
  // solid so its icon stays crisp, with a hairline so it holds on a white sky.
  // (Its fade-in sets its opacity, so none is set here.)
  // A small frosted dark disc with a white icon, Instagram-style, on any picture (Oct 3).
  soundThemed: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(16,18,17,0.34)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.28)', boxShadow: '0px 2px 10px rgba(0,0,0,0.18)' },
  // On iOS 26 the disc is Apple's glass (GlassFill) with a hint of the theme, so its own fill steps aside.
  soundLiquid: { backgroundColor: 'transparent', boxShadow: 'none' },
  topShade: { position: 'absolute', left: 0, right: 0, top: 0 },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, backgroundColor: 'rgba(255,255,255,0.25)' },
  bar: { height: 2, width: '100%', transformOrigin: 'left', backgroundColor: 'rgba(255,255,255,0.9)' },
});

/** Re-renders only when a shown value changes; the handlers passed in read fresh values through their own props, so a new function alone is no reason to rebuild. */
export const ClipPlayback = memo(ClipPlaybackInner, (a, b) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const x = (a as Record<string, unknown>)[k]; const y = (b as Record<string, unknown>)[k];
    if (typeof x === 'function' && typeof y === 'function') continue;
    if (x !== y) return false;
  }
  return true;
});
