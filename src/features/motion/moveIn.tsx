import React, { use, useEffect, useState, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Link, useNavigation, usePreventZoomTransitionDismissal, useRoute, type Href } from 'expo-router';
// expo-router's own record of the zoom a page was opened with (not exported from its index): read only to know when that
// zoom is wired (`hasEnabler`), so the edge-only rule below is set once it can take (MoveInEdge).
import { ZoomTransitionTargetContext } from 'expo-router/build/link/zoom/zoom-transition-context';

import { isSupabaseConfigured } from '@/lib/supabase';
import { SIM_DRIVER, simLog } from '@/lib/simDriver';

/*
 * "Move in" (Nov 30, owner: "when you tap in it shouldn't swipe to the side it should move in", "Tapping the map should
 * move in as well instead of opening from side", "Look for spots where it should move in instead of swipe from side").
 *
 * A page opened from a picture grows out of that picture, and Back shrinks it back into it: Apple's own zoom
 * transition (iOS 18 and later), which expo-router 57 hands us as `Link.AppleZoom`. Its native half is in every App
 * Store build since the SDK 57 upgrade, so this goes over the air. iOS runs the whole move: the open, the close, a swipe
 * back from the left edge that shrinks it under the finger, a tap or the app going away part way, Reduce Motion. Nothing
 * of ours is left on screen afterwards (no layer, no animated value at rest: Oct 22's stuck map cannot happen here).
 *
 * The rules that make it work with this app's stack (app/_layout.tsx):
 *  - the page's animation stays the stack's own ('slide_from_right' is iOS's default push, which the zoom replaces);
 *    any other animation ('fade', 'none') would be react-native-screens' own and override the zoom;
 *  - a tab tapped from the page still just closes it ('none', instantExit), exactly as today;
 *  - iOS 16 and 17 have no zoom: a quick plain fade instead, never the sideways slide (no Liquid Glass there to break);
 *  - the swipe that closes it starts only at the left edge (EDGE), so panning the map or paging the reel never does.
 *
 * Three switches, each 'off' | 'admins' | 'everyone' (admins first, as quickStart and the check-in zoom):
 *  - MAP_ZOOM: Community's map card grows into the full map;
 *  - CLIP_ZOOM: a clip card (Discover's Posts, Community's friends' activity) grows into the full-screen reel;
 *  - FEED_AUTOPLAY: the main clip card on screen plays by itself, muted and looping (ActivitiesList's chooser).
 * Rollback: 'off' and an over-the-air update. No database change, no native change. The website never takes any of it.
 *
 * The simulator's proof bundles (demo builds only, never a store build, an update or the website) turn them on without
 * changing this file: EXPO_PUBLIC_MOVE_IN_PREVIEW=admins (all three for admins), =everyone, or one by one, e.g.
 * "map=admins,clip=everyone,autoplay=off".
 */

export type Reach = 'off' | 'admins' | 'everyone';

/** Community's map card grows into the full map. */
export const MAP_ZOOM: Reach = 'off';
/** A clip card grows into the full-screen reel. */
export const CLIP_ZOOM: Reach = 'admins';
/** The main clip card on screen plays by itself (Discover's Posts, Community's activity), muted, looping. */
export const FEED_AUTOPLAY: Reach = 'admins';
/*
 * The map's move in, made whole (Nov 30, owner, of the first one: "Move in is good auto play is good but move in on map
 * could be better"). Each acts only where MAP_ZOOM already reaches, and the two after it only with MAP_BRIDGE too:
 *  - MAP_BRIDGE: the card keeps a picture of its streets the height of the screen (its map drawn taller than it shows, in
 *    its own page), and the full map grows as that picture edge to edge with the card's own pins, lined up on the card
 *    exactly (no scaling, nothing moves under the eye), its buttons on it from the first frame, its own map taking over
 *    the moment it has drawn the same thing; then its place names and other pins come in softly. Off: the first move in.
 *  - MAP_CLOSE_CLIP: Back closes the full map down to the card's strip quickly before Apple's own fade can show the
 *    Community page through it, and the tab bar waits until it has gone. Off: Back is Apple's fade over the card's look.
 *  - MAP_SETTLE: once it has taken over, the map glides in from the card's view to the full map's own (closer, courts
 *    showing), Apple Maps' way. Off: it stays at the card's view.
 */
export const MAP_BRIDGE: Reach = 'off';
export const MAP_CLOSE_CLIP: Reach = 'off';
export const MAP_SETTLE: Reach = 'off';

