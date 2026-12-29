"""For the test's own build only: says in sim-log what the photos, the sections and the tabs do, and leaves the demo one picture post."""
def ed(p, rs):
    s = open(p).read()
    for a, b in rs:
        assert s.count(a) == 1, (p, a, s.count(a)); s = s.replace(a, b)
    open(p, 'w').write(s)
ed('src/data/api.ts', [("import { comments, demoLikeNotifications, posts } from './mock/feed';",
  "import { comments, demoLikeNotifications, posts as allPosts } from './mock/feed';\nconst posts = allPosts.filter((p) => p.id === 'p-nadia-photos' || !(p.imageUrl || p.imageUrls?.length || p.videoUrl || p.thumbnailUrl || p.mediaLabel)).map((p) => (p.id === 'p-nadia-photos' ? { ...p, createdAt: new Date().toISOString() } : p));")])
ed('src/features/discover/DiscoverTab.tsx', [("import { simAction } from '@/lib/simDriver';", "import { simAction, simLog } from '@/lib/simDriver';"),
  ("  // Android's Back: from Discussions to Posts, then as usual.\n", "  useEffect(() => { if (!previewSection) simLog(`[t] section ${section}`); }, [section, previewSection]);\n  // Android's Back: from Discussions to Posts, then as usual.\n")])
ed('src/components/TabsPager.tsx', [("import { router } from 'expo-router';", "import { router } from 'expo-router';\nimport { simLog } from '@/lib/simDriver';"),
  ("  const land = (index: number) => {\n", "  const land = (index: number) => {\n    simLog(`[t] tab ${index}`);\n")])
p = 'src/features/activity/feedLooks/ActivitiesList.tsx'
s = open(p).read(); i = s.index('function Photos({'); j = s.index("/** A carousel's videos playing by themselves: the page whose"); f = s[i:j]
for a, b in [("  const [box, setBox] = useState({ w: 0, h: 0 });\n", "  const [box, setBox] = useState({ w: 0, h: 0 });\n  const simBox = useRef<View>(null);\n  useEffect(() => simAction('where', () => simBox.current?.measureInWindow((x, y, w, h) => simLog(`[t] box ${Math.round(x)} ${Math.round(y)} ${Math.round(w)} ${Math.round(h)}`))), []);\n"),
             ("atRef.current = i; onPage(i); setPlaying(null); }", "atRef.current = i; onPage(i); setPlaying(null); simLog(`[t] photo ${i + 1}`); }"),
             ("      onLayout={(e) => setBox(", "      ref={simBox}\n      onTouchStart={(e) => simLog(`[t] touch ${Math.round(e.nativeEvent.pageX)} ${Math.round(e.nativeEvent.pageY)}`)}\n      onLayout={(e) => setBox(")]:
    assert f.count(a) == 1, (a, f.count(a)); f = f.replace(a, b)
open(p, 'w').write(s[:i] + f + s[j:])

ed('src/components/TabsPager.tsx', [("        if (onStrip(t.absoluteX, t.absoluteY, down.value.at)) state.fail();\n", "        runOnJS(simLog)(`[t] tabs down, photos known ${onStrip(t.absoluteX, t.absoluteY, down.value.at)}, ${down.value.at - stripTouch.value.at} ms`);\n        if (onStrip(t.absoluteX, t.absoluteY, down.value.at)) state.fail();\n")])
ed('src/components/TabsPager.tsx', [("claimedDepth, onStrip,", "claimedDepth, onStrip, stripTouch,")])
