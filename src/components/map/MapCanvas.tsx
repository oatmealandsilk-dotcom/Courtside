import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';
import { useReducedMotion } from '@/lib/useReducedMotion';

import { STYLE, type Look } from '@/components/map/look';
import { ENGINE_JS, PAINT_WATCH_JS } from '@/components/map/engineLoader';
import { engineInjection, warmMapEngine } from '@/components/map/engineCopy';
import { useMapLoad, type MapLoadStatus } from '@/components/map/useMapLoad';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { CLOSE_ZOOM_NAMES, FAR_ZOOM, GROW_CLEAR_CSS, MAP_PIN_CSS, SHORT_ZOOM } from '@/components/map/markers';
import { CARD_BOX, FULL_MAP_BOX, PIN_ENGINE_JS, type CanvasMarker, type ClusterTemplates } from '@/components/map/pinEngine';
import { SWOOP_JS, WARM_JS, type SwoopAsk } from '@/components/map/swoop';
import { GROW_CAMERA_JS, PUSH_JS, REVEAL_MS, type GrowFollow } from '@/features/players/mapGrow';
import { V7_CAMERA_JS, type V7PageMsg } from '@/features/players/zoomV7';
import type { LatLng, ViewBounds } from '@/features/players/positions';
import * as haptics from '@/lib/haptics';
import { SIM_DRIVER, simLog } from '@/lib/simDriver';

export type { CanvasMarker, MapLoadStatus };

/**
 * `offsetY`: where the spot ends up, in pixels from the middle (negative is higher: clear of a tall card).
 * `exact`: go to exactly that zoom, out as well as in (a place searched for); otherwise the map only ever zooms in.
 */
export interface MapCanvasHandle {
  flyTo: (to: LatLng, zoom?: number, ms?: number, offsetY?: number, exact?: boolean) => void;
  /** From the beginning, with all its tries again ("Tap to try again", on the still card or the full map's pill). */
  retry: () => void;
  /**
   * The still card, moved at once while nobody is looking (a new city): once the page is up, the
   * map jumps there and onPainted is told again when the new place has drawn. Before then it is the
   * same as flyTo with no time, and the first onPainted already shows the new place.
   */
  jump: (to: LatLng, zoom: number) => void;
  /** The still card: asks the page for a picture of its map alone (onShot), for the card's picture cover (cardShot). */
  shoot: () => void;
  /** Whether this try's page has its map up (its style loaded), drawn or not. */
  isUp: () => boolean;
  /**
   * The check-in zoom (swoop.ts): the camera swoops down to a spot, once the page has its map up and
   * has drawn where it starts (or very nearly). onSwooped is told when it has arrived (or was stopped part way).
   */
  swoop: (ask: Omit<SwoopAsk, 'up'>) => void;
  /** How long since this try's page last said anything (ms). */
  quiet: () => number;
  /** The check-in zoom's grow (mapGrow): the still card's pins step aside (a quick fade), or come back at once. */
  clearPins: (clear: boolean) => void;
  /** The check-in zoom's grow: the streets of the full map's first view asked for ahead, while you are found (swoop's WARM_JS). */
  warm: (at: LatLng, zoom: number) => void;
  /**
   * The check-in zoom's push-in (v5), on the card drawing the full map's pins: from `started` (Date.now() of the push-in's
   * start) the page follows it on its own clock (mapGrow's PUSH_JS), the page round the card drawn up to `scale` times
   * bigger, every pin keeping its size on the screen (the pin engine's lens). Null: over, as it was.
   */
  lens: (started: number | null, scale?: number) => void;
  /** The full map a card grew into (`veil`): its streets come in (a short fade) and it stops following the push-in. */
  unveil: () => void;
  /** The check-in zoom's layer (v7, zoomV7: `layer`): a call to its page's v7 functions (v7go, v7prep, v7full, v7stop). */
  v7: (js: string) => void;
  /** The map's bridge (moveIn's MAP_BRIDGE), on the card drawn tall (`tall`): asks its page for a picture of all of its streets (onTallShot). */
  tallShot: () => void;
  /** The full map moved in to: its place names go (or come back) over `ms`, see-through only. */
  names: (on: boolean, ms: number) => void;
  /** The full map moved in to: back to the card's look over `ms` (no place names, only the card's own pins), or its own again. */
  cardLook: (on: boolean, ms: number) => void;
  /** A glide to a view (cubic-bezier(.3,0,.15,1)), `offsetY` as flyTo's; a finger on the map stops it. */
  ease: (to: LatLng, zoom: number, ms: number, offsetY?: number) => void;
  /**
   * The full map moved in to, as Back is pressed: unless it is still exactly on the card's view (within 0.05 of its zoom and
   * 4 points of its place, not moving), it glides back there over `ms`; `done` is told once it is there (or at most `ms` + 80 ms on).
   */
  back: (to: LatLng, zoom: number, offsetY: number, ms: number, done: (moved: boolean) => void) => void;
  /** Its page says (onFrame) once it has drawn two frames from now: a page just back on show draws again only once it can. */
  ping: () => void;
  /** Every pin its page makes over the next moment fades in over `ms` (the full map moved in to, as its own pins come in after the glide). */
  softPins: (ms: number) => void;
}

/**
 * The full map a card grew into, on a phone (v5, mapGrow): until it is unveiled, its page is see-through with its streets
 * hidden, over the pictures of the Community page that carry the push-in on, and only its pins show, clipped to the card,
 * its camera following the push-in on the page's own clock (`follow`: mapGrow's growFollow), so they sit where the card's
 * pins were. `card`: the card's rectangle on the screen as the push-in began, and the fixed point it grows round.
 */
export interface MapVeil { follow: GrowFollow; card: { x: number; y: number; w: number; h: number; r: number; ox: number; oy: number } }

