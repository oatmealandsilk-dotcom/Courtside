import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Reanimated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { lookFor, thumbLook, townLook } from '@/components/map/look';
import { THUMB_ZOOM, ThumbStandIn, keyName, makeQueue, thumbKey } from '@/components/map/thumbShared';
import { themes, useTheme } from '@/theme/ThemeProvider';

/*
 * The browser twin of the phone's court picture. The same map engine the big
 * map uses (MapLibre) draws the spot once in a box off screen, the picture is
 * taken and the engine closed straight away (a browser only allows a handful
 * of live map canvases at a time). The engine itself is only fetched the
 * first time a court card needs a picture. Pictures are kept in the
 * browser's own cache storage (not its small page storage, which the
 * sign-in and the app's quick start need), so a chat opened again shows its
 * maps at once.
 */

const queue = makeQueue();
/** Pictures ready this visit, as addresses of the picture in memory. */
const shots = new Map<string, string>();
const failed = new Set<string>();
/** Each spot is looked for in the browser's cache once per visit, however many cards show it. */
const lookups = new Map<string, Promise<void>>();
const CACHE = 'courtside-court-maps';
/** How many pictures this browser keeps between visits (each is a few dozen KB); the oldest go first. */
const KEEP = 60;

let opened: Promise<Cache | null> | null = null;
/** The browser's cache storage, or null where there is none (an insecure page, some private windows). */
function shelf(): Promise<Cache | null> {
  if (!opened) opened = typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(CACHE).catch(() => null);
  return opened;
}
const addressOf = (key: string) => `${window.location.origin}/court-maps/${keyName(key)}.jpg`;

function lookUp(key: string): Promise<void> {
  let found = lookups.get(key);
  if (!found) {
    found = shelf()
      .then((cache) => cache?.match(addressOf(key)))
      .then((hit) => hit?.blob())
      .then((blob) => { if (blob?.size && !shots.has(key)) shots.set(key, URL.createObjectURL(blob)); })
      .catch(() => {});
    lookups.set(key, found);
  }
  return found;
}

function keep(key: string, picture: Blob) {
  shots.set(key, URL.createObjectURL(picture));
  queue.leave(key);
  void shelf().then(async (cache) => {
    if (!cache) return;
    await cache.put(addressOf(key), new Response(picture, { headers: { 'content-type': 'image/jpeg' } }));
    const all = await cache.keys();
    for (const old of all.slice(0, Math.max(0, all.length - KEEP))) await cache.delete(old);
  }).catch(() => {
    // Storage full or switched off: the picture still shows for this visit.
  });
}

let drawing = false;
/** Draws the first spot in line, if nothing is being drawn already. */
function drawNext(key: string, lat: number, lng: number, zoom: number, width: number, height: number, look: ReturnType<typeof lookFor>) {
  if (drawing) return;
  drawing = true;
  // Through the big map's file, the one door to the map engine (see WebMap).
  import('@/components/map/WebMap')
    .then((m) => m.snapshotMap({ lat, lng, zoom, width, height, look }))
    .then((picture) => keep(key, picture))
    .catch(() => { failed.add(key); queue.leave(key); })
    .finally(() => { drawing = false; queue.emit(); });
}

/**
 * A still map of a spot, `width` × `height`, in the theme's own map colours. Takes no taps: the card it sits in does.
 * `zoom`: how close in (a chat's card shows the streets around, Start a session the court's own block).
 */
export function CourtMapThumb({ lat, lng, width, height, zoom = THUMB_ZOOM, draw = true, names = false, onShown }: {
  lat: number; lng: number; width: number; height: number; zoom?: number;
  /** False: only a picture kept from before shows (else the stand-in); nothing new is drawn until it turns true. */
  draw?: boolean;
  /** With the towns' names on it (the still card has none): sign-up's map, which stands in for a whole map. 'town': in the richer look that page has to itself (townLook). */
  names?: boolean | 'town';
  /** Told whether the real picture is showing (true once it has loaded), or the stand-in (false): a card shows the map's credit only over a real map. */
  onShown?: (shown: boolean) => void;
}) {
  const { theme } = useTheme();
  const key = thumbKey(theme, lat, lng, width, height, zoom, names);
  const look = useMemo(() => (names === 'town' ? townLook(themes[theme]) : names ? lookFor(themes[theme]) : thumbLook(lookFor(themes[theme]))), [theme, names]);
  const shot = useSyncExternalStore(queue.subscribe, () => shots.get(key) ?? null, () => null);
  const turn = useSyncExternalStore(queue.subscribe, () => queue.first() === key && !drawing, () => false);
  useEffect(() => {
    if (shots.has(key) || failed.has(key)) return undefined;
    let gone = false;
    // Kept from an earlier visit: shown at once. Otherwise it waits its turn to be drawn.
    void lookUp(key).then(() => {
      if (gone) return;
      if (shots.has(key)) queue.emit();
      else if (draw) queue.join(key);
    });
    return () => { gone = true; if (!shots.has(key)) queue.leave(key); };
  }, [key, draw]);
  useEffect(() => { if (turn && !shot) drawNext(key, lat, lng, zoom, width, height, look); }, [turn, shot, key]); // eslint-disable-line react-hooks/exhaustive-deps
  // As on the phone: a picture already here this visit shows at once; one that arrives while the card is up (drawn, or
  // found in the browser's cache a moment later) fades in over the stand-in, which goes once the picture covers it.
  const kept = useMemo(() => shots.has(key), [key]);
  const [shownShot, setShownShot] = useState<string | null>(null);
  const shown = !!shot && shownShot === shot;
  useEffect(() => { onShown?.(shown); }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ width, height, overflow: 'hidden' }} pointerEvents="none">
      {!shown ? <ThumbStandIn look={look} seed={key} /> : null}
      {shot ? <ThumbPicture key={shot} uri={shot} instant={kept} onShown={() => setShownShot(shot)} /> : null}
    </View>
  );
}

/** The picture itself: at once (`instant`), or faded in over 180 ms once it has loaded. `onShown` once it covers the stand-in. */
function ThumbPicture({ uri, instant, onShown }: { uri: string; instant: boolean; onShown: () => void }) {
  const fade = useSharedValue(instant ? 1 : 0);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const loaded = () => {
    if (instant) { fade.value = 1; onShown(); return; }
    fade.value = withTiming(1, { duration: 180 }, (done) => { if (done) runOnJS(onShown)(); });
  };
  return (
    <Reanimated.View style={[StyleSheet.absoluteFill, fadeStyle]}>
      <Image source={{ uri }} onLoad={loaded} style={StyleSheet.absoluteFill} resizeMode="cover" />
    </Reanimated.View>
  );
}

/** The phone draws its court pictures in a hidden web view this mounts; a browser draws them off screen itself, so there is nothing to mount. */
export function CourtMapSnapshots() {
  return null;
}