type Key = 'map' | 'clip' | 'autoplay' | 'bridge' | 'close' | 'settle';
const KEYS: readonly Key[] = ['map', 'clip', 'autoplay', 'bridge', 'close', 'settle'];
const asReach = (v: string | undefined): Reach | undefined => (v === 'off' || v === 'admins' || v === 'everyone' ? v : undefined);

/** The proof bundles' preview (a demo build only: with Supabase set up, as every store build and update is, it is never read). */
function readPreview(raw: string | undefined): Partial<Record<Key, Reach>> {
  if (isSupabaseConfigured || !raw) return {};
  const all = asReach(raw.trim());
  if (all) return { map: all, clip: all, autoplay: all };
  const out: Partial<Record<Key, Reach>> = {};
  for (const part of raw.split(',')) {
    const [k, v] = part.split('=').map((s) => s.trim());
    const r = asReach(v);
    if (r && (KEYS as readonly string[]).includes(k)) out[k as Key] = r;
  }
  return out;
}
const PREVIEW = readPreview(process.env.EXPO_PUBLIC_MOVE_IN_PREVIEW);
const REACH: Record<Key, Reach> = {
  map: PREVIEW.map ?? MAP_ZOOM, clip: PREVIEW.clip ?? CLIP_ZOOM, autoplay: PREVIEW.autoplay ?? FEED_AUTOPLAY,
  bridge: PREVIEW.bridge ?? MAP_BRIDGE, close: PREVIEW.close ?? MAP_CLOSE_CLIP, settle: PREVIEW.settle ?? MAP_SETTLE,
};

const IOS = Platform.OS === 'ios';
/** Apple's zoom transition is on this phone (iOS 18 and later). */
export const ZOOM_CAPABLE = IOS && (parseInt(String(Platform.Version), 10) || 0) >= 18;
/** How far in from the left edge a swipe that closes a moved-in page may start (a finger's width and a bit). */
export const EDGE = 44;

/**
 * Whether the signed-in person is an admin, as AppContext last said (false signed out). Kept outside React so a tap
 * reads it the moment it acts; the hooks below hear it change.
 */
let admin = false;
const listeners = new Set<() => void>();
export function setMoveInAdmin(on: boolean) {
  if (admin === on) return;
  admin = on;
  listeners.forEach((fn) => fn());
}
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const readAdmin = () => admin;
const reaches = (key: Key, isAdmin: boolean) => IOS && (REACH[key] === 'everyone' || (REACH[key] === 'admins' && isAdmin));

/** On for this person now (the iPhone only). */
export const mapZoomOn = () => reaches('map', admin);
export const clipZoomOn = () => reaches('clip', admin);
export const feedAutoplayOn = () => reaches('autoplay', admin);
/** The map's move in made whole (MAP_BRIDGE), Back's close (MAP_CLOSE_CLIP), the glide after landing (MAP_SETTLE): on for this person now. */
export const mapBridgeOn = () => reaches('map', admin) && reaches('bridge', admin);
export const mapCloseClipOn = () => mapBridgeOn() && reaches('close', admin);
export const mapSettleOn = () => mapBridgeOn() && reaches('settle', admin);
/** The same, re-rendering when the admin flag arrives or changes. */
export function useMapZoom(): boolean { return reaches('map', useSyncExternalStore(subscribe, readAdmin, readAdmin)); }
export function useClipZoom(): boolean { return reaches('clip', useSyncExternalStore(subscribe, readAdmin, readAdmin)); }
export function useFeedAutoplay(): boolean { return reaches('autoplay', useSyncExternalStore(subscribe, readAdmin, readAdmin)); }
export function useMapBridge(): boolean { const a = useSyncExternalStore(subscribe, readAdmin, readAdmin); return reaches('map', a) && reaches('bridge', a); }

/**
 * The stack animation of a page that moves in (app/_layout.tsx): the stack's own push, which Apple's zoom takes over
 * when the page was opened through ZoomLink; a quick plain fade on an iPhone without the zoom; none when a tab was
 * tapped from the page (instantExit), as every page.
 */
export function moveInAnimation(instantExit: boolean, on: boolean): 'none' | 'fade' | 'slide_from_right' {
  if (instantExit) return 'none';
  return on && !ZOOM_CAPABLE ? 'fade' : 'slide_from_right';
}

/** The search param a moved-in page is opened with, so it knows (its first view, the glass held, the edge swipe). */
export const MOVE_IN_PARAM = 'mv';
/** Whether a page's params say it was opened by moving in. */
export const movedIn = (params: unknown): boolean => !!params && typeof params === 'object' && (params as Record<string, unknown>)[MOVE_IN_PARAM] === '1';

