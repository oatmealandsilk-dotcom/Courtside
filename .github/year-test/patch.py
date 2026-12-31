"""The simulator has no address bar: the demo's player gets the whole year there."""
p = 'src/data/mock/fullYear.ts'; s = open(p).read(); a = "if (isSupabaseConfigured || Platform.OS !== 'web') return null;"
assert a in s; open(p, 'w').write(s.replace(a, "if (!isSupabaseConfigured && Platform.OS === 'ios') return '1';\n  " + a))
# Each part, tap and hold goes in the test's own notes, with the time.
p = 'src/features/wrapped/YearPage.tsx'; s = open(p).read()
for a, b in [("import * as haptics from '@/lib/haptics';\n", "import * as haptics from '@/lib/haptics';\nimport { simLog } from '@/lib/simDriver';\n"),
             ("    if (!laid || ended) return undefined;\n", "    if (laid) simLog(`[year] ${part} turn=${turn} held=${held}`);\n    if (!laid || ended) return undefined;\n"),
             ("const go = (by: number) => { haptics.tick();", "const go = (by: number) => { haptics.tick(); simLog(`[tap] ${by}`);")]:
    assert s.count(a) == 1, a; s = s.replace(a, b)
open(p, 'w').write(s)
