import * as maplibregl from 'maplibre-gl';

import { PAINT_WATCH_JS } from '@/components/map/engineLoader';
import { STYLE } from '@/components/map/look';
import { loadMapCss } from '@/components/map/mapCss';
import { TOWN_FLIGHT_JS, type TownFlightApi, type TownFlightSetup } from '@/components/map/townFlight';

const run = new Function(`return ${TOWN_FLIGHT_JS}`)() as (map: maplibregl.Map, setup: TownFlightSetup, tell: (what: 'ready') => void) => TownFlightApi;
const watch = new Function(`return ${PAINT_WATCH_JS}`)() as (map: maplibregl.Map, tell: (what: string) => void) => { stop: () => void };

/**
 * Sign-up's town map, live, in the page's own box. Only reached through WebMap, the one door to the map engine (as
 * snapshotWeb is): never import this file from anywhere else.
 */
export async function openTownMap(box: HTMLElement, setup: TownFlightSetup, on: { ready: () => void; fail: () => void }): Promise<{ api: TownFlightApi; close: () => void }> {
  await loadMapCss();
  // Its own box inside: the engine's stylesheet lays out the one it is given, and would undo the page's.
  const holder = document.createElement('div');
  holder.style.cssText = 'width:100%;height:100%';
  box.appendChild(holder);
  const map = new maplibregl.Map({
    container: holder,
    style: STYLE,
    interactive: false,
    attributionControl: false,
    // The ground drawn ahead of the flight is kept until the flight has passed it (townFlight's `ahead`).
    maxTileCacheSize: 160,
    // A phone's third pixel is not worth a third of the flight's frames.
    pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
  });
  const paint = watch(map, (what) => { if (what === 'fail') on.fail(); });
  const api = run(map, setup, on.ready);
  return { api, close: () => { api.stop(); paint.stop(); try { map.remove(); } catch { /* already gone */ } holder.remove(); } };
}