type Pressable = React.ReactElement<{ style?: unknown; onPress?: unknown; role?: string; collapsable?: boolean }>;
type Align = { x: number; y: number; width: number; height: number };

/**
 * Whether a tap of this kind may move in on this phone at all: an iPhone with the zoom and the switch not 'off'. Then
 * the Link below is always drawn (for admins and everyone else alike), so the switch arriving or changing never builds
 * the picture under it again (a map card's web view would reload); who actually moves in is decided at the tap (`on`).
 * A clip card (ZoomPress) has no web view: there the Link is drawn only for whoever moves in.
 * With the switch 'off', nothing of this is drawn at all: the pressable exactly as before.
 */
const linked = (kind: 'map' | 'clip') => ZOOM_CAPABLE && REACH[kind] !== 'off';
/** Whether taps of this kind can move in on this phone at all (the Link is drawn): what is got ready for a move goes by this. */
export const moveInLinked = linked;
/** Whether the map's bridge can be on for anyone on this phone (MAP_BRIDGE not 'off'): what the card's page is built with goes by this. */
export const mapBridgeLinked = () => linked('map') && REACH.bridge !== 'off';

/**
 * The pressable as a Link hands it its props (Slot): a flat style (Slot cannot merge a list of styles), its own role, so
 * a screen reader still hears a button, never "link", and a native view of its own (what the zoom grows from must be one).
 */
const forLink = (child: Pressable) => React.cloneElement(child, {
  style: typeof child.props.style === 'function' ? child.props.style : StyleSheet.flatten(child.props.style as never),
  role: child.props.role ?? 'button',
  collapsable: false,
});

/**
 * The tap. `open(zoom)` is called on every tap: it returns false to open nothing (a drag, a second tap, a map that
 * failed to load and is being tried again); with `zoom` false it opens the page itself, exactly as before (router.push).
 * With `zoom` true the Link opens `href` and iOS grows it out of the ZoomSourceBox (or the ZoomPress).
 */
const pressFor = (on: boolean, open: (zoom: boolean) => boolean) => (e: { preventDefault: () => void }) => {
  const zoom = on;
  if (!open(zoom) || !zoom) e.preventDefault();
};

/**
 * The tap that opens a page by moving in, when what grows is a part of the pressable (ZoomSourceBox), not all of
 * it (Community's map card: only its map grows, never the Up to hit pill over it). `children` is the one pressable that
 * takes the tap, drawn without an onPress of its own. `on`: this person moves in now (useMapZoom).
 */
export function ZoomLink({ kind, on, href, open, children }: { kind: 'map' | 'clip'; on: boolean; href: Href; open: (zoom: boolean) => boolean; children: Pressable }) {
  if (!linked(kind)) return React.cloneElement(children, { onPress: () => { open(false); } });
  return <Link href={href} asChild push onPress={pressFor(on, open)}>{forLink(children)}</Link>;
}

/**
 * What the page grows out of, and shrinks back into, inside a ZoomLink of the same kind: only a place, an empty
 * see-through view filling its parent, over what it stands for (the Community card's map box). iOS hides the view a page
 * moved in from while that page is up and as it closes; this way what lies under it (the card's own map) stays on show
 * the whole time, and the full map dissolves back into it (simulator proof, Nov 30: with the map box itself as the source,
 * the card was blank while the full map closed, then its map popped in). `alignmentRect`: the part of the opened page
 * (its own coordinates) that lines up with this place as the zoom starts and the close ends (the full map's middle), so
 * nothing jumps. Nothing at all with the switch off.
 */
export function ZoomSourceBox({ kind, alignmentRect, height }: { kind: 'map' | 'clip'; alignmentRect?: Align; height?: number }) {
  if (!linked(kind)) return null;
  // `height`: the place reaches that far down from its parent's top (past its foot), so the page grows from all of it.
  return (
    <Link.AppleZoom alignmentRect={alignmentRect}>
      <View pointerEvents="none" collapsable={false} style={height ? { position: 'absolute', left: 0, right: 0, top: 0, height } : StyleSheet.absoluteFill} />
    </Link.AppleZoom>
  );
}

/**
 * On the page that moved in: the part of it that lines up with the ZoomSourceBox it grew from (Apple's zoom target),
 * a see-through place at `rect` (the page's own points). Measured by iOS itself as the move starts and as the close
 * ends, so a page drawn to match its source exactly where the source is grows with no scaling and no drift at all
 * (the map's bridge: the full map lined up on the card where the card is). Nothing with the switch off, nor on a
 * page that was not moved in to (then it is only a view).
 */