interface Props {
  center: LatLng;
  zoom: number;
  /** The theme's own map colours, from lookFor(). */
  look: Look;
  /** Drag and pinch move the map; off, it is a picture. */
  interactive: boolean;
  markers: CanvasMarker[];
  /** What gathered "+N" pins look like, in the theme's colours (markers.ts clusterTemplates). */
  tpl: ClusterTemplates;
  /** The full map, just opened: its first pins come in as one wave (pinEngine). */
  popIn?: boolean;
  /** The Community card drawing the full map's pins (v5): laid out as the full map lays them out (pinEngine's `full`). */
  full?: boolean;
  /** Its pins from the first moment, not once its streets have drawn (the full map a card grew into). */
  now?: boolean;
  /** The full map a card grew into, on a phone: see-through, pins only, following the push-in until unveiled (MapVeil). Read once, when the page is made. */
  veil?: MapVeil | null;
  /** A sheet is over the map ("Who can see you on the map?"): the first wave waits until it has gone. */
  holdPins?: boolean;
  /** Room kept clear round the edge when a tap zooms in to split a "+N" pin. */
  pad?: { top: number; bottom: number; left: number; right: number };
  onTap?: (id: string) => void;
  onMapTap?: () => void;
  /** Where the map came to rest, how close in, and the part of the world in view. */
  onMove?: (center: LatLng, zoom: number, bounds: ViewBounds) => void;
  /**
   * Everything in view has drawn (streets, names, pins and their faces), with the app's own pins,
   * look and any move asked for before the page was ready already on it. Told the first time, and
   * again after a jump (handle.jump) or a fresh page (the phone stopped the old one).
   */
  onPainted?: () => void;
  /** The page's picture of its map alone, as a JPEG data URL (handle.shoot); never told for a blank one. */
  onShot?: (dataUrl: string) => void;
  /** The page's drawing was lost (the phone stopped it, or took its graphics back): a fresh page is on its way. */
  onLost?: () => void;
  /** Whether the map is loading, drawn, or given up on (useMapLoad), told each time it changes: the still card and the full map show it themselves (MapLoadState). */
  onStatus?: (status: MapLoadStatus) => void;
  /** With `onFar`: the zoom below which the map counts as far out (courts hide there: COURTS_MIN_ZOOM). Read once, when the page is made. */
  farBelow?: number;
  /** The map crossed `farBelow`, either way (and once as it starts): told the moment it happens, not only when it comes to rest. */
  onFar?: (far: boolean) => void;
  /**
   * A swoop (handle.swoop) has come to rest: arrived, or stopped part way; `id` is the one asked for (SwoopAsk.id).
   * Given only with the check-in zoom on: it also lets the full map's pins reach the page before it is 'ready'.
   */
  onSwooped?: (arrived: boolean, id: number) => void;
  style?: StyleProp<ViewStyle>;
  /** On screen: off (a page over it, a hidden pager page, another tab), its load clocks wait (useMapLoad). */
  active?: boolean;
  /**
   * The check-in zoom's layer (v7, ZoomLayer): the full map's look, but its place names only from zoom 15 in (the card has
   * none, the full map at street level has them), set as its style loads so no street is ever drawn twice; and its page
   * can fly the move, make the full map's pins ahead (hidden) and switch to them (handle.v7). Read once, when the page is made.
   */
  layer?: boolean;
  /**
   * The check-in zoom (v7): every endless pin animation (an open ring's pulse, a lit court's light) keeps the wall clock's
   * phase, so two maps of the same place (the card and the layer, the layer and the full map) pulse as one. Read once.
   */
  phaseLock?: boolean;
  /** The layer's page about its move (v7: 'v7landed' with its frames' numbers, 'v7err'). */
  onV7?: (msg: V7PageMsg) => void;
  /**
   * The map's bridge (moveIn's MAP_BRIDGE), the Community card only: its map drawn `H` points tall and `W` wide inside its
   * own page, centred on the card (the page and the card stay the card's size: only the middle shows), so a picture of
   * the screen's height of its streets can be had (tallShot) with nothing about the card's own frame changing. Its pins,
   * its picture (shoot) and everything else go by the part that shows. Read once, when the page is made.
   */
  tall?: { W: number; H: number } | null;
  /**
   * The card's streets picture asked for with tallShot (a JPEG data URL), with the size its page drew it at (CSS points):
   * never told for a blank one, nor by a page not made tall.
   */
  onTallShot?: (dataUrl: string, w: number, h: number) => void;
  /** The answer to ping. */
  onFrame?: () => void;
  /** The full map moved in to (firstLook): a finger has come down on the map itself (never on what lies over it). */
  onTouch?: () => void;
  /**
   * The full map moved in to (MAP_BRIDGE): it starts with the card's own pins (cardLook brings them back), its place names drawn
   * from its first frame under the bridge's picture, which fades off them. Read once.
   */
  firstLook?: 'card';
  /** Its first pins are simply there, with no fade in, until it has drawn (the card's own, as the card shows them). Read once. */
  calmStart?: boolean;
  /** Its first drawing is reported once the faces on its pins are in or 250 ms on, not 800. Read once. */
  fastPaint?: boolean;
  /** Its first camera puts `center` this many points below the middle (above, negative), as flyTo's offsetY. Read once. */
  offsetY0?: number;
}

/** Place names (the card has none): the full map moved in to fades them out for the card's look on the way back (names). */
const NAME_LAYERS = ['label_city', 'label_city_capital', 'label_town', 'label_village', 'label_other'];
/** The settle's and the way back's curve: quick to start, long and soft to land. */
const EASE_JS = 'function(t){var x1=.3,y1=0,x2=.15,y2=1;function bx(u){var v=1-u;return 3*v*v*u*x1+3*v*u*u*x2+u*u*u}function by(u){var v=1-u;return 3*v*v*u*y1+3*v*u*u*y2+u*u*u}var lo=0,hi=1,u=t;for(var i=0;i<24;i++){u=(lo+hi)/2;if(bx(u)<t)lo=u;else hi=u}return by(u)}';

/**
 * The full map a card grew into (MapVeil), while veiled: the page, its body and the map's own box see-through, its streets
 * hidden; unveiled, the streets come in over the pictures under it, and the page is solid again once they have.
 */
const VEIL_CSS = `html.cs-veil,html.cs-veil body,html.cs-veil #m{background:transparent!important}html.cs-hide .maplibregl-canvas{opacity:0}html.cs-veil .maplibregl-canvas{transition:opacity ${REVEAL_MS}ms cubic-bezier(.2,.7,.3,1)}`;
/**
 * The zoom layer's page (v8): at rest (hidden) every animation in it is paused, so an unseen map never keeps working; the
 * move takes the class off and sets them all to the wall clock's phase again (PHASE_LOCK_JS's __csRelock).
 */
const V7_CSS = '.cs-v7rest *,.cs-v7rest *::before,.cs-v7rest *::after{animation-play-state:paused!important}';
/**
 * Every endless animation in the page (pins' pulses and lights) set once to the wall clock's phase (as it starts, and every
 * 250 ms for any missed, unless the page is at rest): `Date.now()` is the phone's one clock, so pages that do the same pulse
 * together. `__csRelock()` sets every running one again (the zoom layer, as its animations start again). Once per page.
 */
