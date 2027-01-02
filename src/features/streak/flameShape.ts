/* eslint-disable */
import type { FlameStage } from './flameColor';

/**
 * The drawn flame (Jan 1, owner, of real-looking fire: "too ai and almost too real", "disconnected from the app"): flat
 * shapes in the app's own colors round a round middle (your picture), built as an illustrator would: a round belly, then
 * tips and the dips between them, left to right. Each longer streak has more tips and more layers.
 * Units: the middle's ring is 50 across its radius, y goes up. Tip: x, y, lean, width. Dip: x, y, roundness.
 */
interface Outline { w: number; b: number; o: number[][] }
export interface FlameShape extends Outline { i: Outline }
const LIST: FlameShape[] = [
 {w:61,b:-60,o:[[-47,62,-.32,17],[-29,44,8],[9,136,.28,30],[37,50,8],[49,72,.38,15]],
   i:{w:53,b:-54,o:[[-22,62,-.22,13],[-10,54,5],[13,98,.26,20]]}},
 {w:64,b:-62,o:[[-56,72,-.42,18],[-37,52,8],[-24,108,-.22,22],[-6,82,7],[17,158,.24,31],[39,62,8],[55,98,.42,18]],
   i:{w:56,b:-56,o:[[-34,66,-.28,14],[-20,57,5],[11,116,.22,23],[31,54,5],[40,74,.3,12]]}},
 {w:67,b:-64,o:[[-65,82,-.5,19],[-46,58,8],[-38,126,-.3,22],[-19,92,7],[2,182,.03,31],[22,92,7],[41,132,.3,22],[49,58,8],[67,86,.5,19]],
   i:{w:59,b:-58,o:[[-44,70,-.34,14],[-28,58,5],[-20,98,-.2,16],[-10,84,4],[3,136,.03,22],[14,84,4],[25,102,.2,16],[31,58,5],[46,72,.34,14]]}},
 {w:70,b:-66,o:[[-76,80,-.66,19],[-58,56,8],[-63,126,-.5,22],[-42,86,8],[-33,160,-.24,25],[-14,112,7],[0,206,0,31],[14,112,7],[33,160,.24,25],[42,86,8],[63,126,.5,22],[58,56,8],[76,80,.66,19]],
   i:{w:61,b:-59,o:[[-52,70,-.42,14],[-36,58,5],[-31,106,-.24,18],[-14,84,5],[0,152,0,23],[14,84,5],[31,106,.24,18],[36,58,5],[52,70,.42,14]]}}];
export const FLAME_SHAPES: Record<FlameStage, FlameShape> = { clay: LIST[0], blue: LIST[1], purple: LIST[2], gold: LIST[3] };
/** How high each stands over its middle, sway and all. */
export const FLAME_TALL: Record<FlameStage, number> = { clay: 155, blue: 190, purple: 218, gold: 246 };

/** One tip coming up: fast, a little past its height, then settled. `s`: seconds since it lit. */
function sprout(s: number): number {
  'worklet';
  const a = Math.max(0, Math.min(1, s / 0.45));
  return (1 - Math.pow(1 - a, 3)) * (1 + 0.16 * Math.sin(Math.PI * Math.max(0, Math.min(1, (s - 0.08) / 0.7))));
}

/** The outline at `t` seconds. `g`: how tall it stands (0 to 1). `ph`: a layer's own beat. */
export function flamePath(d: Outline, t: number, g: number, born: number, ph: number, wide: number, tall: number, amp: number): string {
  'worklet';
  const P=d.o,n=P.length,R=59;const X: number[]=[],Y: number[]=[],A: number[]=[],L: number[]=[];
 for(let i=0;i<n;i++){const p=P[i],tip=i%2===0,y=p[1]*tall,x=p[0]*wide,k=Math.max(0,y)/110*amp;
  const sw=(Math.sin(t*4.4-y*.021+ph)*6+Math.sin(t*7.7-y*.034+ph*2.1+x*.02)*2.4)*k;
  const up=tip?(Math.sin(t*5.7+i*1.9+ph)*.06+Math.sin(t*9.3+i*3.1+ph)*.03)*amp:Math.sin(t*5.2+i*2.3+ph)*.04*amp;
  const r0=Math.sqrt(R*R-Math.min(50,Math.abs(x))**2)+(tip?2:-5),gg=g*sprout(born-Math.abs(x)*.0032);
  X.push(x*(.8+.2*Math.min(1,gg))+sw*gg);Y.push(r0+(y*(1+up)-r0)*gg);A.push(tip?p[2]+sw*.018:0);L.push(p[tip?3:2]*wide*(tip?.3+.7*Math.min(1,gg):1))}
 const w=d.w*wide*(1+.01*Math.sin(t*4+ph)),b=d.b*wide,f=(x: number,y: number)=>x.toFixed(2)+' '+(-y).toFixed(2);
 let s='M'+f(0,b)+'C'+f(-w*.56,b)+' '+f(-w,b*.55)+' '+f(-w,2);
 for(let i=0;i<n;i+=2){const left=i===0?[-w,2]:[X[i-1],Y[i-1]],right=i===n-1?[w,2]:[X[i+1],Y[i+1]],a=A[i],hl=Y[i]-left[1],hr=Y[i]-right[1],W=L[i];
  const c1=i===0?[-w,2+hl*.42]:[left[0]+L[i-1]*.9,left[1]+2],c2=[X[i]-a*hl*.55-W*.62,Y[i]-hl*.46];
  const c3=[X[i]-a*hr*.55+W*.62,Y[i]-hr*.46],c4=i===n-1?[w,2+hr*.42]:[right[0]-L[i+1]*.9,right[1]+2];
  s+='C'+f(c1[0],c1[1])+' '+f(c2[0],c2[1])+' '+f(X[i],Y[i])+'C'+f(c3[0],c3[1])+' '+f(c4[0],c4[1])+' '+f(right[0],right[1])}
 return s+'C'+f(w,b*.55)+' '+f(w*.56,b)+' '+f(0,b)+'Z'
}
