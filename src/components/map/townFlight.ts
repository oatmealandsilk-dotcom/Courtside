import type { Look } from '@/components/map/look';
import { SWOOP_JS } from '@/components/map/swoop';

/*
 * Sign-up's "Where do you play?" map: one live map from the whole country down to the town picked (Dec 28, owner: "Zooming
 * into the city you select should also be better animation"; before, a picture of the country was blown up three times and
 * a picture of the town faded in over it).
 *
 * Far out, the towns the app knows are small lights that can be tapped. A town picked is one unbroken flight of the map's
 * own camera (the check-in zoom's swoop, slower), and its courts come up from its middle outward as the camera lands.
 *
 * Plain JavaScript in a string, as the swoop and the pins are: a phone's map is MapLibre in a web view (TownFlight), a
 * browser's is on the page itself (townMapWeb), and both run this very text.
 */

export interface Spot { lat: number; lng: number }
/** A place to play, as the map needs it. */
export interface TownCourt extends Spot { name: string; count: number }
export interface TownPad { top: number; bottom: number }

export interface TownFlightSetup {
  look: Look;
  wide: { center: Spot; zoom: number };
  /** How close in on a town. */
  zoom: number;
  towns: Spot[];
  /** What the page's words and its button cover: the camera looks at the middle of what is left. */
  pad: TownPad;
  /** The town to open on, if one is already picked. */
  at: Spot | null;
  colors: { dot: string; edge: string; ink: string; quiet: string };
  /** Reduce Motion: every move is simply there. */
  still: boolean;
}

/** The running map. */
export interface TownFlightApi {
  go: (at: Spot | null) => void;
  courts: (list: TownCourt[]) => void;
  pad: (pad: TownPad) => void;
  /** Which of `towns` is under a tap at x, y of the map, or -1. */
  pick: (x: number, y: number) => number;
  /** The map is about to go: nothing waiting to happen on it happens. */
  stop: () => void;
}

