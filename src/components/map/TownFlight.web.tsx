import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { TownFlightApi } from '@/components/map/townFlight';
import type { TownFlightProps } from '@/components/map/TownFlight';

/** How many times a map that would not start is made again. */
const TRIES = 3;

/** The browser's: the map engine on the page itself. See townFlight. */
export function TownFlight({ setup, at, near, courts, look, pad, picker, onReady }: TownFlightProps) {
  const box = useRef<View>(null);
  const [api, setApi] = useState<TownFlightApi | null>(null);
  const [turn, setTurn] = useState(0);
  const now = useRef({ setup, at, pad, onReady });
  now.current = { setup, at, pad, onReady };
  useEffect(() => {
    let gone = false;
    let close: (() => void) | null = null;
    let again: ReturnType<typeof setTimeout> | undefined;
    const fail = () => { if (!gone && turn < TRIES - 1) { clearTimeout(again); again = setTimeout(() => setTurn((n) => n + 1), 2000 * (turn + 1)); } };
    import('@/components/map/WebMap')
      .then((m) => (gone ? null : m.openTownMap(box.current as unknown as HTMLElement, { ...now.current.setup, at: now.current.at, pad: now.current.pad }, { ready: () => { if (!gone) now.current.onReady(); }, fail })))
      .then((made) => { if (!made) return; if (gone) { made.close(); return; } close = made.close; setApi(made.api); })
      // No engine (no signal, a browser without WebGL): the page is whole without its map.
      .catch(fail);
    return () => { gone = true; clearTimeout(again); setApi(null); close?.(); };
  }, [turn]);
  useEffect(() => { api?.pad(pad); }, [api, pad]);
  useEffect(() => { api?.go(at); }, [api, at]);
  // Sent again for each town: two spots close together can share one list, and a new flight clears it.
  useEffect(() => { if (courts) api?.courts(courts); }, [api, courts, at]);
  useEffect(() => { if (near) api?.near(near); }, [api, near]);
  useEffect(() => { api?.look(look); }, [api, look, at]); // eslint-disable-line react-hooks/exhaustive-deps -- a new flight drops the place looked at
  useEffect(() => { picker.current = api ? (x, y, got) => got(api.pick(x, y)) : null; return () => { picker.current = null; }; }, [api, picker]);
  return <View ref={box} style={StyleSheet.absoluteFill} />;
}
