import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { ENGINE_JS, PAINT_WATCH_JS } from '@/components/map/engineLoader';
import { STYLE } from '@/components/map/look';
import { TOWN_FLIGHT_JS, type Spot, type TownCourt, type TownFlightSetup, type TownPad, type TownSpot } from '@/components/map/townFlight';

export interface TownFlightProps {
  /** Read once, as the map is made. */
  setup: Omit<TownFlightSetup, 'at' | 'pad'>;
  at: TownSpot | null;
  courts: TownCourt[] | null;
  pad: TownPad;
  /** Where the next town is likely to be, before it has a name. */
  near: Spot | null;
  /** Which of `courts` is looked at closer, or -1. */
  look: number;
  /** Filled in with "which court is under this tap": answers with its place in `courts`, or -1. */
  picker: React.RefObject<((x: number, y: number, got: (court: number) => void) => void) | null>;
  /** The map has drawn what is on screen. */
  onReady: () => void;
}

/** How many times a map that would not start is made again. */
const TRIES = 3;

/** The phone's: the same map engine in a web view, as every map on the phone (MapCanvas). See townFlight. */
export function TownFlight({ setup, at, near, courts, look, pad, picker, onReady }: TownFlightProps) {
  const web = useRef<WebView>(null);
  const [up, setUp] = useState(false);
  const [turn, setTurn] = useState(0);
  const asked = useRef<((court: number) => void) | null>(null);
  const again = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(again.current), []);
  // Out of tries, the last one is left as it is: its streets can still come, and it goes on listening.
  const fail = () => { if (turn < TRIES - 1) { setUp(false); clearTimeout(again.current); again.current = setTimeout(() => setTurn((n) => n + 1), 2000 * (turn + 1)); } };
  // In a page's script: a "<" in a court's name must not end it.
  const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const html = useMemo(() => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>html,body,#m{margin:0;width:100%;height:100%;background:${setup.look.background?.fill ?? 'transparent'};overflow:hidden}.maplibregl-ctrl{display:none}</style></head>
<body><div id="m"></div><script>
var post=function(o){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(o))},api=null;
function start(){
var map=new maplibregl.Map({container:'m',style:'${STYLE}',interactive:false,attributionControl:false,maxTileCacheSize:160,pixelRatio:Math.min(window.devicePixelRatio||1,2)});
(${PAINT_WATCH_JS})(map,function(w){if(w==='fail')post({type:'fail'})});
api=(${TOWN_FLIGHT_JS})(map,${json({ ...setup, at, pad })},function(w){post({type:w})});
post({type:'made'});
}
${ENGINE_JS}
</script></body></html>`, [turn]); // eslint-disable-line react-hooks/exhaustive-deps
  const tell = (js: string) => web.current?.injectJavaScript(`try{${js}}catch(e){}true;`);
  useEffect(() => { if (up) tell(`api.pad(${json(pad)})`); }, [up, pad]);
  useEffect(() => { if (up) tell(`api.go(${json(at)})`); }, [up, at]);
  useEffect(() => { if (up && courts) tell(`api.courts(${json(courts)})`); }, [up, courts, at]);
  useEffect(() => { if (up && near) tell(`api.near(${json(near)})`); }, [up, near]);
  useEffect(() => { if (up) tell(`api.look(${look})`); }, [up, look, at]); // eslint-disable-line react-hooks/exhaustive-deps -- a new flight drops the place looked at
  useEffect(() => {
    picker.current = up ? (x, y, got) => { asked.current = got; tell(`post({type:'pick',i:api.pick(${x},${y})})`); } : null;
    return () => { picker.current = null; };
  }, [up, picker]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <WebView
        key={turn}
        ref={web}
        source={{ html, baseUrl: 'https://app.courtsidebase.com' }}
        originWhitelist={['*']}
        style={styles.web}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        javaScriptEnabled
        onMessage={(e) => {
          let msg: { type?: string; i?: number };
          try { msg = JSON.parse(e.nativeEvent.data); } catch { return; }
          if (msg.type === 'made') setUp(true);
          else if (msg.type === 'ready') onReady();
          else if (msg.type === 'pick') { const got = asked.current; asked.current = null; got?.(msg.i ?? -1); }
          else if (msg.type === 'fail') fail();
        }}
        onError={fail}
        onContentProcessDidTerminate={fail}
        onRenderProcessGone={fail}
      />
    </View>
  );
}

const styles = StyleSheet.create({ web: { flex: 1, backgroundColor: 'transparent' } });