const PHASE_LOCK_JS = "(function(){if(window.__csLocked)return;window.__csLocked=1;var seen=typeof WeakSet==='function'?new WeakSet():null;function lock(all){try{if(!seen||!document.getAnimations)return;var as=document.getAnimations(),w=Date.now()%3600000;for(var i=0;i<as.length;i++){var a=as[i],t=a.effect&&a.effect.getTiming?a.effect.getTiming():null;if(!t||t.iterations!==Infinity||a.playState!=='running'||(!all&&seen.has(a)))continue;seen.add(a);a.currentTime=w}}catch(e){}}window.__csRelock=function(){lock(true)};document.addEventListener('animationstart',function(){lock(false)},true);setInterval(function(){if(!document.documentElement.classList.contains('cs-v7rest'))lock(false)},250)})();";
/**
 * The place names the card takes off (look.ts cardLook): in the zoom layer's page they are placed from zoom 14.6 and fade in
 * by zoom to 15, so they come in softly with the houses rather than all in one frame (the full map has them at 15.25 too).
 */
const PLACE_NAMES = ['label_city', 'label_city_capital', 'label_town', 'label_village', 'label_other'];
const NAMES_FROM = 14.6;
const NAMES_IN = 15;

/**
 * The phone's map: the same MapLibre vector map the browser draws, inside
 * a web view, so the phone gets the app's own warm-paper look instead of
 * Apple's stock map with its shields and yellow motorways. Nothing native
 * to build — Expo Go has the web view — and one look everywhere.
 *
 * The map's code comes from a public file host, with two more to fall back
 * on (engineLoader). A try that fails or stalls before the map is up gets a
 * fresh web view and goes again, a couple of times (useMapLoad); once it is
 * up, slow streets are only slow. What it shows meanwhile is up to the
 * screen it is on (onStatus, MapLoadState): the still card its own loading
 * look and "didn't load", the full map a small pill under its chips, with
 * Tap to try again (retry). If iOS or Android stops the web view to free
 * memory, it is started again by itself (Oct 5).
 */
