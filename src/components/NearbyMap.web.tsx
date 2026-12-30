import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { Suspense, lazy } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CourtSpinner } from '@/components/CourtSpinner';
import { MapCardFailed, MapCardLoading } from '@/components/map/MapLoadState';
import { CARD_HEIGHT } from '@/components/map/cardFit';
import { STYLE } from '@/components/map/look';
import type { NearbyMapProps } from '@/components/NearbyMap.types';
import { useStartMapHold } from '@/features/feed/warmup';
import { loadCardShots } from '@/components/map/cardShot';
import { loadMapCss } from '@/components/map/mapCss';
import { Button } from '@/components/ui';
import { colors, radius, spacing, typography } from '@/theme';
import { PLAIN_MEASURE, PlainNote, PlainPage } from '@/components/plain/Plain';
import { forced } from '@/features/noBoxes/demoForce';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { siteAnswers } from '@/lib/siteAnswers';
import { show as showToast } from '@/lib/toast';

export type { NearbyMapProps };

const RELOADED = 'courtside-map-reload';

/**
 * The map engine is about a megabyte, a fifth of the whole app. It is not
 * part of the app's first download, so the splash comes up that much faster.
 * The app opens on Find Players, though, so the splash starts fetching it
 * (preloadNearbyMap) while the logo is up, and the map is usually in by the
 * time the page shows. Until it arrives, a box of exactly the map's size
 * holds its place so nothing jumps.
 */
let loading: Promise<typeof import('@/components/map/WebMap')> | null = null;
/** One fetch of the engine and its stylesheet (mapCss: no longer in the page's head), shared by the early start and the map itself. */
const loadMap = () => (loading ??= Promise.all([import('@/components/map/WebMap'), loadMapCss()]).then(([m]) => m));
export function preloadNearbyMap() {
  // A failure here is left for the map to meet and handle (below) when it is drawn.
  loadMap().catch(() => undefined);
  warmTiles();
  // The card's picture from last time (cardShot), read now so the card's first frame can be it.
  void loadCardShots();
}
let tilesWarm = false;
/**
 * The map's tiles come from OpenFreeMap: the connection to it (DNS, TLS) is
 * opened now, and its style asked for, while the splash is still up, so the
 * map's first requests find a warm line instead of starting one (Oct 21).
 */
function warmTiles() {
  if (tilesWarm || typeof document === 'undefined') return;
  tilesWarm = true;
  try {
    const link = document.createElement('link');
    link.rel = 'preconnect';
    link.href = new URL(STYLE).origin;
    link.crossOrigin = 'anonymous';
    document.head.appendChild(link);
  } catch { /* only a head start */ }
  fetch(STYLE, { mode: 'cors', credentials: 'omit' }).catch(() => undefined);
}
/**
 * Once the engine that was asked for is in (or failed), so background work
 * (the Feed warming up) never takes the connection while the map still needs
 * it. Straight away if nothing has asked for the map.
 */
export function nearbyMapSettled(): Promise<void> {
  return loading ? loading.then(() => undefined, () => undefined) : Promise.resolve();
}

const WebMap = lazy(() => loadMap().then((m) => {
  try { sessionStorage.removeItem(RELOADED); } catch {}
  // For the no-boxes pictures only (demo website, ?force=map-fail): as if the engine never came.
  if (forced('map-fail')) return { default: MapUnavailable };
  return { default: m.NearbyMap };
}, async () => {
  // A tab left open across an update asks for the old file, which is gone:
  // reload once to pick up the new app. Only once, so an outage can't loop, and
  // never with no connection, which would lose the page; otherwise the map's
  // spot says so quietly instead of the whole page failing.
  let again = false;
  try {
    again = sessionStorage.getItem(RELOADED) !== '1' && await siteAnswers();
    if (again) sessionStorage.setItem(RELOADED, '1');
  } catch { again = false; }
  if (!again) return { default: MapUnavailable };
  window.location.reload();
  return new Promise<never>(() => {});
}));

let trying = false;
/** "Try again": the page is opened again, which brings the engine with it. With no connection it stays as it is, and says so. */
async function tryAgain() {
  if (trying) return;
  trying = true;
  const there = await siteAnswers();
  trying = false;
  if (there) window.location.reload();
  else showToast({ title: 'Couldn’t load the map', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' });
}

export function NearbyMap(props: NearbyMapProps) {
  return (
    <Suspense fallback={<StandIn expanded={!!props.expanded} height={props.cardHeight} edge={!!props.edge} holdCurtain={props.holdCurtain !== false} />}>
      <WebMap {...props} />
    </Suspense>
  );
}

/**
 * The map's place while its engine downloads. As a still card on the start
 * page, it holds the opening curtain too (see warmup), handing over to the
 * map itself; it looks just as the card does while its map loads after.
 */
function StandIn({ expanded, height, edge, holdCurtain }: { expanded: boolean; height?: number; edge: boolean; holdCurtain: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  useStartMapHold(holdCurtain && !expanded);
  return (
    <View style={expanded ? styles.fill : [styles.card, height ? { height } : null, edge && styles.cardEdge]}>
      {expanded ? <CourtSpinner size={24} /> : <MapCardLoading />}
    </View>
  );
}

function MapUnavailable({ expanded, onBack, cardHeight, edge }: NearbyMapProps) {
  const styles = useThemedStyles(styleDefinitions);
  // The still card says it as the phone's does; a tap loads the page again (the engine comes with it).
  if (!expanded) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="The map didn’t load. Tap to try again" onPress={() => { void tryAgain(); }} style={[styles.card, cardHeight ? { height: cardHeight } : null, edge && styles.cardEdge]}>
        <MapCardFailed />
      </Pressable>
    );
  }
  // No boxes: the words at the left, Try again in ink (it loads the page again) and Go back as words. A page that states one thing, placed as one
  // (PlainPage), with the same headline and button as its sibling pages (Something went wrong, Could not load).
  if (noBoxes(41)) {
    return (
      <View style={[styles.fill, styles.plainFill]}>
        <PlainPage groupStyle={{ width: '100%', maxWidth: PLAIN_MEASURE, alignSelf: 'center' }}>
          <PlainNote size="xl" title="The map didn’t load" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => { void tryAgain(); } }} secondary={onBack ? { label: 'Go back', onPress: onBack } : null} />
        </PlainPage>
      </View>
    );
  }
  return (
    <View style={expanded ? styles.fill : styles.card}>
      <Text style={styles.title}>The map didn’t load</Text>
      <Text style={styles.body}>Check your connection and try again.</Text>
      <Button label="Try again" onPress={() => { void tryAgain(); }} style={{ marginTop: spacing.md }} />
      {expanded && onBack ? <Button label="Go back" variant="secondary" onPress={onBack} style={{ marginTop: spacing.md }} /> : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // As tall as the map's own card (cardFit), so nothing under it moves when the map takes over.
  card: { height: CARD_HEIGHT, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', gap: 4, padding: spacing.xl },
  // As the map's own card out to the screen's sides (WebMap's cardEdge).
  cardEdge: { marginHorizontal: -spacing.lg, borderRadius: 0, borderWidth: 0 },
  fill: { flex: 1, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center', gap: 4, padding: spacing.xl },
  title: { ...typography.bodyStrong, color: colors.text, textAlign: 'center' },
  body: { ...typography.small, color: colors.textMuted, textAlign: 'center' },
  plainFill: { alignItems: 'stretch', justifyContent: 'flex-start', paddingVertical: 0 },
});
