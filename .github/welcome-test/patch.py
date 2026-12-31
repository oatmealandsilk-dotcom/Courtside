"""For the test's own build only: last week's photos of the demo group are real pictures from the app's own files."""
p = 'src/data/mock/groupWeek.ts'
s = open(p).read()
a = "    const pictures = real ? files.map(file) : drawn;"
assert s.count(a) == 1
s = s.replace(a, "    const pictures = files.map((f) => SIM[f] ?? drawn[0]);")
s = s.replace("import { Platform } from 'react-native';", "import { Image, Platform } from 'react-native';")
names = {'13': 'wall/13', '14': 'wall/14', '22': 'legendary', '21': 'legendary', '06': 'legendary', '02': 'legendary', '20': 'wall/20', '03': 'legendary'}
s += "\nconst SIM: Record<string, string> = {\n" + ''.join(f"  '{k}': Image.resolveAssetSource(require('../../../assets/groups/{v}.webp')).uri,\n" for k, v in names.items()) + "};\n"
open(p, 'w').write(s)
