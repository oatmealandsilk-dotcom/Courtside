import type { Look } from '@/components/map/look';
import { SWOOP_JS } from '@/components/map/swoop';

/*
 * Sign-up's "Where do you play?" map: one live map from the whole country down to the town picked (Dec 28, owner: "Zooming
 * into the city you select should also be better animation"; before, a picture of the country was blown up three times and
 * a picture of the town faded in over it).
 *
 * A town picked is one unbroken flight of the map's own camera (the check-in zoom's swoop, slower), and its courts come up
 * from its middle outward as the camera lands. The map lies flat all the way, and its names go as it sets off and come
 * back as it lands, over ground already drawn (`ahead`): names popping in and out on the way down were what made it look rough (Dec 31, owner: "the zoom in can
 * be still way more smooth"). The courts: the few the page lists at full size and named, the rest small and quiet
 * (Dec 31, owner, of twenty the same size: "Needs rework"). One of them can then be looked at closer, from its row or a tap.
 *
 * Plain JavaScript in a string, as the swoop and the pins are: a phone's map is MapLibre in a web view (TownFlight), a
 * browser's is on the page itself (townMapWeb), and both run this very text.
 */

export interface Spot { lat: number; lng: number }
/** A town, and how close in on it where that is not the setup's own `zoom`. */
export interface TownSpot extends Spot { zoom?: number }
/** A place to play, as the map needs it. */
export interface TownCourt extends Spot { name: string; count: number; /** One of the few the page lists: full size, and named. */ top: boolean }
export interface TownPad { top: number; bottom: number }

export interface TownFlightSetup {
  look: Look;
  wide: { center: Spot; zoom: number };
  /** How close in on a town. */
  zoom: number;
  /** What the page's words and its button cover: the camera looks at the middle of what is left. */
  pad: TownPad;
  /** The town to open on, if one is already picked. */
  at: TownSpot | null;
  colors: { dot: string; edge: string; ink: string; quiet: string };
  /** Reduce Motion: every move is simply there. */
  still: boolean;
}

/** The running map. */
export interface TownFlightApi {
  go: (at: TownSpot | null) => void;
  courts: (list: TownCourt[]) => void;
  pad: (pad: TownPad) => void;
  /** Where a town may be picked next: the streets on the way there are asked for ahead. */
  near: (at: Spot) => void;
  /** Closer in on one of the courts sent (its place in the list), its name under it; -1 back out to the town. */
  look: (i: number) => void;
  /** Which of the courts sent is under a tap at x, y of the map, or -1. */
  pick: (x: number, y: number) => number;
  /** The map is about to go: nothing waiting to happen on it happens. */
  stop: () => void;
}

