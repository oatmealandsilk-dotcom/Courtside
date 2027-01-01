"""For the test's own build only: a new account is pretended, so the first page opens by itself after the tutorial."""
def ed(p, a, b):
    s = open(p).read(); assert s.count(a) == 1, (p, a, s.count(a)); open(p, 'w').write(s.replace(a, b))
ed('src/components/SimDriverHost.tsx', "'tab-profile', 'create'] as const) simLog", "'tab-profile', 'create', 'map-lead'] as const) simLog")

# "press t=words": presses the button with those words or that label on the page in front, through its own code.
p = 'src/components/SimDriverHost.tsx'
s = open(p).read(); i = s.rindex('  return null;\n}')
s = s[:i] + '  return <SimPress />;\n}' + s[i + len('  return null;\n}'):]
s = s.replace("      simAction('launchlook',", "      simAction('press', (q) => simPress(q.t ?? '')),\n      simAction('launchlook',", 1)
s += """
let simRoot: any = null;
class SimPress extends React.Component { componentDidMount() { simRoot = this; } render() { return null; } }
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


# The simulator's own sample contacts: Kate Bell is played by a player here, the rest are not on CourtSide.
ed('src/features/contacts/demoContacts.ts', "phones.flatMap((phone) => (players[phone] ?", "phones.flatMap((phone) => (phone.replace(/\\D/g, '').endsWith('5555648583') ? [{ id: 'u-theo', handle: 'theo', name: 'Theo Park', phone }] : players[phone] ?")
