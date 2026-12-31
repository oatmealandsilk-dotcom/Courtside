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
for a, b in [("  const [box, setBox] = useState({ w: 0, h: 0 });\n", "  const [box, setBox] = useState({ w: 0, h: 0 });\n  const simBox = useRef<View>(null);\n  useEffect(() => { const f = () => simBox.current?.measureInWindow((x, y, w, h) => simLog(`[t] box ${Math.round(x)} ${Math.round(y)} ${Math.round(w)} ${Math.round(h)}`)); simBoxes.add(f); const off = simAction('where', () => simBoxes.forEach((g) => g())); return () => { simBoxes.delete(f); off(); }; }, []);\n"),
             ("atRef.current = i; onPage(i); setPlaying(null); }", "atRef.current = i; onPage(i); setPlaying(null); simLog(`[t] photo ${i + 1}`); }"),
             ("      onLayout={(e) => setBox(", "      ref={simBox}\n      {...({ onTouchCancelCapture: () => simLog('[t] cancel') } as object)}\n      onTouchStartCapture={(e) => simLog(`[t] touch ${Math.round(e.nativeEvent.pageX)} ${Math.round(e.nativeEvent.pageY)}`)}\n      onTouchMoveCapture={(e) => simLog(`[t] move ${Math.round(e.nativeEvent.pageX)}`)}\n      onTouchEndCapture={(e) => simLog(`[t] up ${Math.round(e.nativeEvent.pageX)}`)}\n      onLayout={(e) => setBox(")]:
    assert f.count(a) == 1, (a, f.count(a)); f = f.replace(a, b)
open(p, 'w').write(s[:i] + f + s[j:])

# Every copy on the page answers "where" (Discover's and Community's), and "view" opens the photos full screen as a tap does.
ed(p, [("function Photos({ urls", "const simBoxes = new Set<() => void>();\nconst simViews = new Set<() => void>();\nfunction Photos({ urls"),
  ("  const tapPicture = () => {\n", "  useEffect(() => { if (post.id !== 'p-nadia-photos') return undefined; simViews.add(openPhoto); const off = simAction('view', () => simViews.forEach((g) => g())); return () => { simViews.delete(openPhoto); off(); }; }, [openPhoto, post.id]);\n  const tapPicture = () => {\n")])
ed('src/features/messages/ChatPhotoViews.tsx', [("import { ZoomableMedia,", "import { simLog } from '@/lib/simDriver';\nimport { ZoomableMedia,"),
  ("  useEffect(() => { onIndexRef.current?.(index); }, [index]);\n", "  useEffect(() => { onIndexRef.current?.(index); simLog(`[t] view ${index + 1}`); }, [index]);\n  useEffect(() => () => simLog('[t] view closed'), []);\n")])
ed('src/components/ZoomableMedia.tsx', [("import Animated,", "import { simLog } from '@/lib/simDriver';\nimport Animated,"),
  ("    return g\n", "    return g.onStart(() => { 'worklet'; runOnJS(simLog)('[t] close-swipe took it'); })\n")])
ed('src/features/profile/photoZoom.ts', [("export function openPhotoZoom(zoom: Omit<PhotoZoom, 'id'>) {\n", "export function openPhotoZoom(zoom: Omit<PhotoZoom, 'id'>) {\n  simLog(`[t] face ${zoom.name}`);\n"),
  ("  set({ zoom: state.zoom, closing: true });\n", "  set({ zoom: state.zoom, closing: true });\n  simLog('[t] face closed');\n")])
s = open('src/features/profile/photoZoom.ts').read(); open('src/features/profile/photoZoom.ts', 'w').write("import { simLog } from '@/lib/simDriver';\n" + s)
