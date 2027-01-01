"""Walks the demo app on an Android emulator. Every step's picture goes on the commit as a check; any crash, page error or
missing word fails the run. Pages are opened by the app's own links (courtside://...), buttons by their words."""
import base64, io, json, os, re, subprocess, sys, time
import uiautomator2 as u2
APP = 'co.courtside.app'; PHONE = os.environ.get('PHONE', 'Android'); T0 = time.time(); bad = []; n = 0
def sh(*a, t=120):
    try: return subprocess.run(a, capture_output=True, text=True, timeout=t, errors='replace').stdout
    except subprocess.TimeoutExpired: return ''
adb = lambda *a, t=120: sh('adb', *a, t=t)
shell = lambda *a: adb('shell', *a)
def post(title, msg, pic=None, ok=True):
    text = ''
    if pic is not None:
        pic = pic.convert('RGB'); pic.thumbnail((430, 950))
        for q in (70, 50, 35, 20):
            b = io.BytesIO(); pic.save(b, 'JPEG', quality=q); text = base64.b64encode(b.getvalue()).decode()
            if len(text) < 64000: break
    body = {'name': f'{PHONE} {n:02d} {title}'[:100], 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'success' if ok else 'neutral',
            'output': {'title': ('RIGHT ' if ok else 'WRONG ') + title, 'summary': (msg or 'ok')[:60000], 'text': text}}
    r = subprocess.run(['gh', 'api', f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs", '--input', '-'], input=json.dumps(body), capture_output=True, text=True)
    print(f'[{time.time()-T0:.0f}s]', 'RIGHT' if ok else 'WRONG', title, '|', msg[:1500], r.stderr[-200:] if r.returncode else '', flush=True)
adb('install', '-r', '/tmp/courtside.apk', t=300)
d = u2.connect(); W, H = d.window_size(); d.settings['wait_timeout'] = 8
adb('logcat', '-c')
def words():
    try: x = d.dump_hierarchy()
    except Exception as e: return [f'(no list: {e})']
    out = []
    for m in re.finditer(r'(?:text|content-desc)="([^"]+)"', x):
        if m[1] not in out: out.append(m[1])
    return out
def troubles():
    log = adb('logcat', '-d', '-v', 'brief', '*:S', 'AndroidRuntime:E', 'ReactNativeJS:W', 'DEBUG:F', 'libc:F'); adb('logcat', '-c')
    return '\n'.join(l for l in log.splitlines() if not l.startswith('---------'))
def alive(): return bool(shell('pidof', APP).strip())
def step(title, want=(), no=(), wait=10):
    """A picture of what is there, and whether the words it must have came."""
    global n; n += 1; end = time.time() + wait; miss = list(want)
    while True:
        w = words(); miss = [x for x in want if not any(re.search(x, s, re.I) for s in w)]
        if not miss or time.time() > end: break
        time.sleep(1)
    t = troubles(); dead = not alive(); wrong = [x for x in no if any(re.search(x, s, re.I) for s in w)]
    ok = not (miss or dead or wrong or 'FATAL' in t or re.search(r'E/ReactNativeJS(?!.*demo mode)', t))
    if not ok: bad.append(title)
    msg = (f'NOT THERE: {miss}\n' if miss else '') + (f'SHOULD NOT BE: {wrong}\n' if wrong else '') + ('THE APP CLOSED\n' if dead else '') + (t[-6000:] + '\n' if t else '') + 'ON SCREEN: ' + ' | '.join(w)[:5000]
    post(title, msg, d.screenshot(), ok)
    if dead: launch(); time.sleep(9); enter()
    return ok
def launch(): shell('monkey', '-p', APP, '-c', 'android.intent.category.LAUNCHER', '1')
def enter():
    """Signs in to the demo from the first page (it forgets you when the app closes)."""
    if tap('Log in', wait=15, pause=3, must=False): tap('Enter', pause=8, must=False)
def find(t):
    for sel in (dict(textMatches=f'(?i){t}'), dict(descriptionMatches=f'(?i){t}')):
        e = d(**sel)
        if e.exists: return e
def tap(t, wait=8, pause=2.0, must=True):
    end = time.time() + wait
    while time.time() < end:
        try:
            e = find(t)
            if e: e.click(timeout=3); time.sleep(pause); return True
        except Exception: pass
        time.sleep(.5)
    if must: print('   could not tap', t, flush=True); bad.append(f'tap {t}')
    return False
def go(path, pause=3.5): shell('am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', f"'courtside://{path}'", APP); time.sleep(pause)
back = lambda p=1.5: (d.press('back'), time.sleep(p))

def swipe(x1, y1, x2, y2, s=.25, p=1.5): d.swipe(W*x1, H*y1, W*x2, H*y2, s); time.sleep(p)
def shade():
    """The phone's own question (Allow?), answered yes."""
    return tap('While using the app|Allow|ALLOW|Allow only while using the app', wait=3, must=False)

# 1. Opening
launch(); pics = []
for i in range(6): pics.append(d.screenshot()); time.sleep(.5)
for i in (0, 2, 5): n += 1; post(f'opening {i}', '', pics[i])
step('first page', wait=25)
exec(open('.github/android-look/walk.py').read())
if PHONE == 'Android 16' and os.path.exists('.github/android-look/store.py'): exec(open('.github/android-look/store.py').read())
n += 1
print('NOT RIGHT:', bad, flush=True); post('finished', 'NOT RIGHT: ' + ', '.join(bad) if bad else 'everything opened', None, not bad)
sys.exit(1 if bad else 0)