export function ZoomTargetBox({ kind, rect }: { kind: 'map' | 'clip'; rect: { left: number; top: number; width: number; height: number } }) {
  if (!linked(kind)) return null;
  // Never a target for a finger (the whole of it, the zoom's own wrapper too): iOS's swipe back from the edge must still
  // begin over this place (simulator, Nov 30: with the mark taking part in hit-testing, a swipe there did not).
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Link.AppleZoomTarget>
        <View pointerEvents="none" collapsable={false} style={[styles.target, rect]} />
      </Link.AppleZoomTarget>
    </View>
  );
}

/**
 * The tap that opens a page by moving in, when the pressable itself is what grows (a clip card's picture): ZoomLink and
 * a zoom source in one, as expo-router documents them (Link, then Link.AppleZoom, then the pressable). A clip card is
 * no web view: for someone who does not move in (`on` false) it is the plain pressable, exactly as before, never a Link
 * and a zoom source on every clip card (review, Nov 30); for an admin it becomes the Link as the flag arrives.
 */
export function ZoomPress({ kind, on, href, open, alignmentRect, children }: { kind: 'map' | 'clip'; on: boolean; href: Href; open: (zoom: boolean) => boolean; alignmentRect?: Align; children: Pressable }) {
  if (!linked(kind) || (kind === 'clip' && !on)) return React.cloneElement(children, { onPress: () => { open(false); } });
  return (
    <Link href={href} asChild push onPress={pressFor(on, open)}>
      <Link.AppleZoom alignmentRect={alignmentRect}>{forLink(children)}</Link.AppleZoom>
    </Link>
  );
}

/**
 * On a page that moves in: whether it is at rest (false from the moment it starts to open until it has landed, and
 * again while it shrinks away or is being swiped back; true again if the swipe is let go). `on` false: always true,
 * nothing listened to. Live glass waits for this (GlassHoldContext, components/ui/Glass): iOS glass under a scaled parent can turn
 * see-through and stay that way (Oct 17), and the zoom scales the whole page.
 */
/*
 * A moved-in page being shrunk or swiped back (from its closing's start until it lands, or is let go and settles back):
 * the page follows the finger, so to the page a swipe from the edge is a finger that never moved, and its lift a tap on
 * whatever lay under it (the reel's clip paused itself after a swipe let go part way: simulator proof, Nov 30). Taps that
 * play or pause ask moveInSwallowsTap() first.
 */
let closing = 0;
let closingUntil = 0;
/** Whether a tap now is really the end of a moved-in page's swipe back (or comes a moment after one was let go). */
export const moveInSwallowsTap = (): boolean => closing > 0 || Date.now() < closingUntil;
const TAP_AFTER_CANCEL_MS = 400;

/** A moved-in page's moment: at rest, or moving; and when moving to close, whether a finger is doing it (a swipe from the edge). */
export interface MovePhase { steady: boolean; swiping: boolean }
const AT_REST: MovePhase = { steady: true, swiping: false };
const MOVING: MovePhase = { steady: false, swiping: false };
const SWIPED: MovePhase = { steady: false, swiping: true };

export function useMoveInSteady(on: boolean): boolean {
  return useMoveInPhase(on).steady;
}

/**
 * useMoveInSteady's answer, and whether a close under way is a finger's (iOS started it, the page still in its stack: a
 * swipe from the edge, which may yet be let go) rather than the app's (Back: the page already out of its stack).
 */
