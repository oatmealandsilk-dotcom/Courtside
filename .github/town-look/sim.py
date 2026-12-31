"""For the test's own build only: a player with no town yet, buttons pressed by name, and the map's frames written down."""
def ed(p, a, b, n=1):
    s = open(p).read(); assert s.count(a) >= 1, (p, a, s.count(a)); open(p, 'w').write(s.replace(a, b, n))
ed('src/data/mock/users.ts', "location: 'Los Angeles, CA',", "location: '',")
# Every real touch of the one filled button, written down: does a tap with the keyboard up always count?
P = 'src/components/plain/Plain.tsx'
ed(P, "      onPress={onPress}\n      onPressIn={onPressIn}\n      hitSlop={small ? buttonShape", "      onTouchCancel={() => simLog('[ink] cancel ' + label)}\n      onPressOut={() => simLog('[ink] out ' + label)}\n      onPress={() => { simLog('[ink] PRESS ' + label); onPress(); }}\n      onPressIn={() => { simLog('[ink] in ' + label); onPressIn?.(); }}\n      hitSlop={small ? buttonShape")
s = open(P).read(); open(P, 'w').write("import { simLog } from '@/lib/simDriver';\n" + s)
ed('src/data/api.ts', "export function demoInviteOpen(): boolean {\n  try {", "export function demoInviteOpen(): boolean {\n  if (typeof window !== 'object' || !('localStorage' in window)) return true;\n  try {")
T = 'src/components/map/TownFlight.tsx'
ed(T, "api=null;\n", "api=null;window.__csSwoopTrace=[];var G=[],L=0,N=0;(function f(t){if(L){N++;if(t-L>24)G.push(Math.round(t-L))}L=t;requestAnimationFrame(f)})(0);setInterval(function(){var c=window.__csSwoopTrace;window.__csSwoopTrace=[];var z=0,w=0;for(var i=1;i<c.length;i++){z=Math.max(z,Math.abs(c[i][1]-c[i-1][1]));w=Math.max(w,c[i][0]-c[i-1][0])}post({type:'gaps',n:N,gaps:G,ride:c.length,step:z,wait:w,from:c.length?c[0]:0,to:c.length?c[c.length-1]:0});G=[];N=0},2000);\n")
ed(T, "          if (msg.type === 'made') setUp(true);", "          if (msg.type === 'gaps' || msg.type === 'fail' || msg.type === 'ready') simLog('[map] ' + e.nativeEvent.data);\n          if (msg.type === 'made') setUp(true);")
s = open(T).read(); open(T, 'w').write("import { simLog } from '@/lib/simDriver';\n" + s)
# "press t=words": presses the button with those words or that label on the page in front, through its own code.
p = 'src/components/SimDriverHost.tsx'
s = open(p).read(); i = s.rindex('  return null;\n}')
s = s[:i] + '  return <SimPress />;\n}' + s[i + len('  return null;\n}'):]
s = s.replace("      simAction('launchlook',", "      simAction('press', (q) => simPress(q.t ?? '')),\n      simAction('type', (q) => simType(q.to ?? '', q.t ?? '')),\n      simAction('launchlook',", 1)
s += """
let simRoot: any = null;
class SimPress extends React.Component { componentDidMount() { simRoot = this; } render() { return null; } }
function simType(label: string, words: string) {
  let f = simRoot?._reactInternals; while (f?.return) f = f.return;
  let hit: any = null;
  const visit = (n: any) => { for (; n; n = n.sibling) { const p = n.memoizedProps; if (p && typeof p.onChangeText === 'function' && p.accessibilityLabel === label) hit = p; if (n.child) visit(n.child); } };
  visit(f?.stateNode?.current?.child ?? f?.child);
  simLog('[press] ' + (hit ? 'typed ' + words : 'NO BOX ' + label));
  if (hit) hit.onChangeText(words);
}
function simPress(want: string) {
  const re = new RegExp('^(' + want + ')$');
  let f = simRoot?._reactInternals; while (f?.return) f = f.return;
  let hit: any = null; let said = '';
  const visit = (n: any, press: any) => {
    for (; n; n = n.sibling) {
      const p = n.memoizedProps; let up = press;
      if (p && typeof p === 'object') {
        if (typeof p.onPress === 'function' && !p.disabled) up = p;
        const text = typeof p.children === 'string' ? p.children : Array.isArray(p.children) && p.children.every((c: any) => typeof c === 'string' || typeof c === 'number') ? p.children.join('') : '';
        const label = typeof p.accessibilityLabel === 'string' ? p.accessibilityLabel : '';
        if (up && (re.test(text) || (up === p && re.test(label)))) { hit = up; said = text || label; }
      }
      if (n.child) visit(n.child, up);
    }
  };
  visit(f?.stateNode?.current?.child ?? f?.child, null);
  simLog('[press] ' + (hit ? 'pressed ' + said : 'NOT FOUND ' + want));
  if (hit) hit.onPress({ nativeEvent: { pageX: 0, pageY: 0, locationX: 0, locationY: 0 }, stopPropagation() {}, preventDefault() {}, persist() {} });
}
"""
if 'import React' not in s: s = "import React from 'react';\n" + s
open(p, 'w').write(s)
