"""The plain pictures out of a "Try on Android" run's log (.github/android-look/store.py put them there as text):
    gh api repos/oatmealandsilk-dotcom/Courtside/actions/jobs/<id of the Android 16 walk>/logs > log.txt
    python3 store/google-play/screenshots/from-log.py log.txt <folder>"""
import base64, collections, pathlib, re, sys
parts = collections.defaultdict(str); out = pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
for line in open(sys.argv[1], errors='replace'):
    m = re.search(r'SHOT-PART (\S+) (\S+)', line)
    if m: parts[m[1]] += m[2]
for name, text in parts.items(): (out / f'{name}.webp').write_bytes(base64.b64decode(text)); print(name)
