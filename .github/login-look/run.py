"""Walks the tutorial and the first login in a simulated iPhone. Each result is a check-run with small pictures."""
import base64, glob, json, os, subprocess, time
def sh(*a, t=300, i=None):
    try: return subprocess.run(a, capture_output=True, text=True, timeout=t, input=i or '')
    except subprocess.TimeoutExpired as e: return subprocess.CompletedProcess(a, 99, str(e.stdout or ''), 'timed out')
t0 = time.time(); ok = True; n = 0
def shot(name):
    sh('xcrun', 'simctl', 'io', U, 'screenshot', f'/tmp/{name}.png', t=90)
def say(title, msg, names=()):
    """Up to four pictures in one row."""
    text = ''
    if names:
        js = []
        for k in names:
            sh('sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '40', '--resampleWidth', '250', f'/tmp/{k}.png', '--out', f'/tmp/{k}.jpg')
            try: js.append(base64.b64encode(open(f'/tmp/{k}.jpg', 'rb').read()).decode())
            except OSError: pass
        text = '|'.join(js)
    body = {'name': f"both-{os.environ.get('TAG','')}{os.environ['WHICH']}: {title}", 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral',
            'output': {'title': title, 'summary': f'{time.time() - t0:.0f}s {msg}'[:20000], 'text': text[:65000]}}
    r = sh('gh', 'api', f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs", '--input', '-', i=json.dumps(body))
    print(title, msg[:1500], len(text), r.stderr[-200:], flush=True)
U = sh('xcrun', 'simctl', 'create', 'Welcome', os.environ.get('PHONE', 'iPhone 17 Pro')).stdout.strip() or sh('xcrun', 'simctl', 'create', 'Welcome', 'iPhone 16 Pro').stdout.strip()
sh('xcrun', 'simctl', 'boot', U); sh('xcrun', 'simctl', 'bootstatus', U, '-b', t=480)
sh('xcrun', 'simctl', 'install', U, glob.glob('built/*.app')[0]); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app')
D = sh('xcrun', 'simctl', 'get_app_container', U, 'co.courtside.app', 'data').stdout.strip() + '/Documents'
os.makedirs(D, exist_ok=True)
T1 = time.time()
def log():
    try: return open(D + '/sim-log.txt').read().splitlines()
    except FileNotFoundError: return []
def cmd(c, wait=1.0):
    with open(D + '/sim-cmd.txt', 'a') as f: f.write(c + '\n')
    time.sleep(wait)
def burst(prefix, count, gap=0.0):
    names = []
    for i in range(count): shot(f'{prefix}{i}'); names.append(f'{prefix}{i}'); time.sleep(gap)
    return names
def flow(name, steps, pics=True):
    global ok, n
    open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n' + steps)
    r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=420); good = r.returncode == 0; ok &= good; n += 1
    shot(f'f{n}'); say(f"{name} {'RIGHT' if good else 'WRONG'}", '' if good else (r.stdout + r.stderr)[-2500:], [f'f{n}'] if pics else ())
    return good
def frames(tag): return '\n'.join(l for l in log() if '[fwatch]' in l)[-1500:]
see = lambda t, ms=15000: f'- extendedWaitUntil:\n    visible: "{t}"\n    timeout: {ms}\n'
tap = lambda t: f'- tapOn: "{t}"\n'
def app_dead():
    for _ in range(3):
        r = sh('xcrun', 'simctl', 'spawn', U, 'launchctl', 'list', t=120)
        if r.returncode == 0 and r.stdout: return 'co.courtside.app' not in r.stdout
    return False
def why():
    """What the phone wrote down about a crash: the newest report, and the app's own last words."""
    time.sleep(6); out = ''
    fs = sorted(glob.glob(os.path.expanduser('~/Library/Logs/DiagnosticReports/*.ips')), key=os.path.getmtime)
    if fs:
        try:
            head, body = open(fs[-1]).read().split('\n', 1); j = json.loads(body); im = j['usedImages']
            out = json.dumps({'exc': j.get('exception'), 'term': j.get('termination'), 'asi': j.get('asi')})[:3000] + '\n'
            for key in ['lastExceptionBacktrace']:
                out += key + '\n' + '\n'.join(f"{im[f['imageIndex']].get('name')} {f.get('symbol', f['imageOffset'])}" for f in (j.get(key) or [])[:40]) + '\n'
            th = j['threads'][j.get('faultingThread', 0)]
            out += f"thread {th.get('name') or th.get('queue')}\n" + '\n'.join(f"{im[f['imageIndex']].get('name')} {f.get('symbol', f['imageOffset'])}" for f in th['frames'][:45])
        except Exception as e: out = f'{fs[-1]} {e}'
    r = sh('xcrun', 'simctl', 'spawn', U, 'log', 'show', '--last', '2m', '--style', 'compact', '--predicate', 'process == "CourtSide" AND (messageType == error OR messageType == fault OR subsystem == "com.facebook.react.log")', t=120).stdout
    return out + '\nLOG\n' + r[-7000:] + '\nSIM\n' + '\n'.join(log()[-12:])
def part(name):
    """Before each part: did the last one bring the app down? Then says why, and opens it again."""
    global ok
    if app_dead():
        ok = False; say(f'CRASH before {name}', why()); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(25); cmd('mapvis v=none', 2)
from urllib.parse import quote
while not log() and time.time() - T1 < 420: time.sleep(2)
say('app up', f'{time.time() - T1:.0f}s after launch, a simctl call takes ' + (lambda a: (sh('xcrun', 'simctl', 'spawn', U, 'launchctl', 'list', t=120), f'{time.time() - a:.0f}s')[1])(time.time()))
def press(t, wait=4, name=None):
    """One button pressed through the app's own code, then a picture of what came."""
    global ok, n
    m = len(log()); cmd('press t=' + quote(t), wait); n += 1; shot(f'p{n}')
    got = [l for l in log()[m:] if '[press]' in l]; good = bool(got) and 'NOT FOUND' not in got[-1] and not app_dead(); ok &= good
    say(f"press {t} {'RIGHT' if good else 'WRONG'}", '\n'.join(log()[m:])[-1500:], [f'p{n}'])
def swipe(name, at, seen, y=45):
    """A real finger swipe to the right, from `at` percent across, then what must be on screen."""
    flow(name, f'- swipe:\n    start: {at}%, {y}%\n    end: 92%, {y}%\n    duration: 260\n' + see(seen, 9000))
def end():
    part('the end'); alive = not app_dead()
    say(f"finished {'RIGHT' if ok and alive else 'WRONG'}", f'app still running: {alive}\n' + '\n'.join(log()[-30:]))
    raise SystemExit(0 if ok and alive else 1)
time.sleep(30); cmd('mapvis v=none', 2)
def drag(x1, y1, x2, y2, ms=400): return f'- swipe:\n    start: {x1}%, {y1}%\n    end: {x2}%, {y2}%\n    duration: {ms}\n'
gone = lambda t, ms=9000: f'- extendedWaitUntil:\n    notVisible: "{t}"\n    timeout: {ms}\n'

WHO, LOC = 'Who was there.*', 'Add location'
def path():
    p = [l for l in log() if '[path]' in l]; return p[-1].split('[path] ')[-1] if p else ''
def rows(name):
    """The two rows, by a still tap and by a finger that drifts two points, and whether their page came."""
    part(name)
    for label, want in ((WHO, '/who-played'), (LOC, '/pick-location')):
        for how in ('tap', 'drift'):
            m = len(log())
            if how == 'tap':
                r = sh('maestro', '--udid', U, 'test', '/tmp/a.yaml', t=200) if put(tap(label)) else None
            else:
                ys = [l for l in log() if '[row] in' in l and label[:8] in l]
                if not ys: say(f'{name}: {how} {label} NO ROW LINE', ''); continue
                y = float(ys[-1].split('touchY=')[1].split()[0]) / 874 * 100
                put(f'- swipe:\n    start: 40%, {y:.0f}%\n    end: 41%, {y:.0f}%\n    duration: 150\n'); r = sh('maestro', '--udid', U, 'test', '/tmp/a.yaml', t=200)
            time.sleep(3); shot('r'); got = path()
            say(f"{name}: {how} {label} {'RIGHT' if got == want else 'WRONG'}", f'maestro {r.returncode} path {got}\n' + '\n'.join(log()[m:])[-2500:] + ('' if r.returncode == 0 else r.stdout[-600:]), ['r'])
            if got == want: cmd('back', 3)
def put(steps): open('/tmp/a.yaml', 'w').write('appId: co.courtside.app\n---\n' + steps); return True
def down(): flow('scrolled to the rows', '- swipe:\n    start: 90%, 70%\n    end: 90%, 25%\n    duration: 500\n- swipe:\n    start: 90%, 70%\n    end: 90%, 25%\n    duration: 500\n')
sh('xcrun', 'simctl', 'addmedia', U, '/tmp/test/car-p.jpg')
cmd('go to=' + quote('/compose?activity=act-demo-2'), 8); say('New post', path(), burst('a', 1))
down(); rows('no photo')
flow('up again', '- swipe:\n    start: 90%, 30%\n    end: 90%, 80%\n    duration: 300\n- swipe:\n    start: 90%, 30%\n    end: 90%, 80%\n    duration: 300\n')
flow('Add a photo asks', tap('Add a photo or video') + tap('Choose from library')); time.sleep(8); say('the library', '', burst('b', 1))
flow('a photo picked', '- tapOn:\n    point: "17%,40%"\n'); time.sleep(2); say('picked', '', burst('c', 1))
flow('Add', '- tapOn:\n    text: "Add|Done"\n    optional: true\n'); time.sleep(6); say('the edit page', '', burst('d', 1))
flow('Next', tap('Next')); time.sleep(3); say('back on New post', path(), burst('e', 1))
down(); rows('with a photo')
flow('words with an @', '- swipe:\n    start: 90%, 40%\n    end: 90%, 60%\n    duration: 400\n' + tap('Description') + '- inputText: "Double up with @"\n'); time.sleep(2); say('names', '', burst('g', 1))
flow('a name picked', '- tapOn:\n    text: ".*@.*"\n    index: 1\n    optional: true\n'); say('picked name', '', burst('h', 1))
flow('Done writing', tap('Done')); time.sleep(3); rows('after writing')
sh('xcrun', 'simctl', 'launch', U, 'com.apple.Preferences'); time.sleep(8); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(5); rows('after being away')
end()
