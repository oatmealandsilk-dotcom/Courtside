"""The simulator has no address bar: the demo's player gets the whole year there."""
p = 'src/data/mock/fullYear.ts'; s = open(p).read(); a = "if (isSupabaseConfigured || Platform.OS !== 'web') return null;"
assert a in s; open(p, 'w').write(s.replace(a, "if (!isSupabaseConfigured && Platform.OS === 'ios') return '1';\n  " + a))
