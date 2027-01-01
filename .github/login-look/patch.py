"""For the test's own build only: a new account is pretended, so the first page opens by itself after the tutorial."""
def ed(p, a, b):
    s = open(p).read(); assert s.count(a) == 1, (p, a, s.count(a)); open(p, 'w').write(s.replace(a, b))
ed('src/features/dayOne/DayOneStarter.tsx', "if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;", "if (!isSupabaseConfigured) return true;")
ed('src/components/AppShell.tsx', '<DayOneStarter enabled={!SIM_DRIVER && ', '<DayOneStarter enabled={')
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

# Signed out: the real log in form (the demo has one of its own), with an email and a password typed.
import os
if os.environ['WHICH'].startswith('out'):
    ed('app/(auth)/sign-in.tsx', "import { isSupabaseConfigured } from '@/lib/supabase';", "const isSupabaseConfigured = true;")
    ed('app/(auth)/sign-in.tsx', "const [email, setEmail] = useState('');", "const [email, setEmail] = useState('player@example.com');")
    ed('app/(auth)/sign-in.tsx', "const [password, setPassword] = useState('');", "const [password, setPassword] = useState('tennis123');")

# Sign-up: "Who invited you?" is asked in the demo on a phone too.
if os.environ['WHICH'].startswith('up'):
    ed('src/data/api.ts', "export function demoInviteOpen(): boolean {\n  try {", "export function demoInviteOpen(): boolean {\n  if (typeof window !== 'object' || !('localStorage' in window)) return true;\n  try {")

# Profile as it is in an account's first week.
ed('src/features/onboarding/FirstWeek.tsx', "const firstWeek = Number.isFinite(joined) &&", "const firstWeek = true || Number.isFinite(joined) &&")


# A post with a video, a photo and another video, from files a small server on this Mac hands out.
ed('src/lib/simSeed.ts', "  return Array.from({ length: 6 }, (_, i): Post => {", """  if (base) return [{ id: 'p-sim-carousel', authorId: 'u-june', kind: 'note', createdAt: at(0.01), body: 'Demo carousel.', mediaLabel: 'Demo carousel', likedBy: [], commentIds: [], tags: [], session: { focus: 'Practice', minutes: 45, drills: [], kind: 'practice', day: day(0.01) },
    imageUrl: `${base}/car-a.jpg`, imageUrls: [`${base}/car-a.jpg`, `${base}/car-p.jpg`, `${base}/car-b.jpg`], slideVideos: [`${base}/car-a.mp4`, '', `${base}/car-b.mp4`] } as Post];
  return Array.from({ length: 6 }, (_, i): Post => {""")

ed('src/data/mock/hitPlays.ts', "  if (isSupabaseConfigured || Platform.OS !== 'web') return null;\n  try {", "  if (isSupabaseConfigured || Platform.OS !== 'web') return 'on';\n  try {")
ed('src/components/AppShell.tsx', '<HitClock enabled={!SIM_DRIVER && ', '<HitClock enabled={')

# backlog:
import re
for q in ('src/components/Toast.tsx','src/components/MessageBanner.tsx'):
    t=open(q).read(); n=t.count('<FullWindowOverlay'); print(q, n)
    t=t.replace('<FullWindowOverlay', "<FullWindowOverlay onLayout={() => require('@/lib/simDriver').simLog('[nav] overlay %s')}" % q.split('/')[-1]); open(q,'w').write(t)
# what the stack of pages holds after each move, and who asked for back.
ed('src/lib/goBack.ts', "export function setRootNavigation(navigation: RootNavigation | null) {\n  rootNavigation = navigation;", """export function setRootNavigation(navigation: RootNavigation | null) {
  rootNavigation = navigation;
  const names = () => { try { return (pageStack()?.routes ?? []).map((r) => r.name).join(' > '); } catch { return '?'; } };
  navigation?.addListener?.('state', () => require('@/lib/simDriver').simLog(`[nav] ${names()}`));""")
ed('src/lib/goBack.ts', "  noteOwnBack();\n  inAppBackAt = Date.now();\n  if (!router.canGoBack()) catchUpNow('all');", "  require('@/lib/simDriver').simLog(`[nav] goBack can=${router.canGoBack()}`);\n  noteOwnBack();\n  inAppBackAt = Date.now();\n  if (!router.canGoBack()) catchUpNow('all');")
ed('app/hit-clock.tsx', "    <View style={styles.page}>\n      <SoftGround dark={dark} strength={0.5} />\n      <View style={[styles.top", "    <View style={styles.page} onTouchStart={(e) => require('@/lib/simDriver').simLog(`[nav] touch ${Math.round(e.nativeEvent.pageX)},${Math.round(e.nativeEvent.pageY)}`)} onTouchEnd={() => require('@/lib/simDriver').simLog('[nav] touch end')} onTouchCancel={() => require('@/lib/simDriver').simLog('[nav] touch CANCEL')}>\n      <SoftGround dark={dark} strength={0.5} />\n      <View style={[styles.top")
if os.environ['TAG'].startswith('tenb'):
    for n in ('hit-clock', 'good-hit'):
        ed('app/_layout.tsx', f"""name="{n}" options={{{{ presentation: 'fullScreenModal', animation: 'fade' }}}}""", f"""name="{n}" options={{{{ animation: 'fade', gestureEnabled: false }}}}""")