/** `function(map, setup, tell)`: run as the map is made. `tell('ready')` once it has drawn what is on screen. */
export const TOWN_FLIGHT_JS = `function(map,o,tell){
// How close in: the setup's own, or the town's.
var base=o.zoom;function close(){o.zoom=o.at&&o.at.zoom||base}close();
var swoop=${SWOOP_JS},at=o.at,list=[],up=false,landed=!!o.at,run=null,raf={},told=false,dead=false,shown=[],on=-1,want=-1,words=null;
function look(l){for(var id in l){if(!map.getLayer(id))continue;var r=l[id];
  var paint=function(n,v){map.setPaintProperty(id,n+'-transition',{duration:0,delay:0});map.setPaintProperty(id,n,v)};
  try{if(r.hide){map.setLayoutProperty(id,'visibility','none');continue}
  if(r.minZoom!=null)map.setLayerZoomRange(id,r.minZoom,24);
  if(r.fill){paint(id==='background'?'background-color':'fill-color',r.fill);if(id!=='background')paint('fill-outline-color',r.fill)}
  if(r.line)paint('line-color',r.line);if(r.opacity!=null)paint('line-opacity',r.opacity);if(r.width!=null)paint('line-width',r.width);
  if(r.size!=null)map.setLayoutProperty(id,'text-size',r.size);if(r.text)paint('text-color',r.text);if(r.halo)paint('text-halo-color',r.halo)}catch(e){}}}
// Where a spot falls at a zoom, in points (the map's own flat projection, 512-point tiles).
function flat(p,z){var w=512*Math.pow(2,z),s=Math.sin(p.lat*Math.PI/180);return{x:(p.lng+180)/360*w,y:(0.5-Math.log((1+s)/(1-s))/(4*Math.PI))*w}}
// Spots that would touch are one, under the first of them; their courts add up.
function apart(all,z,gap,most){var out=[];all.forEach(function(c,i){var q=flat(c,z),j,k;for(j=0;j<out.length;j++){k=out[j];var dx=k.x-q.x,dy=k.y-q.y;if(dx*dx+dy*dy<gap*gap&&!(k.top&&c.top)){k.n+=c.count||0;return}}
  if(out.length<most)out.push({i:i,x:q.x,y:q.y,lat:c.lat,lng:c.lng,name:c.name||'',n:c.count||0,top:!!c.top,k:c.k})});return out}
function shapes(a,more){return{type:'FeatureCollection',features:a.map(function(d,i){return{type:'Feature',id:i+1,properties:more(d,i),geometry:{type:'Point',coordinates:[d.lng,d.lat]}}})}}
// Each spot comes in on its own moment ('d', 0 to 1), by the map's own feature state: nothing is laid out again.
function rise(src,ds,ms){cancelAnimationFrame(raf[src]);if(o.still)ms=0;var t0=0,each=ms?320/(ms+320):1;
  function step(t){if(!t0)t0=t;var p=ms?Math.min(1,(t-t0)/(ms+320)):1;
    if(dead)return;
    ds.forEach(function(d,i){var u=Math.max(0,Math.min(1,(p-d*(1-each))/each));u=1-Math.pow(1-u,3);try{map.setFeatureState({source:src,id:i+1},{up:u})}catch(e){}});
    if(p<1)raf[src]=requestAnimationFrame(step)}
  if(ms)raf[src]=requestAnimationFrame(step);else step(1)}
var dark=parseInt(o.colors.edge.slice(1,3),16)<128;
// 14 by 20 points in a picture of 22 by 28 (room for its shadow), three times as sharp.
function mini(){var S=3,c=document.createElement('canvas');c.width=22*S;c.height=28*S;var g=c.getContext('2d'),x=4,y=4,w=14,h=20,q=2.5;g.scale(S,S);
  g.shadowColor='rgba(0,0,0,.2)';g.shadowBlur=3*S;g.shadowOffsetY=S;g.fillStyle=o.colors.dot;
  g.beginPath();g.moveTo(x+q,y);g.arcTo(x+w,y,x+w,y+h,q);g.arcTo(x+w,y+h,x,y+h,q);g.arcTo(x,y+h,x,y,q);g.arcTo(x,y,x+w,y,q);g.closePath();g.fill();
  g.shadowColor='transparent';g.strokeStyle=dark?o.colors.edge:'#FFFFFF';g.lineWidth=.9;
  g.beginPath();g.rect(6.5,6.5,9,15);g.moveTo(5,14);g.lineTo(17,14);g.moveTo(11,10);g.lineTo(11,18);g.stroke();
  return g.getImageData(0,0,c.width,c.height)}
var UP=['coalesce',['feature-state','up'],0];
function build(){
  var labels,ls=map.getStyle().layers,i,font=['Noto Sans Regular'];
  for(i=0;i<ls.length;i++)if(ls[i].type==='symbol'){labels=ls[i].id;break}
  try{font=map.getLayoutProperty('label_city','text-font')||font}catch(e){}
  map.addSource('cs-courts',{type:'geojson',data:shapes([],null)});
  // Each place to play is a small court seen from above (Dec 29, owner, of dots, courts and numbers: "Little courts"; the
  // ringed, glowing dots before it "kinda look disgusting").
  map.addImage('cs-mini',mini(),{pixelRatio:3});
  map.addLayer({id:'cs-court',type:'symbol',source:'cs-courts',layout:{'icon-image':'cs-mini','icon-size':['get','size'],'symbol-sort-key':['get','size'],'icon-allow-overlap':true,'icon-ignore-placement':true},paint:{'icon-opacity':['*',UP,['get','dim']]}},labels);
  // The town flown to: one light to follow all the way down, gone as its courts come up around it.
  map.addSource('cs-aim',{type:'geojson',data:shapes([],null)});
  map.addLayer({id:'cs-aim-glow',type:'circle',source:'cs-aim',paint:{'circle-color':o.colors.dot,'circle-radius':26,'circle-blur':1,'circle-opacity':0}},labels);
  map.addLayer({id:'cs-aim',type:'circle',source:'cs-aim',paint:{'circle-color':o.colors.dot,'circle-radius':5,'circle-opacity':0,'circle-stroke-color':o.colors.edge,'circle-stroke-width':1.5,'circle-stroke-opacity':0}},labels);
  // Unseen, over every court, and placed before the courts' names: one is laid where no court is. Both after the cities' own, which never give way.
  map.addImage('cs-none',{width:14,height:16,data:new Uint8Array(14*16*4)});
  map.addLayer({id:'cs-court-room',type:'symbol',source:'cs-courts',layout:{'icon-image':'cs-none','icon-size':['get','size'],'icon-allow-overlap':true,'icon-padding':0}},map.getLayer('label_city')?'label_city':undefined);
  map.addLayer({id:'cs-court-name',type:'symbol',source:'cs-courts',filter:['has','label'],layout:{'text-field':['format',['get','label'],{},['get','sub'],{'font-scale':0.86,'text-color':o.colors.quiet}],'text-font':font,'text-size':12.5,'text-max-width':10,'text-line-height':1.25,'text-variable-anchor':['top','bottom','left','right'],'text-radial-offset':['get','off'],'text-justify':'auto','text-padding':2,'symbol-sort-key':['get','rank']},
    paint:{'text-color':o.colors.ink,'text-halo-color':o.colors.edge,'text-halo-width':1.6,'text-opacity':0,'text-opacity-transition':{duration:o.still?0:420,delay:0}}},'cs-court-room');
  // One of each drawn, unseen, while the map is still coming up: a phone readies its drawing of a new kind of thing the first
  // time it is asked to, which held the camera still in the middle of the ride.
  if(!landed&&!at&&!o.still){var c=o.wide.center;map.getSource('cs-courts').setData(shapes([c],function(){return{rank:0,size:1,dim:1,off:1}}));map.getSource('cs-aim').setData(shapes([c],function(){return{}}));
    map.setPaintProperty('cs-aim','circle-opacity',.01);map.setPaintProperty('cs-aim-glow','circle-opacity',.01)}
}
// Every name on the map but the courts' own, off for the flight and back after it.
function quiet(yes,ms){if(o.still)return;try{if(!words){words=[];map.getStyle().layers.forEach(function(l){if(l.type!=='symbol'||l.id.indexOf('cs-')===0)return;
  ['text-opacity','icon-opacity'].forEach(function(p){var v=map.getPaintProperty(l.id,p);words.push([l.id,p,v==null?1:v])})})}
  words.forEach(function(w){map.setPaintProperty(w[0],w[1]+'-transition',{duration:ms!=null?ms:yes?240:620,delay:0});map.setPaintProperty(w[0],w[1],yes?0:w[2])})}catch(e){}}
function aim(on){if(o.still)return;try{if(on)map.getSource('cs-aim').setData(shapes([at],function(){return{}}));
  [['cs-aim','circle-opacity',1],['cs-aim','circle-stroke-opacity',1],['cs-aim-glow','circle-opacity',dark?0.4:0.16]].forEach(function(l){map.setPaintProperty(l[0],l[1]+'-transition',{duration:on?260:520,delay:0});map.setPaintProperty(l[0],l[1],on?l[2]:0)})}catch(e){}}
function names(yes){try{map.setPaintProperty('cs-court-name','text-opacity',yes?1:0)}catch(e){}}
// The courts as they stand now: the one looked at largest, with how many courts under its name.
function draw(){map.getSource('cs-courts').setData(shapes(shown,function(d,i){var me=d.k===on,p={rank:me?-1:i,size:me?1.35:d.top?1:.62,dim:me||(d.top&&on<0)?1:d.top?.75:.55,off:me?1.35:1.05};
  if((d.top||me)&&d.name){p.label=d.name;p.sub=me?'\\n'+(d.n===1?'1 court':d.n+' courts'):''}return p}))}
// The town's courts, from its middle outward, the few the page lists by name.
function show(){
  if(dead||!up||!landed||!at||!list.length)return;
  // The listed first, in the page's order: a court beside one of them is under it.
  var a=apart(list.map(function(c,k){return{lat:c.lat,lng:c.lng,name:c.name,count:c.count,top:c.top,k:k}}).sort(function(p,q){return (q.top?1:0)-(p.top?1:0)||(p.top?p.k-q.k:q.count-p.count)}),o.zoom,24,40),c=flat(at,o.zoom),far=1;
  a.forEach(function(d){d.n=list[d.k].count;d.d=Math.sqrt(Math.pow(d.x-c.x,2)+Math.pow(d.y-c.y,2));if(d.d>far)far=d.d});
  // Only those the map is clear at: none half faded into the page, or cut by the screen's side.
  var bx=map.getContainer(),hw=bx.clientWidth/2-14,hh=(bx.clientHeight-o.pad.top-o.pad.bottom)/2;
  shown=a.filter(function(d){return d.top||(Math.abs(d.x-c.x)<hw&&d.y-c.y>40-hh&&d.y-c.y<hh-24)});
  map.removeFeatureState({source:'cs-courts'});draw();
  rise('cs-courts',shown.map(function(d){return d.d/far}),620);
  setTimeout(function(){if(landed&&!dead)names(true)},o.still?0:560);
  // One tapped in the list on the way down: seen in its town first, then closer.
  if(want>=0)setTimeout(function(){var w=want;want=-1;if(w>=0&&!dead)closer(w)},o.still?0:700);
}
function closer(i){if(!up||!landed||!at||!shown.length){want=i;return}want=-1;if(i===on)return;var c=i<0?null:list[i];on=c?i:-1;if(run){var old=run;run=null;old.stop()}draw();
  var to=c?{center:[c.lng,c.lat],zoom:base+1.6}:{center:[at.lng,at.lat],zoom:o.zoom};to.padding=room();if(o.still)map.jumpTo(to);else{to.duration=900;to.essential=true;to.easing=function(t){return 1-Math.pow(1-t,3)};map.easeTo(to)}}
function clear(){cancelAnimationFrame(raf['cs-courts']);names(false);list=[];shown=[];on=-1;try{map.getSource('cs-courts').setData(shapes([],null));map.removeFeatureState({source:'cs-courts'})}catch(e){}}
// The ground on the way down, drawn before the ride: under a still of the map as it stands, the camera stops at the zooms over
// the spot until their streets are in, and goes back. The map keeps what it has drawn, so the ride has it at once; asked for
// only as the camera passed, half of it came too late and the ride ran over bare ground (seen on an iPhone, Dec 31).
// Every other zoom from the bottom up first (the map stretches one over the next), four and a half seconds at most; then those
// between, while it is still quick. Before the town has a name its zoom is not known: from 9, which most towns' ground stretches
// from. Where time runs out first there is no ride: the still stays up, the camera goes straight to the town, and the still
// fades once its streets are in ("arrive").
var been=null,trip=null,sent={};
function by(a,b){return !!a&&!!b&&Math.abs(a.lat-b.lat)<0.15&&Math.abs(a.lng-b.lng)<0.18}
// All of it asked for at once, in the map's own addresses: the stops then find it on the phone.
function fetchWay(p){try{var st=map.getStyle();Object.keys(st.sources).forEach(function(id){var src=map.getSource(id);if(!src||src.type!=='vector'||!src.tiles||!src.tiles.length)return;
  for(var z=Math.floor(o.zoom);z>Math.ceil(o.wide.zoom);z--){var n=Math.pow(2,z),q=flat(p,z),w=map.getContainer().clientWidth/2,h=map.getContainer().clientHeight/2,x,y;
    for(x=Math.floor((q.x-w)/512);x<=Math.floor((q.x+w)/512);x++)for(y=Math.floor((q.y-h)/512);y<=Math.floor((q.y+h)/512);y++){if(y<0||y>=n)continue;
      var u=src.tiles[0].replace('{z}',z).replace('{x}',(x+n)%n).replace('{y}',y);if(sent[u])continue;sent[u]=1;fetch(u,{mode:'cors',credentials:'omit'}).catch(function(){})}}})}catch(e){}}
// A map still waiting for its list of streets has none missing: not drawn yet, all the same.
// One that failed to come counts as in with the map, so those are counted here.
var lost=0;map.on('error',function(e){if(e&&(e.tile||e.sourceId))lost++});
function drawn(){try{var st=map.getStyle().sources;return map.areTilesLoaded()&&Object.keys(st).every(function(id){return st[id].type!=='vector'||!!map.getSource(id).tiles})}catch(e){return false}}
function ahead(p,then){
  if(o.still||by(been,p)){then();return}
  if(trip&&by(trip.p,p)){trip.then=then;return}
  if(trip)trip.stop();
  fetchWay(p);
  var must=[],more=[],due=false,ok=true,had=lost,known=!!at&&by(at,p),top=known?o.zoom:Math.min(o.zoom,9),z;for(z=known?top:Math.min(o.zoom,top+1);z>Math.ceil(o.wide.zoom);z--)(Math.abs(top-z)%2?more:must).push(z);
  var me=trip={p:p,then:then,stop:function(){if(trip===me)trip=null;clearTimeout(cap);back();lift(0)}},began=0,t0=0,pic=null,was=null,cap=setTimeout(end,4500);
  function back(){if(was)try{map.jumpTo(was)}catch(e){}was=null}
  function lift(ms){var c=pic;pic=null;if(!c)return;c.style.transition='opacity '+ms+'ms';c.style.opacity=0;setTimeout(function(){c.remove()},ms+30)}
  function end(){if(trip!==me)return;clearTimeout(cap);ok=ok&&!must.length&&!due&&lost===had;if(!ok&&at&&by(at,p)){arrive();return}trip=null;if(ok)been=p;
    // About to set off: the names go under the still, or those of the ground just drawn flash up in a heap as it lifts.
    var off=!!at&&by(at,p);if(off)quiet(true,0);back();
    // The still goes once the map stands where it stood again.
    map.once('render',function(){if(dead)return;if(off)lift(220);else setTimeout(function(){lift(160)},380);me.then()});map.triggerRepaint()}
  function arrive(){me.landing=true;var t1=0,there=function(){map.jumpTo({center:[at.lng,at.lat],zoom:o.zoom,pitch:0,bearing:0,padding:room()})};was=null;there();
    requestAnimationFrame(function look(t){if(trip!==me||dead)return;if(!t1){t1=t;requestAnimationFrame(look);return}
      var come=drawn();if(!come&&t-t1<5000){requestAnimationFrame(look);return}
      trip=null;landed=true;been=at;there();aim(false);quiet(false,0);lift(520);show()})}
  function stop(t){if(trip!==me||dead)return;if(!began)began=t;due=must.length>0;var to=due?must.shift():t-began<1100?more.shift():null;if(!to){end();return}
    map.jumpTo({center:[p.lng,p.lat],zoom:to});t0=0;requestAnimationFrame(wait)}
  function wait(t){if(trip!==me||dead)return;if(!t0){t0=t;requestAnimationFrame(wait);return}
    var there=drawn();
    if(there||t-t0>(due?2200:1200)){if(due&&!there)ok=false;due=false;stop(t);return}requestAnimationFrame(wait)}
  map.once('render',function(){if(trip!==me||dead)return;
    try{var g=map.getCanvas();pic=document.createElement('canvas');pic.width=g.width;pic.height=g.height;pic.getContext('2d').drawImage(g,0,0);pic.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none';map.getContainer().appendChild(pic)}catch(e){pic=null}
    var c=map.getCenter();was={center:[c.lng,c.lat],zoom:map.getZoom(),pitch:0,bearing:0};requestAnimationFrame(stop)});
  map.triggerRepaint();
}
function fly(){
  if(run){var old=run;run=null;old.stop()}
  // Its courts can be in before it sets off: they wait for the landing.
  var came=list;landed=false;clear();list=came;
  aim(!!at);quiet(!!at);
  if(!at){if(o.still)map.jumpTo({center:[o.wide.center.lng,o.wide.center.lat],zoom:o.wide.zoom,pitch:0,bearing:0,padding:room()});else map.flyTo({center:[o.wide.center.lng,o.wide.center.lat],zoom:o.wide.zoom,pitch:0,bearing:0,padding:room(),duration:1500,essential:true});return}
  var from=map.getCenter(),near=map.getZoom()>8&&Math.abs(from.lat-at.lat)<0.7&&Math.abs(from.lng-at.lng)<0.9,ms=near?1500:3400,me={};
  if(o.still)map.setPadding(room());
  // Slow away, even through the middle, and a long soft landing.
  run=me;var h=swoop(map,{lat:at.lat,lng:at.lng,zoom:o.zoom,still:o.still,up:true,now:true,wait:0,id:1,ms:ms,ease:[0.42,0,0.16,1],pitch:0,peak:0.4,turn:0,turnPeak:0.5,pull:0,pullEnd:0,fed:true,room:room()},function(){});
  if(run===me)run=h;
  // The last of the landing is a drift: the courts come up in it, not after it.
  setTimeout(function(){if(run===h&&!dead){landed=true;been=at;aim(false);quiet(false);show()}},o.still?0:ms*0.74);
}
function room(){return{top:o.pad.top,bottom:o.pad.bottom,left:0,right:0}}
function same(a,b){return a===b||(!!a&&!!b&&a.lat===b.lat&&a.lng===b.lng&&(a.zoom||0)===(b.zoom||0))}
map.setPadding(room());
map.jumpTo(at?{center:[at.lng,at.lat],zoom:o.zoom}:{center:[o.wide.center.lng,o.wide.center.lat],zoom:o.wide.zoom});
function ready(){if(told||dead)return;told=true;
  // The first drawing's stand-ins (build) go before anyone sees the map.
  if(!at||landed){aim(false);if(!list.length)clear()}
  tell('ready');show()}
map.on('style.load',function(){if(up)return;look(o.look);try{build()}catch(e){}up=true;map.once('idle',ready);setTimeout(ready,4000);if(!landed&&at)fly()});
return{
  go:function(to){if(same(to,at))return;at=o.at=to;close();list=[];want=-1;if(up){if(trip&&(trip.landing||!(at&&by(trip.p,at))))trip.stop();if(!at)fly();else{var me=at;if(run){var old=run;run=null;old.stop()}landed=false;clear();ahead(at,function(){if(at===me)fly()})}}else{landed=!!at;map.jumpTo(at?{center:[at.lng,at.lat],zoom:o.zoom}:{center:[o.wide.center.lng,o.wide.center.lat],zoom:o.wide.zoom})}},
  courts:function(l){list=l||[];if(told)show()},
  pad:function(p){if(p.top===o.pad.top&&p.bottom===o.pad.bottom)return;o.pad=p;if(!trip&&!map.isMoving())map.easeTo({padding:room(),duration:o.still||!told?0:300,essential:true})},
  look:closer,
  near:function(p){if(up&&!at&&!map.isMoving())ahead(p,function(){})},
  pick:function(x,y){if(!up||!landed)return -1;var best=-1,far=24*24;shown.forEach(function(d){if(!d.name)return;var q=map.project([d.lng,d.lat]),e=Math.pow(q.x-x,2)+Math.pow(q.y-y,2);if(e<far){far=e;best=d.k}});return best},
  stop:function(){dead=true;trip=null;for(var k in raf)cancelAnimationFrame(raf[k]);if(run){var h=run;run=null;if(h.stop)h.stop()}}
}}`;
