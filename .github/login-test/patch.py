"""For the test's own build only: a new account is pretended, so the first page opens by itself after the tutorial."""
def ed(p, a, b):
    s = open(p).read(); assert s.count(a) == 1, (p, a, s.count(a)); open(p, 'w').write(s.replace(a, b))
ed('src/features/dayOne/DayOneStarter.tsx', "if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;", "if (!isSupabaseConfigured) return true;")
ed('src/components/AppShell.tsx', '<DayOneStarter enabled={!SIM_DRIVER && ', '<DayOneStarter enabled={')
ed('src/components/SimDriverHost.tsx', "'tab-profile', 'create'] as const) simLog", "'tab-profile', 'create', 'map-lead'] as const) simLog")
