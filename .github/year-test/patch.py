"""The simulator has no address bar: the demo's player gets the whole year there, with photos from the app's own files."""
def edit(p, pairs):
    s = open(p).read()
    for a, b in pairs:
        assert s.count(a) == 1, a; s = s.replace(a, b)
    open(p, 'w').write(s)
edit('src/data/mock/fullYear.ts', [
    ("if (isSupabaseConfigured || Platform.OS !== 'web') return null;", "if (!isSupabaseConfigured && Platform.OS === 'ios') return '1';\n  if (isSupabaseConfigured || Platform.OS !== 'web') return null;"),
    ("import { Platform } from 'react-native';", "import { Image, Platform } from 'react-native';"),
    ("const drawn = [MORNING_COURT, COURT_FROM_ABOVE, BALLS_BY_THE_NET];", "const drawn = [" + ', '.join(f"require('../../../assets/day-one/day-{i}.webp')" for i in range(1, 10)) + "].map((x) => Image.resolveAssetSource(x).uri);"),
    ("drawn[i % 3]", "drawn[i % 9]"),
])
# Each part, tap and hold goes in the test's own notes, with the time.
edit('src/features/wrapped/YearPage.tsx', [
    ("import * as haptics from '@/lib/haptics';\n", "import * as haptics from '@/lib/haptics';\nimport { simLog } from '@/lib/simDriver';\n"),
    ("    if (!laid || ended) return undefined;\n", "    if (laid) simLog(`[year] ${part}${part === 'photos' ? step.i : ''} turn=${turn} held=${held}`);\n    if (!laid || ended) return undefined;\n"),
    ("  const go = (by: number) => {", "  const go = (by: number) => { simLog(`[tap] ${by}`);"),
])
