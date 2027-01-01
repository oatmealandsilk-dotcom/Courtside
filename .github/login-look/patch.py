"""For the test's own build only: two photos in the photo bank, and a doubles hit to answer for."""
def ed(p, a, b):
    s = open(p).read(); assert s.count(a) == 1, (p, a, s.count(a)); open(p, 'w').write(s.replace(a, b))
ed('src/data/mock/hitPlays.ts', "if (isSupabaseConfigured || Platform.OS !== 'web') return null;", "if (!isSupabaseConfigured && Platform.OS !== 'web') return 'group';\n  if (isSupabaseConfigured || Platform.OS !== 'web') return null;")
ed('src/features/photoBank/bank.ts', "  bank = { status: isSupabaseConfigured ? 'loading' : 'ready', photos: [], adding: 0, open: !isSupabaseConfigured, friendsOnly: false };", "  bank = { status: 'ready', photos: [['car-a', SIZES[0]], ['car-b', SIZES[1]]].map(([n, z]: any) => ({ id: n, path: `http://127.0.0.1:8123/${n}.jpg`, width: z[0], height: z[1], focus: DEFAULT_FOCUS, match: false })), adding: 0, open: true, friendsOnly: false };")
import struct, subprocess
def size(f):
    o = subprocess.run(['sips', '-g', 'pixelWidth', '-g', 'pixelHeight', f], capture_output=True, text=True).stdout.split()
    return [int(o[o.index('pixelWidth:') + 1]), int(o[o.index('pixelHeight:') + 1])]
import json
p = 'src/features/photoBank/bank.ts'; t = open(p).read(); open(p, 'w').write(t + '\nconst SIZES = ' + json.dumps([size('/tmp/test/car-a.jpg'), size('/tmp/test/car-b.jpg')]) + ';\n')

# "press t=words": presses the button with those words or that label on the page in front, through its own code.
p = 'src/components/SimDriverHost.tsx'
s = open(p).read(); i = s.rindex('  return null;\n}')
s = s[:i] + '  return <SimPress />;\n}' + s[i + len('  return null;\n}'):]
s = s.replace("      simAction('launchlook',", "      simAction('press', (q) => simPress(q.t ?? '')),\n      simAction('see', (q) => simPress(q.t ?? '', 'see')),\n      simAction('type', (q) => simPress(q.t ?? '', 'type', q.v ?? '')),\n      simAction('launchlook',", 1)
s += """
let simRoot: any = null;
class SimPress extends React.Component { componentDidMount() { simRoot = this; } render() { return null; } }
function simPress(want: string, how = 'press', value = '') {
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
        if (how === 'see') { if (re.test(text) || re.test(label)) { hit = p; said = text || label; } }
        else if (how === 'type') { if (typeof p.onChangeText === 'function' && re.test(label)) { hit = p; said = label; } }
        else if (up && (re.test(text) || (up === p && re.test(label)))) { hit = up; said = text || label; }
      }
      if (n.child) visit(n.child, up);
    }
  };
  visit(f?.stateNode?.current?.child ?? f?.child, null);
  simLog('[' + how + '] ' + (hit ? 'did ' + said : 'NOT FOUND ' + want));
  if (how === 'type') { hit?.onChangeText(value); return; }
  if (how === 'see') return;
  if (hit) hit.onPress({ nativeEvent: { pageX: 0, pageY: 0, locationX: 0, locationY: 0 }, stopPropagation() {}, preventDefault() {}, persist() {} });
}
"""
if 'import React' not in s: s = "import React from 'react';\n" + s
open(p, 'w').write(s)