/** `function(map, setup, tell)`: run as the map is made. `tell('ready')` once it has drawn what is on screen. */
export const TOWN_FLIGHT_JS = `function(map,o,tell){
var swoop=${SWOOP_JS},at=o.at,list=[],up=false,landed=!!o.at,run=null,raf={},told=false,lights=[],dead=false;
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
function apart(all,z,gap,most){var out=[];all.forEach(function(c,i){var q=flat(c,z),j,k;for(j=0;j<out.length;j++){k=out[j];var dx=k.x-q.x,dy=k.y-q.y;if(dx*dx+dy*dy<gap*gap){k.n+=c.count||0;return}}
  if(out.length<most)out.push({i:i,x:q.x,y:q.y,lat:c.lat,lng:c.lng,name:c.name||'',n:c.count||0})});return out}
function shapes(a,more){return{type:'FeatureCollection',features:a.map(function(d,i){return{type:'Feature',id:i+1,properties:more(d,i),geometry:{type:'Point',coordinates:[d.lng,d.lat]}}})}}
// Each spot grows in on its own moment ('d', 0 to 1), by the map's own feature state: nothing is laid out again.
function rise(src,ds,ms){cancelAnimationFrame(raf[src]);if(o.still)ms=0;var t0=0,each=ms?320/(ms+320):1;
  function step(t){if(!t0)t0=t;var p=ms?Math.min(1,(t-t0)/(ms+320)):1;
    if(dead)return;
    ds.forEach(function(d,i){var u=Math.max(0,Math.min(1,(p-d*(1-each))/each));u=1-Math.pow(1-u,3);try{map.setFeatureState({source:src,id:i+1},{up:u})}catch(e){}});
    if(p<1)raf[src]=requestAnimationFrame(step)}
  if(ms)raf[src]=requestAnimationFrame(step);else step(1)}
var UP=['coalesce',['feature-state','up'],0];
function build(){
  var labels,ls=map.getStyle().layers,i,font=['Noto Sans Regular'];
  for(i=0;i<ls.length;i++)if(ls[i].type==='symbol'){labels=ls[i].id;break}
  try{font=map.getLayoutProperty('label_city','text-font')||font}catch(e){}
  lights=apart(o.towns,o.wide.zoom,9,200);
  map.addSource('cs-towns',{type:'geojson',data:shapes(lights,function(){return{}})});
  map.addSource('cs-courts',{type:'geojson',data:shapes([],null)});
  var z=o.wide.zoom,gone=function(v){return['interpolate',['linear'],['zoom'],z+1.2,['*',v,UP],z+3.2,0]};
  map.addLayer({id:'cs-town-glow',type:'circle',source:'cs-towns',paint:{'circle-color':o.colors.dot,'circle-radius':11,'circle-blur':1,'circle-opacity':gone(0.34)}},labels);
  map.addLayer({id:'cs-town',type:'circle',source:'cs-towns',paint:{'circle-color':o.colors.dot,'circle-radius':['*',2.6,UP],'circle-opacity':gone(1)}},labels);
  var L=window.__look||'A',dark=parseInt(o.colors.edge.slice(1,3),16)<128,card=dark?'#E9EFEA':'#FFFFFF',S=3;
  function draw(w,h,fn){var c=document.createElement('canvas');c.width=w*S;c.height=h*S;var g=c.getContext('2d');g.scale(S,S);fn(g);return g.getImageData(0,0,w*S,h*S)}
  function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
  map.addImage('cs-mini',draw(22,28,function(g){g.shadowColor='rgba(0,0,0,.2)';g.shadowBlur=3*S;g.shadowOffsetY=1*S;g.fillStyle=o.colors.dot;rr(g,4,4,14,20,2.5);g.fill();g.shadowColor='transparent';g.strokeStyle=dark?o.colors.edge:'#FFFFFF';g.lineWidth=.9;g.beginPath();g.rect(6.5,6.5,9,15);g.moveTo(5,14);g.lineTo(17,14);g.moveTo(11,10);g.lineTo(11,18);g.stroke()}),{pixelRatio:S});
  map.addImage('cs-bubble',draw(30,30,function(g){g.shadowColor='rgba(0,0,0,.2)';g.shadowBlur=4*S;g.shadowOffsetY=1*S;g.fillStyle=card;g.beginPath();g.arc(15,15,10.5,0,7);g.fill()}),{pixelRatio:S});
  var many=['>=',['get','n'],2],top=['<',['get','rank'],7];
  var dot=function(id,f,r){map.addLayer({id:id,type:'circle',source:'cs-courts',filter:f,paint:{'circle-color':o.colors.dot,'circle-radius':['*',r,UP],'circle-stroke-color':o.colors.edge,'circle-stroke-width':['*',1,UP]}},labels)};
  var mini=function(id,f){map.addLayer({id:id,type:'symbol',source:'cs-courts',filter:f,layout:{'icon-image':'cs-mini','icon-allow-overlap':true,'icon-ignore-placement':true},paint:{'icon-opacity':UP}},labels)};
  if(L==='A')dot('cs-court',['has','n'],3.4);
  if(L==='B')mini('cs-court',['has','n']);
  if(L==='C'){dot('cs-court',['!',many],2.8);map.addLayer({id:'cs-num',type:'symbol',source:'cs-courts',filter:many,layout:{'icon-image':'cs-bubble','icon-allow-overlap':true,'icon-ignore-placement':true,'text-field':['to-string',['get','n']],'text-font':['Noto Sans Bold'],'text-size':11,'text-allow-overlap':true,'text-ignore-placement':true},paint:{'icon-opacity':UP,'text-opacity':UP,'text-color':'#0F1419'}},labels)}
  if(L==='D'){dot('cs-court',['!',top],2.4);mini('cs-court-top',top)}
  // The town flown to: one light to follow all the way down, gone as its courts come up around it.
  map.addSource('cs-aim',{type:'geojson',data:shapes([],null)});
  map.addLayer({id:'cs-aim-glow',type:'circle',source:'cs-aim',paint:{'circle-color':o.colors.dot,'circle-radius':26,'circle-blur':1,'circle-opacity':0}},labels);
  map.addLayer({id:'cs-aim',type:'circle',source:'cs-aim',paint:{'circle-color':o.colors.dot,'circle-radius':5,'circle-opacity':0,'circle-stroke-color':o.colors.edge,'circle-stroke-width':1.5,'circle-stroke-opacity':0}},labels);
  // Unseen, over every dot, and placed before the courts' names: one is laid where no dot is. Both after the cities' own, which never give way.
  map.addImage('cs-none',{width:18,height:18,data:new Uint8Array(18*18*4)});
  map.addLayer({id:'cs-court-room',type:'symbol',source:'cs-courts',layout:{'icon-image':'cs-none','icon-allow-overlap':true,'icon-padding':0}},map.getLayer('label_city')?'label_city':undefined);
  map.addLayer({id:'cs-court-name',type:'symbol',source:'cs-courts',filter:['has','label'],layout:{'text-field':['format',['get','label'],{},'\\n',{},['get','sub'],{'font-scale':0.86,'text-color':o.colors.quiet}],'text-font':font,'text-size':12,'text-max-width':9,'text-line-height':1.25,'text-variable-anchor':['top','bottom'],'text-radial-offset':1.3,'text-justify':'auto','text-padding':3,'symbol-sort-key':['get','rank']},
    paint:{'text-color':o.colors.ink,'text-halo-color':o.colors.edge,'text-halo-width':1.6,'text-opacity':0,'text-opacity-transition':{duration:o.still?0:420,delay:0}}},'cs-court-room');
}
function aim(on){if(o.still)return;try{if(on)map.getSource('cs-aim').setData(shapes([at],function(){return{}}));
  [['cs-aim','circle-opacity',1],['cs-aim','circle-stroke-opacity',1],['cs-aim-glow','circle-opacity',0.4]].forEach(function(l){map.setPaintProperty(l[0],l[1]+'-transition',{duration:on?260:520,delay:0});map.setPaintProperty(l[0],l[1],on?l[2]:0)})}catch(e){}}
function names(on){try{map.setPaintProperty('cs-court-name','text-opacity',on?1:0)}catch(e){}}
// The town's courts, from its middle outward: a bigger dot for more courts, and the biggest few by name.
function show(){
  if(dead||!up||!landed||!at||!list.length)return;
  var a=apart(list.slice().sort(function(p,q){return q.count-p.count}),o.zoom,22,60),c=flat(at,o.zoom),far=1;
  a.forEach(function(d){d.d=Math.sqrt(Math.pow(d.x-c.x,2)+Math.pow(d.y-c.y,2));if(d.d>far)far=d.d});
  // Only those the map is clear at: none half faded into the page, or cut by the screen's side.
  var bx=map.getContainer(),hw=bx.clientWidth/2-14,hh=(bx.clientHeight-o.pad.top-o.pad.bottom)/2;
  a=a.filter(function(d){return Math.abs(d.x-c.x)<hw&&d.y-c.y>58-hh&&d.y-c.y<hh-34});
  a.sort(function(p,q){return q.n-p.n});
  map.removeFeatureState({source:'cs-courts'});var said={},most=0,box=map.getContainer(),inX=box.clientWidth/2-64,inY=(box.clientHeight-o.pad.top-o.pad.bottom)/2-44;
  map.getSource('cs-courts').setData(shapes(a,function(d,i){var p={n:d.n||1,rank:i};if(most<6&&Math.abs(d.x-c.x)<inX&&Math.abs(d.y-c.y)<inY&&d.name&&d.name!=='Tennis courts'&&d.n>1&&!said[d.name]){said[d.name]=1;most++;p.label=d.name;p.sub=(window.__look||'A')==='C'?'':d.n+' courts'}return p}));
  rise('cs-courts',a.map(function(d){return d.d/far}),620);
  setTimeout(function(){if(landed&&!dead)names(true)},o.still?0:560);
}
function clear(){cancelAnimationFrame(raf['cs-courts']);names(false);list=[];try{map.getSource('cs-courts').setData(shapes([],null));map.removeFeatureState({source:'cs-courts'})}catch(e){}}
function fly(){
  if(run){var old=run;run=null;old.stop()}
  landed=false;clear();
  aim(!!at);
  if(!at){if(o.still)map.jumpTo({center:[o.wide.center.lng,o.wide.center.lat],zoom:o.wide.zoom,pitch:0,bearing:0});else map.flyTo({center:[o.wide.center.lng,o.wide.center.lat],zoom:o.wide.zoom,pitch:0,bearing:0,duration:1500,essential:true});return}
  var from=map.getCenter(),near=map.getZoom()>8&&Math.abs(from.lat-at.lat)<0.7&&Math.abs(from.lng-at.lng)<0.9,ms=near?1500:2800,me={};
  if(!near&&!o.still)under(at);
  // Slow away, quick through the middle, and a long soft landing; the map leans into it, then lies flat.
  run=me;var h=swoop(map,{lat:at.lat,lng:at.lng,zoom:o.zoom,still:o.still,up:true,now:true,wait:0,id:1,ms:ms,ease:[0.45,0,0.12,1],pitch:near?18:42,peak:0.4,turn:0,turnPeak:0.5,pull:0,pullEnd:0},function(){});
  if(run===me)run=h;
  // The last of the landing is a drift: the courts come up in it, not after it.
  setTimeout(function(){if(run===h&&!dead){landed=true;aim(false);show()}},o.still?0:ms*0.74);
}
// The ground the flight passes over, asked for as it sets off (the swoop asks for where it lands).
function under(p){try{var st=map.getStyle(),id,src,z,n,x,y,i;for(id in st.sources){src=map.getSource(id);if(!src||src.type!=='vector'||!src.tiles||!src.tiles.length)continue;
  for(z=4;z<=8;z++){n=Math.pow(2,z);var q=flat(p,z);x=Math.floor(q.x/512-0.5);y=Math.floor(q.y/512-0.5);
    for(i=0;i<4;i++){var tx=(x+i%2+n)%n,ty=y+(i>>1);if(ty<0||ty>=n)continue;fetch(src.tiles[0].replace('{z}',z).replace('{x}',tx).replace('{y}',ty),{mode:'cors',credentials:'omit'}).catch(function(){})}}}}catch(e){}}
function same(a,b){return a===b||(!!a&&!!b&&a.lat===b.lat&&a.lng===b.lng)}
map.setPadding({top:o.pad.top,bottom:o.pad.bottom,left:0,right:0});
map.jumpTo(at?{center:[at.lng,at.lat],zoom:o.zoom}:{center:[o.wide.center.lng,o.wide.center.lat],zoom:o.wide.zoom});
function ready(){if(told||dead)return;told=true;tell('ready');if(at===null)rise('cs-towns',lights.map(function(d){return Math.max(0,Math.min(1,(d.lng+125)/60))}),900);else rise('cs-towns',lights.map(function(){return 0}),0);show()}
map.on('style.load',function(){if(up)return;look(o.look);try{build()}catch(e){}up=true;map.once('idle',ready);setTimeout(ready,2500);if(!landed&&at)fly()});
return{
  go:function(to){if(same(to,at))return;at=to;list=[];if(up)fly();else{landed=!!at;map.jumpTo(at?{center:[at.lng,at.lat],zoom:o.zoom}:{center:[o.wide.center.lng,o.wide.center.lat],zoom:o.wide.zoom})}},
  courts:function(l){list=l||[];if(told)show()},
  pad:function(p){if(p.top===o.pad.top&&p.bottom===o.pad.bottom)return;o.pad=p;var q={top:p.top,bottom:p.bottom,left:0,right:0};if(!map.isMoving())map.easeTo({padding:q,duration:o.still||!told?0:300,essential:true})},
  pick:function(x,y){if(!up||at)return -1;var best=-1,far=22*22;lights.forEach(function(d){var q=map.project([d.lng,d.lat]),e=Math.pow(q.x-x,2)+Math.pow(q.y-y,2);if(e<far){far=e;best=d.i}});return best},
  stop:function(){dead=true;for(var k in raf)cancelAnimationFrame(raf[k]);if(run){var h=run;run=null;if(h.stop)h.stop()}}
}}`;