export function useMoveInPhase(on: boolean): MovePhase {
  const navigation = useNavigation();
  const route = useRoute();
  const [phase, setPhase] = useState<MovePhase>(on ? MOVING : AT_REST);
  useEffect(() => {
    const setSteady = (v: boolean) => setPhase(v ? AT_REST : MOVING);
    if (!on) { setSteady(true); return undefined; }
    type Listen = (name: string, fn: (e?: { data?: { closing?: boolean } }) => void) => () => void;
    const listen = (navigation as unknown as { addListener?: Listen }).addListener;
    if (!listen) { setSteady(true); return undefined; }
    // Landed once: from then on, a page over it opening or closing is not this page moving (iOS tells this page "closing"
    // as a page is pushed over it, and "opening" as that page goes: the full map's player or court page, a reel's author).
    let landed = false;
    const land = () => { landed = true; setSteady(true); };
    let fallback: ReturnType<typeof setTimeout> | null = null;
    const settle = (ms: number) => { if (fallback) clearTimeout(fallback); fallback = setTimeout(() => { fallback = null; land(); }, ms); };
    // Where this page is in its stack: covered (another page over it), on top (a close iOS started: a swipe), or gone
    // (a close the app started: Back).
    const where = (): 'covered' | 'top' | 'gone' => {
      try {
        const routes = (navigation as unknown as { getState?: () => { routes?: { key: string }[] } }).getState?.()?.routes ?? [];
        const at = routes.findIndex((r) => r.key === route.key);
        return at < 0 ? 'gone' : at < routes.length - 1 ? 'covered' : 'top';
      } catch { return 'gone'; }
    };
    let mine = false;
    const closed = (after: number) => { if (mine) { mine = false; closing = Math.max(0, closing - 1); } closingUntil = Math.max(closingUntil, Date.now() + after); };
    const log = (what: string) => { if (SIM_DRIVER) simLog(`[move-in] page ${what}`); };
    const offs = [
      listen.call(navigation, 'transitionStart', (e) => {
        log(`transitionStart closing=${e?.data?.closing ? 1 : 0} ${where()}`);
        if (e?.data?.closing) {
          const at = where();
          if (at === 'covered') return;
          setPhase(at === 'top' ? SWIPED : MOVING);
          if (!mine) { mine = true; closing += 1; }
        } else if (!landed) { setSteady(false); settle(900); }
      }),
      listen.call(navigation, 'transitionEnd', (e) => {
        log(`transitionEnd closing=${e?.data?.closing ? 1 : 0}`);
        if (!e?.data?.closing) { if (fallback) clearTimeout(fallback); fallback = null; land(); }
        else if (mine) closed(0);
      }),
      listen.call(navigation, 'gestureCancel', () => { log('gestureCancel'); setSteady(true); closed(TAP_AFTER_CANCEL_MS); }),
    ];
    // In case it never says it has landed (opened without a transition): a moment, then at rest.
    settle(900);
    return () => { if (fallback) clearTimeout(fallback); offs.forEach((off) => off?.()); closed(0); };
  }, [on, navigation, route.key]);
  return phase;
}

/**
 * On a page that moves in: the swipe that closes it starts only at the left edge (nothing elsewhere: never a pan or a
 * pinch of the map, never a page swipe or a swipe down in the reel). Drawn anywhere in the page; nothing on a page opened
 * any other way. expo-router's rule (usePreventZoomTransitionDismissal) is set from here only once the page's zoom is
 * wired (`hasEnabler`): called in the page itself it runs first, finds no zoom yet and is never run again, leaving iOS's
 * own closes on (a swipe down, a pinch: review, Nov 30).
 */
export function MoveInEdge() {
  const target = use(ZoomTransitionTargetContext);
  return target?.hasEnabler ? <EdgeOnly /> : null;
}
function EdgeOnly() {
  usePreventZoomTransitionDismissal({ unstable_dismissalBoundsRect: { maxX: EDGE } });
  useEffect(() => { if (SIM_DRIVER) simLog(`[move-in] edge only (maxX ${EDGE})`); }, []);
  return null;
}

/*
 * The full map closing back into Community's card with Back (MAP_CLOSE_CLIP): from Back until Community is at rest again
 * (the map's page has gone), or MOVE_IN_CLOSING_MS at most, so nothing is ever left waiting on it. The phone's tab bar
 * waits meanwhile (AppShell), rather than coming up over the map as it shrinks back into the card.
 */
const MOVE_IN_CLOSING_MS = 600;
let mapClosing = false;
let mapClosingTimer: ReturnType<typeof setTimeout> | null = null;
const closingListeners = new Set<() => void>();
const subscribeClosing = (fn: () => void) => { closingListeners.add(fn); return () => { closingListeners.delete(fn); }; };
const readClosing = () => mapClosing;
export function setMoveInClosing(on: boolean) {
  if (mapClosingTimer) { clearTimeout(mapClosingTimer); mapClosingTimer = null; }
  if (on) mapClosingTimer = setTimeout(() => { mapClosingTimer = null; setMoveInClosing(false); }, MOVE_IN_CLOSING_MS);
  if (mapClosing === on) return;
  mapClosing = on;
  if (SIM_DRIVER) simLog(`[move-in] closing ${on ? 1 : 0}`);
  closingListeners.forEach((fn) => fn());
}
/** Whether the full map is closing back into the card now (the tab bar waits). */
export function useMoveInClosing(): boolean {
  return useSyncExternalStore(subscribeClosing, readClosing, readClosing);
}
export const moveInClosingNow = readClosing;

const styles = StyleSheet.create({
  target: { position: 'absolute' },
});