export const MapCanvas = forwardRef<MapCanvasHandle, Props>(function MapCanvas({ center, zoom, look, interactive, markers, tpl, popIn = false, full = false, now = false, veil = null, holdPins = false, pad, onTap, onMapTap, onMove, onPainted, onShot, onLost, onStatus, farBelow, onFar, onSwooped, style, active = true, layer = false, phaseLock = false, onV7, tall = null, onTallShot, onFrame, onTouch, firstLook, calmStart = false, fastPaint = false, offsetY0 = 0 }, ref) {
  const styles = useThemedStyles(styleDefinitions);
  const web = useRef<WebView | null>(null);
  const ready = useRef(false);
  // The page's map is made and its style is in ('up'): a swoop can be handed to it from then, before it is 'ready'.
  const styled = useRef(false);
  // Getting the page going, and again if it fails (useMapLoad): each try is a new web view.
  const load = useMapLoad(interactive ? 'full map' : 'map card', active);
  // The card drawn tall (the map's bridge) is read as its page is made. A page not yet drawn is made again when it changes
  // (the admin flag arrives a moment after the card's first drawing: review, Nov 30); a drawn one never is (its tallShot then
  // gives nothing, and the card opens as before until its page is next made).
  const tallKey = (t: { W: number; H: number } | null) => (t ? `${Math.round(t.W)}x${Math.round(t.H)}` : '');
  const tallBuilt = useRef('');
  const [tallRemake, setTallRemake] = useState(0);
  useEffect(() => {
    ready.current = false;
    styled.current = false;
    if (SIM_DRIVER && !layer) simLog(`[page ${interactive ? 'full' : 'card'}] web view made`);
  }, [load.attempt, tallRemake]); // eslint-disable-line react-hooks/exhaustive-deps
  const latest = useRef({ onTap, onMapTap, onMove, onPainted, onShot, onLost, onFar, onStatus, onSwooped, onV7, onTallShot, onFrame, onTouch });
  latest.current = { onTap, onMapTap, onMove, onPainted, onShot, onLost, onFar, onStatus, onSwooped, onV7, onTallShot, onFrame, onTouch };
  // The way back's answer (back): one at a time.
  const backDone = useRef<((moved: boolean) => void) | null>(null);
  const tallNow = useRef(tall);
  tallNow.current = tall;
  useEffect(() => {
    if (tallKey(tall) === tallBuilt.current || ready.current) return;
    if (SIM_DRIVER) simLog(`[page ${interactive ? 'full' : 'card'}] made again (${tallKey(tall) || 'not tall'})`);
    setTallRemake((n) => n + 1);
  }, [tall?.W, tall?.H]); // eslint-disable-line react-hooks/exhaustive-deps
  // A fresh page (a retry, or one the phone stopped) starts where the map is meant to be now, not where it first was.
  const centerNow = useRef(center);
  centerNow.current = center;
  const zoomNow = useRef(zoom);
  zoomNow.current = zoom;
  /** The page has gone (the phone stopped it, or lost its drawing): a fresh one, and the screen told. */
  const lost = () => { ready.current = false; styled.current = false; load.reboot(); latest.current.onLost?.(); };
  useEffect(() => { latest.current.onStatus?.(load.status); }, [load.status]);
  const send = (js: string) => { if (ready.current) web.current?.injectJavaScript(`${js};true;`); };
  // The page takes a moment to start. A move asked for before then (your
  // location arriving) is kept and made the instant it is ready; dropping
  // it left the map on the default city until it was opened again.
  const pendingMove = useRef<{ to: LatLng; zoom?: number; offsetY?: number; exact?: boolean } | null>(null);
  // A swoop asked for before then (the full map just opened from the card): made the moment the map is up, after any move.
  // Kept only as long as the swoop's own wait (checkInZoom's 9 s stand-in): a page that comes up later (a retry) never swoops by surprise.
  const pendingSwoop = useRef<{ js: string; at: number } | null>(null);
  const takeSwoop = (): string | null => {
    const p = pendingSwoop.current;
    pendingSwoop.current = null;
    return p && Date.now() - p.at < 9000 ? p.js : null;
  };

  useImperativeHandle(ref, () => ({
    flyTo: (to, z, ms = 500, offsetY = 0, exact = false) => {
      if (!ready.current) { pendingMove.current = { to, zoom: z, offsetY, exact }; return; }
      send(`window.__cs.fly(${to.lat},${to.lng},${z ?? 'null'},${ms},${Math.round(offsetY)},${exact ? 'true' : 'false'})`);
    },
    retry: () => load.restart(),
    jump: (to, z) => {
      if (!ready.current) { pendingMove.current = { to, zoom: z }; return; }
      send(`window.__cs.fly(${to.lat},${to.lng},${z},0,0,true);window.__cs.rearm()`);
    },
    shoot: () => send('window.__cs.shot()'),
    clearPins: (clear) => send(`document.getElementById('m').classList.toggle('cs-clear',${clear ? 'true' : 'false'})`),
    warm: (at, z) => send(`window.__cs.warm(${JSON.stringify({ lat: at.lat, lng: at.lng, zoom: z })})`),
    lens: (started, scale = 1) => send(`window.__cs.lens(${started === null ? 'null' : Math.round(started)},${scale})`),
    // Even before the page says it is ready (a reveal given up waiting): whatever page there is, unveiled.
    unveil: () => web.current?.injectJavaScript('window.__cs&&window.__cs.unveil();true;'),
    isUp: () => ready.current,
    // Even before the page is ready (its functions are there from the start): the layer readies the full map's pins once drawn.
    v7: (js) => web.current?.injectJavaScript(`window.__cs&&(function(){${js}})();true;`),
    tallShot: () => send('window.__cs.tallShot()'),
    ping: () => send("requestAnimationFrame(function(){requestAnimationFrame(function(){post({type:'frame'})})})"),
    softPins: (ms) => send(`window.__cs.softPins(${Math.round(ms)})`),
    names: (on, ms) => send(`window.__cs.names(${on ? 'true' : 'false'},${Math.round(ms)})`),
    cardLook: (on, ms) => send(`window.__cs.cardLook(${on ? 'true' : 'false'},${Math.round(ms)})`),
    ease: (to, z, ms, offsetY = 0) => send(`window.__cs.ease(${to.lat},${to.lng},${z},${Math.round(ms)},${Math.round(offsetY)})`),
    back: (to, z, offsetY, ms, done) => {
      // Not up yet (nothing has moved it): there already.
      if (!ready.current) { done(false); return; }
      const prev = backDone.current;
      backDone.current = null;
      prev?.(true);
      let over = false;
      const give = (moved: boolean) => { if (over) return; over = true; clearTimeout(t); if (backDone.current === give) backDone.current = null; done(moved); };
      const t = setTimeout(() => give(true), ms + 160);
      backDone.current = give;
      send(`window.__cs.back(${to.lat},${to.lng},${z},${Math.round(offsetY)},${Math.round(ms)})`);
    },
    quiet: () => load.quiet(),
    swoop: (ask) => {
      // The swoop is the move: one asked for before it (a fix landing) is let go.
      pendingMove.current = null;
      const js = `window.__cs.swoop(${JSON.stringify(ask)})`;
      if (!styled.current) { pendingSwoop.current = { js, at: Date.now() }; return; }
      web.current?.injectJavaScript(`${js};true;`);
    },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Written out only when the pins change, not on every draw of the page around the map (Oct 10,
  // owner: "the buttons like the settings. msg notifications, etc respond too slow").
  const markerJson = useMemo(() => JSON.stringify({ items: markers, tpl }), [markers, tpl]);
  const markersNow = useRef(markerJson);
  markersNow.current = markerJson;
  // The full map's pins may go to the page once its style is in, before it is 'ready' (which waits for its streets): a
  // check-in zoom lands your pin as the camera settles, not when the last street arrives. The page keeps them for its 'load'.
  // The full map a card grew into shows its pins from its first moment (veil): new ones go to its page whenever it has one.
  const veilNow = useRef(veil);
  useEffect(() => {
    if (SIM_DRIVER && !interactive && ready.current) simLog(`[page card] pins sent (${markers.length})`);
    const js = `window.__cs.set(${markerJson})`;
    if (!ready.current && interactive && veilNow.current) web.current?.injectJavaScript(`window.__cs&&${js};true;`);
    else if (!ready.current && interactive && styled.current && latest.current.onSwooped) web.current?.injectJavaScript(`${js};true;`);
    else send(js);
  }, [markerJson]); // eslint-disable-line react-hooks/exhaustive-deps
  // Reduce Motion, from the phone's own setting: the pins' pulse holds still and the ring only fades.
  const still = useReducedMotion();
  const stillNow = useRef(still);
  stillNow.current = still;
  useEffect(() => { send(`document.body.classList.toggle('cs-still',${still ? 'true' : 'false'})`); }, [still]);
  const lookJson = useMemo(() => JSON.stringify(look), [look]);
  // Same for the theme's colours: whatever is current when the map is ready is what it wears.
  const lookNow = useRef(lookJson);
  lookNow.current = lookJson;
  useEffect(() => { send(`window.__cs.look(${lookJson})`); }, [lookJson]);
  const holdNow = useRef(holdPins);
  holdNow.current = holdPins;
  useEffect(() => { send(`window.__cs.hold(${holdPins ? 'true' : 'false'})`); }, [holdPins]);
  // Whether this try's page was made with its pulses on the wall clock's phase (phaseLock is read as the page is made). Turned
  // on later (an admin known only after the card first drew), the page is given it then: the zoom layer's and the card's
  // rings never jump as one takes over from the other.
  const lockBuilt = useRef(phaseLock);
  const phaseLockNow = useRef(phaseLock);
  phaseLockNow.current = phaseLock;
  const lockLate = () => {
    if (!phaseLockNow.current || lockBuilt.current || !ready.current) return;
    lockBuilt.current = true;
    send(PHASE_LOCK_JS);
  };
  useEffect(() => { lockLate(); }, [phaseLock]); // eslint-disable-line react-hooks/exhaustive-deps

  // The page is built once per try; everything after arrives as messages. The theme's
  // colours go on as soon as the style's layers exist ('style.load'), before
  // anything is drawn, and with no fade (P), so the plain style's pale map
  // never shows first (as in the browser's WebMap and applyLook); 'load' puts
  // them on again with the latest theme.
  // The map's code and stylesheet arrive by ENGINE_JS, at the end; PAINT_WATCH_JS
  // says when the map is up and when it has drawn (and fetches again any streets
  // that failed on the way), so the card can show its loading look till then.
  const html = useMemo(() => { lockBuilt.current = phaseLock; tallBuilt.current = tallKey(tallNow.current); return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>html,body,#m{margin:0;height:100%;background:${look.background?.fill ?? '#F4EFE6'};overflow:hidden}.maplibregl-ctrl{display:none}.maplibregl-canvas{outline:none}${MAP_PIN_CSS.replace(/\n/g, '')}${GROW_CLEAR_CSS}${VEIL_CSS}${layer ? V7_CSS : ''}${tallNow.current ? `html,body{position:relative;width:100%}#m{position:absolute;left:50%;top:50%;width:${tallNow.current.W}px;height:${tallNow.current.H}px;margin:-${tallNow.current.H / 2}px 0 0 -${tallNow.current.W / 2}px}` : ''}</style></head>
<body><div id="m"></div><script>
var LOOK=${lookNow.current};var APPLIED=null;var INIT=${markersNow.current};var WARMED={};var SYNCED=false,SETTLING=false,MOVES=0;var SWOOPER=${interactive ? SWOOP_JS : 'null'},SWOOP=null,LOADED=false;
var PUSH=${full || veilNow.current ? PUSH_JS : 'null'},LENS=null,LZ=0,VEIL=${veilNow.current ? JSON.stringify(veilNow.current) : 'null'};var TALL=${tallNow.current ? 'true' : 'false'},NAMES=${JSON.stringify(NAME_LAYERS)},CARDSET=null,FULLSET=null,SETTLE=0,BZ=${EASE_JS};${phaseLock ? PHASE_LOCK_JS : ''}${layer ? "var V7S=null,FULLE=null,FULLI=null,V7IN=null,V7ME=null,V7OUT=0;document.documentElement.classList.add('cs-v7rest');" : ''}
if(VEIL)document.documentElement.classList.add('cs-veil','cs-hide');
document.body.classList.toggle('cs-still',${stillNow.current ? 'true' : 'false'});
var post=function(o){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(o))};
function start(){
${SIM_DRIVER ? 'var T0=Date.now();' : ''}var map=new maplibregl.Map({container:'m',style:'${STYLE}',center:[${centerNow.current.lng},${centerNow.current.lat}],zoom:${zoomNow.current},interactive:${interactive},attributionControl:false,dragRotate:false,pitchWithRotate:false,touchPitch:false${interactive ? '' : ',preserveDrawingBuffer:true,fadeDuration:0'}});
${offsetY0 ? `try{map.easeTo({center:[${centerNow.current.lng},${centerNow.current.lat}],zoom:${zoomNow.current},offset:[0,${Math.round(offsetY0)}],duration:0,animate:false})}catch(e){}` : ''}${SIM_DRIVER ? "map.once('style.load',function(){post({type:'styletime',detail:String(Date.now()-T0)})});" : ''}
// 'painted' waits for the app's own pins, look and move (SYNCED, sent on 'ready'), then for every
// face on the pins to have loaded (at most 0.8 s) and two frames, so what the app is told has drawn
// is exactly what stays on screen.
function faces(cb){var urls=[],seen={},els=[],i,bg,u;try{els=document.querySelectorAll('#m .maplibregl-marker, #m .maplibregl-marker *')}catch(e){}
for(i=0;i<els.length;i++){bg=els[i].style&&els[i].style.backgroundImage;if(!bg||bg.indexOf('url(')<0)continue;u=bg.slice(bg.indexOf('(')+1,bg.lastIndexOf(')')).replace(/["']/g,'');if(u&&!seen[u]){seen[u]=1;urls.push(u)}}
var left=urls.length,fin=false;function end(){if(fin)return;fin=true;requestAnimationFrame(function(){requestAnimationFrame(cb)})}
if(!left){end();return}setTimeout(end,${fastPaint ? 250 : 800});urls.forEach(function(x){var im=new Image();im.onload=im.onerror=function(){if(--left<=0)end()};im.src=x})}
// A move while it settles (a new place) means what drew is not what stays: it settles again once the new place has drawn.
function settle(){if(SETTLING)return;SETTLING=true;var m0=MOVES;faces(function(){SETTLING=false;if(MOVES!==m0){map.once('idle',settle);return}post({type:'painted'});try{engine.calm(false)}catch(e){}${SIM_DRIVER ? "setTimeout(function(){try{var n=0,st=map.style,sc=st&&(st.sourceCaches||st.tileManagers)||{};for(var k in sc){var tc=sc[k]&&(sc[k]._tiles||sc[k].tiles)||{};n+=Object.keys(tc).length}var c=map.getCanvas();post({type:'restat',detail:n+' tiles held, canvas '+c.width+'x'+c.height})}catch(e){}},1500);" : ''}})}
var W=(${PAINT_WATCH_JS})(map,function(what,why){if(what==='painted'){settle();return}post({type:what,why:why})},{gate:function(){return SYNCED}});
// The phone took the map's drawing back. MapLibre draws again by itself once it is given back, so the full map
// (your pan, zoom and pick) is started afresh only if it is not back within 3 s; the still card at once, as its picture covers it meanwhile.
var LOSTT=0;map.on('webglcontextlost',function(){if(LOSTT)return;LOSTT=setTimeout(function(){LOSTT=0;post({type:'lost'})},${interactive ? 3000 : 0})});
map.on('webglcontextrestored',function(){if(LOSTT){clearTimeout(LOSTT);LOSTT=0}try{map.triggerRepaint()}catch(e){}});
function blank(c){try{var k=document.createElement('canvas');k.width=8;k.height=8;var g=k.getContext('2d');g.drawImage(c,0,0,8,8);var p=g.getImageData(0,0,8,8).data,lo=999,hi=0;for(var j=0;j<p.length;j+=4){var v=p[j]+p[j+1]+p[j+2];if(v<lo)lo=v;if(v>hi)hi=v}return hi-lo<6}catch(e){return false}}
map.touchZoomRotate.disableRotation();
function P(id,k,v){map.setPaintProperty(id,k+'-transition',{duration:0,delay:0});map.setPaintProperty(id,k,v)}
${layer ? `// The zoom layer's place names: placed from zoom ${NAMES_FROM} only (never earlier: a name nobody sees still pushes other
// words off the map) and faded in by zoom to ${NAMES_IN}; each layer's range set as the style loads, its ramp with it.
var NAMES=${JSON.stringify(PLACE_NAMES)},RAMP=['interpolate',['linear'],['zoom'],${NAMES_FROM},0,${NAMES_IN},1];
function namesIn(id,mn,mx){var L=map.getLayer(id);if(!L)return;var a=Math.max(${NAMES_FROM},mn);if(L.minzoom!==a||L.maxzoom!==mx)map.setLayerZoomRange(id,a,mx);if(!L.__ramp){L.__ramp=1;P(id,'text-opacity',RAMP);try{P(id,'icon-opacity',RAMP)}catch(e){}}}
function lift(l){NAMES.forEach(function(id){var L=map.getLayer(id),r=l[id];if(!L)return;try{if(r&&r.hide){map.setLayoutProperty(id,'visibility','none');return}namesIn(id,r&&r.minZoom!=null?r.minZoom:(L.minzoom||0),r&&r.minZoom!=null?24:(L.maxzoom!=null?L.maxzoom:24))}catch(e){}})}
` : ''}function look(l){${layer ? 'lift(l);' : ''}for(var id in l){if(!map.getLayer(id))continue;var r=l[id];${layer ? 'if(NAMES.indexOf(id)>=0&&!r.hide){r=Object.assign({},r,{minZoom:null})}' : ''}try{if(r.hide){map.setLayoutProperty(id,'visibility','none');continue}if(r.minZoom!=null)map.setLayerZoomRange(id,r.minZoom,24);if(r.fill)P(id,id==='background'?'background-color':'fill-color',r.fill);if(r.fill&&id!=='background')P(id,'fill-outline-color',r.fill);if(r.line)P(id,'line-color',r.line);if(r.opacity!=null)P(id,'line-opacity',r.opacity);if(r.text)P(id,'text-color',r.text);if(r.halo)P(id,'text-halo-color',r.halo)}catch(e){}}}
map.on('style.load',function(){look(LOOK)});
// A theme change that lands while tiles are still coming in is applied once they settle too
// (map.loaded() is false whenever tiles are loading, which used to skip the new colours and
// left, say, Night's dark map under the light Paris page; Oct 2).
map.on('idle',function(){if(LOOK!==APPLIED){APPLIED=LOOK;look(LOOK)}});
map.on('load',function(){LOADED=true;look(LOOK);try{engine.set(INIT)}catch(e){}post({type:'ready'})});
var box=document.getElementById('m');${interactive ? '' : "box.classList.add('cs-quiet');"}var FAR=null;function zoomClass(){var z=map.getZoom()+LZ;box.classList.toggle('cs-close',z>=${CLOSE_ZOOM_NAMES});box.classList.toggle('cs-far',z<${FAR_ZOOM});box.classList.toggle('cs-short',z<${SHORT_ZOOM});${farBelow === undefined ? '' : `var f=z<${farBelow};if(f!==FAR){FAR=f;post({type:'far',far:f})}`}}zoomClass();map.on('zoom',zoomClass);
map.on('click',function(){post({type:'maptap'})});
map.on('moveend',function(){if(VEIL)return;var c=map.getCenter(),b=map.getBounds();post({type:'move',lat:c.lat,lng:c.lng,zoom:map.getZoom(),s:b.getSouth(),w:b.getWest(),n:b.getNorth(),e:b.getEast()})});
// The pins: one engine with the browser's map (pinEngine), so both gather, split and cascade alike.
var engine=(${PIN_ENGINE_JS})(map,maplibregl,{tap:function(id){post({type:'tap',id:id})},gathered:function(){post({type:'gathered'})},popIn:${popIn ? 'true' : 'false'},hold:${holdNow.current ? 'true' : 'false'},quiet:${interactive ? 'false' : 'true'},full:${full ? 'true' : 'false'},now:${now ? 'true' : 'false'},calm:${calmStart ? 'true' : 'false'},box:${JSON.stringify(interactive || full ? FULL_MAP_BOX : CARD_BOX)},pad:${JSON.stringify(pad ?? null)},view:${tallNow.current ? 'function(){var vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight;return {x:(box.clientWidth-vw)/2,y:(box.clientHeight-vh)/2,w:vw,h:vh}}' : 'null'}});
${firstLook ? "CARDSET=INIT;box.addEventListener('touchstart',function(){if(SETTLE){SETTLE=0;try{map.stop()}catch(e){}}post({type:'touch'})},{passive:true});" : ''}
// The part of the page that shows (the card drawn tall shows only its middle), in the canvas's own pixels.
function band(c){var k=c.width/(box.clientWidth||1),vw=TALL?document.documentElement.clientWidth:box.clientWidth,vh=TALL?document.documentElement.clientHeight:box.clientHeight;return {x:Math.round((box.clientWidth-vw)/2*k),y:Math.round((box.clientHeight-vh)/2*k),w:Math.round(vw*k),h:Math.round(vh*k)}}
// Place names (their words and dots) out or in again, over ms (the card's look on Back and a swipe): only ever see-through, never
// hidden outright, which would make the map lay out every street tile anew.
function names(on,ms){var t={duration:ms||0,delay:0};NAMES.forEach(function(id){if(!map.getLayer(id)||(LOOK[id]&&LOOK[id].hide))return;try{
  map.setPaintProperty(id,'text-opacity-transition',t);map.setPaintProperty(id,'icon-opacity-transition',t);map.setPaintProperty(id,'text-opacity',on?1:0);map.setPaintProperty(id,'icon-opacity',on?1:0)}catch(e){}})}
// The check-in zoom's push-in, on the card (v5): its pins keep their size on the screen as the page grows round them, on this page's own clock.
function lensTick(){if(!LENS)return;var s=Math.pow(LENS.S,Math.max(0,PUSH(Date.now()-LENS.t0)));try{engine.lens(s)}catch(e){}LZ=Math.log(s)/Math.LN2;zoomClass();LENS.raf=requestAnimationFrame(lensTick)}
// The full map a card grew into (VEIL): pins only, clipped to the card, the camera following the push-in, until unveiled.
var CAM=${veilNow.current ? GROW_CAMERA_JS : 'null'};
function follow(){if(!VEIL)return;var f=VEIL.follow,c=VEIL.card,s=Math.pow(f.S,Math.max(0,PUSH(Date.now()-f.t0))),k=CAM(f,s);try{map.jumpTo({center:[k[0],k[1]],zoom:k[2]})}catch(e){}
  var W=box.clientWidth,H=box.clientHeight,x=c.ox+(c.x-c.ox)*s,y=c.oy+(c.y-c.oy)*s,w=c.w*s,h=c.h*s;
  box.style.clipPath='inset('+y+'px '+(W-x-w)+'px '+(H-y-h)+'px '+x+'px round '+(c.r*s)+'px)';VEIL.raf=requestAnimationFrame(follow)}
if(VEIL){try{engine.set(INIT)}catch(e){}follow()}
window.__cs={
  set:function(p){INIT=p;if(FULLSET){FULLSET=p;return}engine.set(p)},
  hold:function(on){engine.hold(on)},
  fly:function(lat,lng,z,ms,oy,exact){MOVES++;map.flyTo({center:[lng,lat],zoom:z==null?map.getZoom():exact?z:Math.max(map.getZoom(),z),duration:ms,offset:[0,oy||0]})},
  look:function(l){LOOK=l;document.body.style.background=(l.background&&l.background.fill)||'#F4EFE6';if(map.isStyleLoaded())look(l)},
  synced:function(){if(SYNCED)return;SYNCED=true;W.kick()},
  rearm:function(){try{engine.calm(true)}catch(e){}map.once('idle',settle)},
  // The check-in zoom (swoop.ts): one swoop at a time; the pins come in as it lands, if they had not yet.
  swoop:function(a){MOVES++;var was=SWOOP;SWOOP=null;if(was)try{was.stop()}catch(e){}a.up=LOADED;var s=null,fin=false;s=SWOOPER(map,a,function(ok){fin=true;if(SWOOP===s)SWOOP=null;try{engine.wake()}catch(e){}post({type:'swooped',ok:ok,sw:a.id})});if(!fin)SWOOP=s},
  shot:function(){try{var c=map.getCanvas(),out=c;if(TALL){var b=band(c);out=document.createElement('canvas');out.width=b.w;out.height=b.h;out.getContext('2d').drawImage(c,b.x,b.y,b.w,b.h,0,0,b.w,b.h)}post({type:'shot',data:out.toDataURL('image/jpeg',0.92),blank:blank(out)})}catch(e){}},
  // The map's bridge: all of the tall card's streets (no pins: they are not part of the drawing).
  tallShot:function(){if(!TALL)return;try{var c=map.getCanvas();${SIM_DRIVER ? 'var t=Date.now();' : ''}var d=c.toDataURL('image/jpeg',0.85);post({type:'tall',data:d,blank:blank(c),tw:box.clientWidth,th:box.clientHeight${SIM_DRIVER ? ",detail:(Date.now()-t)+'ms '+Math.round(d.length*0.75/1024)+'KB '+c.width+'x'+c.height" : ''}})}catch(e){}},
  names:function(on,ms){names(on,ms)},
  // For the next moment, each pin the engine adds fades in over ms (opacity only; its own entrance runs inside it). Unseen from
  // the moment it is made, and its fade begun only two frames on: making a dozen pins holds the page still for a moment, and a
  // fade begun inside that was mostly over before the first frame showed (simulator, Nov 30: the courts still popped in).
  softPins:function(ms){try{if(window.__soft)window.__soft.disconnect();var ob=new MutationObserver(function(list){list.forEach(function(r){r.addedNodes&&Array.prototype.forEach.call(r.addedNodes,function(n){
    if(n.nodeType!==1||!n.classList||!n.classList.contains('maplibregl-marker'))return;var was=n.style.opacity;n.style.opacity='0';
    requestAnimationFrame(function(){requestAnimationFrame(function(){n.style.opacity=was;try{n.animate([{opacity:0},{opacity:1}],{duration:ms,easing:'cubic-bezier(.2,0,.2,1)'})}catch(e){}})})})})});
    ob.observe(box,{childList:true,subtree:true});window.__soft=ob;setTimeout(function(){ob.disconnect();if(window.__soft===ob)window.__soft=null},ms+400)}catch(e){}},
  // Back to the card's look (no place names, only the card's own pins), or the full map's own again.
  // (the card's pins: its own list again, laid out here; the full map's comes back with its own look, and any newer one meanwhile).
  cardLook:function(on,ms){names(!on,ms);if(!CARDSET)return;if(on){if(!FULLSET){FULLSET=INIT;try{engine.set(CARDSET)}catch(e){}}}else if(FULLSET){var f=FULLSET;FULLSET=null;try{engine.set(f)}catch(e){}}},
  ease:function(lat,lng,z,ms,oy){MOVES++;SETTLE=1;try{map.easeTo({center:[lng,lat],zoom:z,duration:ms,offset:[0,oy||0],easing:BZ})}catch(e){}map.once('moveend',function(){SETTLE=0})},
  back:function(lat,lng,z,oy,ms){var p=map.project([lng,lat]),dx=p.x-box.clientWidth/2,dy=p.y-(box.clientHeight/2+oy),dz=Math.abs(map.getZoom()-z);
    if(!map.isMoving()&&dz<=0.05&&Math.sqrt(dx*dx+dy*dy)<=4){post({type:'back',moved:false});return}
    SETTLE=0;try{map.stop()}catch(e){}var fin=false;function done(){if(fin)return;fin=true;post({type:'back',moved:true})}
    map.once('moveend',done);setTimeout(done,ms+80);try{map.easeTo({center:[lng,lat],zoom:z,duration:ms,offset:[0,oy||0],easing:BZ})}catch(e){done()}},
  // Each street asked for once per page (a tap asks for where the phone was and then where you are: mostly the same streets).
  warm:function(a){try{(${WARM_JS})(map,a,WARMED)}catch(e){}},
  lens:function(t0,S){if(LENS&&LENS.raf)cancelAnimationFrame(LENS.raf);if(t0==null||!PUSH){LENS=null;LZ=0;try{engine.lens(1)}catch(e){}zoomClass();return}LENS={t0:t0,S:S};lensTick()},
  unveil:function(){var root=document.documentElement;if(VEIL&&VEIL.raf)cancelAnimationFrame(VEIL.raf);VEIL=null;box.style.clipPath='';root.classList.remove('cs-hide');setTimeout(function(){root.classList.remove('cs-veil')},${REVEAL_MS + 60})}${layer ? `,
  // The zoom layer (v8). The full map's pins, kept here as data only until the move needs them.
  v7items:function(p){FULLI=p},
  // The move, flown from the wall clock (zoomV7's V7_CAMERA_JS): the page's animations going again first, on the wall clock's phase.
  v7go:function(o){try{document.documentElement.classList.remove('cs-v7rest');if(window.__csRelock)window.__csRelock();if(V7S)V7S.stop();V7ME=o.me||null;V7S=(${V7_CAMERA_JS})(map,o,post,{cover:v7cover,land:v7land,move:v7move,pinsIn:function(){return V7IN?V7IN.length:0},pinsOut:function(){return V7OUT}})}catch(e){post({type:'v7err',e:'go '+e})}},
  // A newer reading: the landing moves there.
  v7re:function(la,ln){try{if(V7S)V7S.re(la,ln)}catch(e){}},
  v7stop:function(){try{if(V7S)V7S.stop()}catch(e){}},
  // After a move: back as it was before it (the card's own pins, none of the full map's, the animations at rest); the app jumps the camera back.
  v7reset:function(p){try{if(V7S)V7S.stop()}catch(e){}V7S=null;if(FULLE){try{FULLE.destroy()}catch(e){}FULLE=null}V7IN=null;V7ME=null;V7OUT=0;document.documentElement.classList.add('cs-v7rest');if(p)INIT=p;try{engine.set(INIT)}catch(e){}}` : ''}
};
${layer ? `function v7wx(lng,z){return (lng+180)/360*512*Math.pow(2,z)}
function v7wy(lat,z){var s=Math.sin(Math.max(-85,Math.min(85,lat))*Math.PI/180);return (0.5-Math.log((1+s)/(1-s))/(4*Math.PI))*512*Math.pow(2,z)}
// The card covers the screen: only what will be on screen where the camera lands changes. The card's own pins there step
// aside (the engine's own fade); the rest carry on out of the frame. The full map's own pins there come in (its pop-in).
function v7cover(L){var M=80,inView=function(it){var x=v7wx(it.lng,L.z)-L.cx+L.W/2,y=v7wy(it.lat,L.z)-L.cy+L.H/2;return x>-M&&x<L.W+M&&y>-M&&y<L.H+M};
  var mine=(INIT&&INIT.items)||[],keep=mine.filter(function(it){return !inView(it)});V7OUT=mine.length-keep.length;
  if(V7OUT){try{engine.set({items:keep,tpl:INIT.tpl})}catch(e){}}
  V7IN=((FULLI&&FULLI.items)||[]).filter(inView);if(V7IN.length)v7full()}
function v7tpl(){return (FULLI&&FULLI.tpl)||(INIT&&INIT.tpl)}
function v7full(){if(FULLE)return;FULLE=(${PIN_ENGINE_JS})(map,maplibregl,{tap:function(){},gathered:function(){},popIn:true,hold:false,quiet:false,full:false,now:true,tag:'cs-v7f',box:${JSON.stringify(FULL_MAP_BOX)},pad:null});if(V7IN&&V7IN.length)FULLE.set({items:V7IN,tpl:v7tpl()})}
// As the camera settles: your pin lands (the pin engine's own landing), as the full map draws it.
function v7land(la,ln){if(!V7ME)return;v7full();V7ME=Object.assign({},V7ME,{lat:la,lng:ln,up:true,land:Date.now()});FULLE.set({items:(V7IN||[]).concat([V7ME]),tpl:v7tpl()})}
function v7move(la,ln){if(!V7ME||!FULLE)return;V7ME=Object.assign({},V7ME,{lat:la,lng:ln});FULLE.set({items:(V7IN||[]).concat([V7ME]),tpl:v7tpl()})}
` : ''}
}
${ENGINE_JS}
</script></body></html>`; }, [load.attempt, tallRemake]); // eslint-disable-line react-hooks/exhaustive-deps
  // The engine the app fetched during the splash (engineCopy), in place before the page starts: the
  // page then goes straight to its streets. Without it yet, the page fetches the engine itself.
  const engine = useMemo(() => engineInjection(), [load.attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void warmMapEngine(); }, []);

  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents={interactive ? 'auto' : 'none'}>
      <WebView
        key={`${load.attempt}.${tallRemake}`}
        ref={web}
        source={{ html, baseUrl: 'https://app.courtsidebase.com' }}
        injectedJavaScriptBeforeContentLoaded={engine}
        originWhitelist={['*']}
        style={styles.web}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        setBuiltInZoomControls={false}
        // The phone stopped the page to free memory (the map and the video feed both use a lot): start it again.
        onContentProcessDidTerminate={lost}
        onRenderProcessGone={lost}
        onMessage={(e) => {
          let msg: { type: string; tw?: number; th?: number; ok?: boolean; sw?: number; data?: string; blank?: boolean; moved?: boolean; id?: string; lat?: number; lng?: number; zoom?: number; s?: number; w?: number; n?: number; e?: number; far?: boolean; stage?: string; detail?: string; why?: string };
          try { msg = JSON.parse(e.nativeEvent.data); } catch { return; }
          // The simulator's proof only: how each map's page is getting on (its kind, what it said), into sim-log.txt.
          if (SIM_DRIVER && msg.type !== 'move' && msg.type !== 'v7landed' && msg.type !== 'shot' && msg.type !== 'tap' && msg.type !== 'maptap' && msg.type !== 'back' && msg.type !== 'frame' && msg.type !== 'touch') simLog(`[page ${layer ? 'layer' : interactive ? 'full' : 'card'}] ${msg.type}${msg.why ? ` ${msg.why}` : ''}${msg.stage ? ` ${msg.stage}` : ''}${msg.detail ? ` ${msg.detail}` : ''}`);
          // How the page is getting on (useMapLoad): a word of any kind shows it is alive.
          if (msg.type === 'fail') { load.failed([msg.stage, msg.detail ?? msg.why].filter(Boolean).join(': ') || 'failed'); return; }
          if (msg.type === 'online') { load.online(); return; }
          if (msg.type === 'lost') { lost(); return; }
          // The style is in: a swoop waiting for the page goes to it now (it starts once the map has drawn, or very nearly).
          if (msg.type === 'up' && !styled.current) {
            styled.current = true;
            const swoop = takeSwoop();
            if (swoop) web.current?.injectJavaScript(`${swoop};true;`);
          }
          if (msg.type === 'shot') { if (!msg.blank && typeof msg.data === 'string' && msg.data.startsWith('data:image/')) latest.current.onShot?.(msg.data); return; }
          if (msg.type === 'tall') { if (!msg.blank && typeof msg.data === 'string' && msg.data.startsWith('data:image/')) latest.current.onTallShot?.(msg.data, msg.tw ?? 0, msg.th ?? 0); return; }
          if (msg.type === 'back') { const give = backDone.current; backDone.current = null; give?.(!!msg.moved); return; }
          if (msg.type === 'frame') { latest.current.onFrame?.(); return; }
          if (msg.type === 'touch') { latest.current.onTouch?.(); return; }
          load.heard(msg.type === 'boot' || msg.type === 'progress' || msg.type === 'up' || msg.type === 'painted' ? msg.type : 'other');
          if (msg.type === 'ready') {
            ready.current = true;
            send(`document.body.classList.toggle('cs-still',${stillNow.current ? 'true' : 'false'})`);
            send(`window.__cs.look(${lookNow.current})`);
            send(`window.__cs.hold(${holdNow.current ? 'true' : 'false'})`);
            send(`window.__cs.set(${markersNow.current})`);
            const move = pendingMove.current;
            pendingMove.current = null;
            if (move) send(`window.__cs.fly(${move.to.lat},${move.to.lng},${move.zoom ?? 'null'},0,${Math.round(move.offsetY ?? 0)},${move.exact ? 'true' : 'false'})`);
            styled.current = true;
            const swoop = takeSwoop();
            if (swoop) send(swoop);
            lockLate();
            // All of it is on the page now: its first drawing may be reported.
            send('window.__cs.synced()');
          }
          // A frame later, so what the page drew is on the phone's screen too.
          else if (msg.type === 'painted') requestAnimationFrame(() => latest.current.onPainted?.());
          else if (msg.type === 'tap' && msg.id) latest.current.onTap?.(msg.id);
          else if (msg.type === 'gathered') haptics.tap();
          else if (msg.type === 'swooped' && typeof msg.sw === 'number') latest.current.onSwooped?.(!!msg.ok, msg.sw);
          else if (msg.type === 'maptap') latest.current.onMapTap?.();
          else if (msg.type === 'v7landed' || msg.type === 'v7err' || msg.type === 'v7tick') latest.current.onV7?.(msg as V7PageMsg);
          else if (msg.type === 'far') latest.current.onFar?.(!!msg.far);
          else if (msg.type === 'move' && msg.lat !== undefined && msg.lng !== undefined && msg.zoom !== undefined) {
            latest.current.onMove?.({ lat: msg.lat, lng: msg.lng }, msg.zoom, { minLat: msg.s ?? msg.lat, minLng: msg.w ?? msg.lng, maxLat: msg.n ?? msg.lat, maxLng: msg.e ?? msg.lng });
          }
        }}
      />
    </View>
  );
});

const styleDefinitions = StyleSheet.create({
  web: { flex: 1, backgroundColor: 'transparent' },
});
