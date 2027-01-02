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
ed('src/lib/simSeed.ts', "  return Array.from({ length: 6 }, (_, i): Post => {", """  const alone = { id: 'p-sim-alone', authorId: 'u-june', kind: 'clip', createdAt: at(0.02), body: 'One clip.', videoUrl: `${base}/car-b.mp4`, thumbnailUrl: `${base}/car-b.jpg`, orientation: 'portrait', likedBy: [], commentIds: [], tags: [] } as Post;
  if (base) return [{ id: 'p-sim-carousel', authorId: 'u-june', kind: 'note', createdAt: at(0.01), body: 'Demo carousel.', mediaLabel: 'Demo carousel', likedBy: [], commentIds: [], tags: [], session: { focus: 'Practice', minutes: 45, drills: [], kind: 'practice', day: day(0.01) },
    imageUrl: `${base}/car-a.jpg`, imageUrls: [`${base}/car-a.jpg`, `${base}/car-p.jpg`, `${base}/car-b.jpg`], slideVideos: [`${base}/car-a.mp4`, '', `${base}/car-b.mp4`] } as Post, alone];
  return Array.from({ length: 6 }, (_, i): Post => {""")


# Ivy: a player who only gave a level, joined this month.
import re
q = 'src/data/mock/users.ts'; u = open(q).read(); i = u.index("bio: 'Drop shots and dad jokes.'"); j = u.index("tournaments: [],\n    },", i)
b = u[i:j]
b = re.sub(r"isoDaysAgo\(310\)", "isoDaysAgo(3)", b); b = re.sub(r"stats: \{[^}]*\}", "stats: { sessionsLogged: 0, matchesPlayed: 0, matchesWon: 0, hoursOnCourt: 0, currentStreakDays: 0, longestStreakDays: 0 }", b)
for k in ('playStyle', 'handedness', 'backhand', 'fitnessLevel', 'preferredSurface'): b = re.sub(k + r": '[^']*',\s*", '', b)
b = re.sub(r"sessionsPerWeek: 3, yearsPlaying: 3, ", '', b)
assert b != u[i:j]; u = u[:i] + b + u[j:]; m = re.findall(r"id: '(u-[a-z]+)'", u[:i])[-1]; print('new player', m); open(q, 'w').write(u)

p = 'src/components/SimDriverHost.tsx'; s = open(p).read()
s = s.replace("      simAction('press',", "      simAction('feed', () => { require('@/features/navigation/discussionsTab').askDiscoverPosts(); require('@/features/navigation/startTab').goToTab('/'); }),\n      simAction('press',", 1); assert "'feed'" in s
open(p, 'w').write(s)


# "where t=words": says where that button is on the screen, in percent, so a finger can tap it by place.
p = 'src/components/SimDriverHost.tsx'; s = open(p).read()
s = s.replace("      simAction('press',", "      simAction('where', (q) => simPress(q.t ?? '', true)),\n      simAction('press',", 1)
s = s.replace("function simPress(want: string) {", "function simPress(want: string, only = false) {", 1)
s = s.replace("let hit: any = null; let said = '';", "let hit: any = null; let said = ''; let at: any = null;", 1)
s = s.replace("{ hit = up; said = text || label; }", "{ if (!only) { hit = up; said = text || label; } else { let h = n; while (h && h.tag !== 5) h = h.child; const v = h?.stateNode?.canonical?.publicInstance ?? h?.stateNode; const node = h?.stateNode?.node; if (v?.measureInWindow) at = [...(at ?? []), v]; else if (node) at = [...(at ?? []), { measureInWindow: (cb: any) => (globalThis as any).nativeFabricUIManager.measureInWindow(node, cb) }]; } }", 1)
s = s.replace("  simLog('[press] ' +", """  if (only) {
    const D = require('react-native').Dimensions.get('window');
    if (!at) simLog('[where] NONE ' + want);
    (at ?? []).forEach((v: any) => v.measureInWindow((x: number, y: number, w: number, hh: number) => simLog('[where] ' + Math.round((x + w / 2) / D.width * 100) + ' ' + Math.round((y + hh / 2) / D.height * 100))));
    return;
  }
  simLog('[press] ' +""", 1)
assert "'where'" in s and 'only = false' in s and 'if (only)' in s and '!only' in s
open(p, 'w').write(s)

# The swoop says when it starts, when the card lands, when it is over, and when a picture had to stand in.
p = 'src/features/onboarding/ask/board/BoardStage.tsx'; s = open(p).read()
for a, b in [("{ started = true; setMoving(true); }", "{ started = true; simLog('[swoop] moves ' + at.toFixed(2)); setMoving(true); }"),
             ("{ landed = true; haptics.tap(); }", "{ landed = true; simLog('[swoop] lands'); haptics.tap(); }"),
             ("{ gone = true; frame.value = lastFrame; done.current(); return; }", "{ gone = true; simLog('[swoop] over'); frame.value = lastFrame; done.current(); return; }"),
             ("const standIn = () => { if (!gone) {", "const standIn = () => { if (!gone) { simLog('[swoop] STOOD IN');"),
             ("try { player.play(); }", "simLog('[swoop] play'); try { player.play(); }")]:
    assert s.count(a) == 1, a; s = s.replace(a, b)
open(p, 'w').write("import { simLog } from '@/lib/simDriver';\n" + s)

# Does a finger on the name reach the page, and does the box take it?
p = 'src/features/onboarding/ask/NamePage.tsx'; s = open(p).read()
for a, b in [("style={[StyleSheet.absoluteFill, styles.root, page]} pointerEvents", "style={[StyleSheet.absoluteFill, styles.root, page]} onTouchStart={(e) => simLog('[touch] ' + Math.round(e.nativeEvent.pageX) + ' ' + Math.round(e.nativeEvent.pageY))} pointerEvents"),
             ("ref={input}\n", "ref={input}\n                    onFocus={() => simLog('[focus] in')}\n                    onBlur={() => simLog('[focus] out')}\n")]:
    assert s.count(a) == 1, a; s = s.replace(a, b)
open(p, 'w').write("import { simLog } from '@/lib/simDriver';\n" + s)

# When the page starts to go, when it has gone (told by the screen's own thread), and when the map is drawn.
ed('app/(auth)/onboarding.tsx', "onMoved={() => setNameMove(null)}", "onMoved={() => { simLog('[swoop] gone'); setNameMove(null); }}")
ed('app/(auth)/onboarding.tsx', "  const nameDone = (early: boolean) => {", "  const nameDone = (early: boolean) => {\n    simLog('[swoop] handed ' + early);")
q = 'app/(auth)/onboarding.tsx'; u = open(q).read(); open(q, 'w').write("import { simLog } from '@/lib/simDriver';\n" + u)
ed('src/features/onboarding/ask/NamePage.tsx', "    setGoing(true);\n", "    setGoing(true); simLog('[swoop] going');\n")
ed('src/features/onboarding/ask/NamePage.tsx', 'accessibilityLabel="Continue" onPress={() => { if (Date', 'accessibilityLabel="Skip it" onPress={() => { if (Date')
ed('src/features/onboarding/ask/TownMap.tsx', "onReady={() => setReady(true)}", "onReady={() => { simLog('[swoop] map'); setReady(true); }}")
q = 'src/features/onboarding/ask/TownMap.tsx'; u = open(q).read(); open(q, 'w').write("import { simLog } from '@/lib/simDriver';\n" + u)
# tl: the map waits for the name to have moved off.
if 'tl' in os.environ['TAG']: ed('app/(auth)/onboarding.tsx', "    setMapAhead(early);", "    setMapAhead(false);")
