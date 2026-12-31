"""For the test's own build only: writes down each touch on a form row, and which page is in front."""
import os
def ed(p, a, b):
    s = open(p).read(); assert s.count(a) == 1, (p, a, s.count(a)); open(p, 'w').write(s.replace(a, b))
R = 'src/components/FormRow.tsx'
ed(R, "import { TextScale } from '@/theme/textScale';", "import { TextScale } from '@/theme/textScale';\nimport { simLog } from '@/lib/simDriver';")
ed(R, "        onPress={onPress}\n", """        onPress={onPress ? () => { simLog('[row] PRESS ' + label); onPress(); } : undefined}
        onPressOut={() => simLog('[row] out ' + label)}
        onPressIn={(e) => {
          const { pageX, pageY } = e.nativeEvent;
          (e.currentTarget as unknown as View).measure((_x, _y, w, h, px, py) => simLog(`[row] in ${label} touchY=${Math.round(pageY)} touchX=${Math.round(pageX)} measured x=${Math.round(px)} y=${Math.round(py)} w=${Math.round(w)} h=${Math.round(h)}`));
        }}
""")
S = 'src/components/SimDriverHost.tsx'
ed(S, "import { router } from 'expo-router';", "import { router, usePathname } from 'expo-router';")
ed(S, "  const { actions } = useApp();", "  const { actions } = useApp();\n  const at = usePathname();\n  useEffect(() => { simLog('[path] ' + at); }, [at]);")
if os.environ.get('TAG') == 'after-':
    ed('app/compose.tsx', "styles.sheetSides, riseStyle]}>", "styles.sheetSides, riseStyle, rowsMove && { transform: [{ translateY: 0 }, { scale: 1 }] }]}>")
