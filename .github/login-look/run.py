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

import signal
FF = 'ffmpeg'
def sayb(title, files, msg=''):
    """Pictures as they are, as many checks as they need."""
    pack, size, k = [], 0, 1
    def put():
        nonlocal pack, size, k
        if not pack: return
        body = {'name': f"both-{os.environ['TAG']}{os.environ['WHICH']}: {title} #{k:02d}", 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral', 'output': {'title': title, 'summary': msg or '-', 'text': '|'.join(pack)}}
        r = sh('gh', 'api', f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs", '--input', '-', i=json.dumps(body)); print(title, k, r.stderr[-200:], flush=True)
        pack, size, k = [], 0, k + 1
    for f in files:
        b = base64.b64encode(open(f, 'rb').read()).decode()
        if size + len(b) > 60000: put()
        pack.append(b); size += len(b) + 1
    put()
rec = 0
def filmed(title, do, secs, fps=5, close=False, wide=220):
    """The screen filmed while something happens, then taken apart."""
    global rec; rec += 1; f = f'/tmp/rec{rec}.mov'; m = len(log())
    q = subprocess.Popen(['xcrun', 'simctl', 'io', U, 'recordVideo', '--codec', 'h264', '--force', f], stderr=subprocess.PIPE, text=True)
    while True:
        l = q.stderr.readline()
        if not l or 'started' in l.lower(): break
    T = time.time(); time.sleep(1); do(); time.sleep(secs); q.send_signal(signal.SIGINT)
    try: q.wait(60)
    except subprocess.TimeoutExpired: q.kill()
    lines = [l for l in log()[m:] if '[swoop]' in l or '[press]' in l]
    marks = {l.split('[swoop] ')[1].split()[0]: int(l.split()[0]) / 1000 - T for l in lines if '[swoop] ' in l}
    say(f'{title}: when', '\n'.join(lines) + f'\nmarks {marks}')
    a = max(0, marks.get('play', 1) - 0.3)
    for o in glob.glob('/tmp/fr-*.jpg'): os.remove(o)
    r = sh(FF, '-y', '-i', f, '-ss', f'{a:.2f}', '-vf', f'fps={fps},scale={wide}:-2', '-q:v', '6', '/tmp/fr-%03d.jpg', t=200)
    fs = sorted(glob.glob('/tmp/fr-*.jpg'))
    if not fs: say(f'{title} NO PICTURES', r.stderr[-1500:])
    sayb(title, fs[:60])
    if close and 'over' in marks:
        for o in glob.glob('/tmp/cl-*.jpg'): os.remove(o)
        sh(FF, '-y', '-i', f, '-ss', f"{marks['over'] - 1.3:.2f}", '-t', '2.1', '-vf', 'fps=10,scale=380:-2', '-q:v', '5', '/tmp/cl-%03d.jpg', t=200)
        sayb(title + ' close', sorted(glob.glob('/tmp/cl-*.jpg')))
    return marks
def to_name(court):
    sh('xcrun', 'simctl', 'terminate', U, 'co.courtside.app'); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(40); cmd('mapvis v=none', 2)
    cmd('go to=/onboarding', 6); press('No one invited me', 4)
    if court != 'Hard': flow(f'{court} tapped', tap(court))
    press('Continue', 5)
go = lambda: press('Continue', 1)
def name(t): return tap('Name') + '- eraseText: 40\n- inputText: "' + t + '"\n'
if os.environ['WHICH'] == 'up-swoop':
    for _ in range(40):
        if sh('which', 'ffmpeg').returncode == 0: break
        time.sleep(15)
    TOWN = 'Where do you play.*'
    if 'sa17' in os.environ['TAG']:
        to_name('Hard'); flow('a name typed', name('Jordan Reed')); filmed('hard', go, 9, close=True); flow('the map page is there', see(TOWN))
        press('Back', 3); shot('b1'); say('back on the name', '', ['b1'])
        filmed('the same name goes straight on', go, 3, fps=4)
        flow('swiped back from the map page edge', drag(0, 50, 92, 50, 280) + see('What.s your name.*')); time.sleep(1); shot('b2'); say('swiped back to the name', '', ['b2'])
        flow('another name', name('Maximilianus')); filmed('another name plays again, 12 letters', go, 8, fps=3, close=True)
        to_name('Clay'); flow('a name typed on clay', name('Sam')); filmed('clay', go, 8, fps=3, close=True)
        to_name('Hard'); flow('a name for the tap', name('Jordan'))
        filmed('a tap mid-swoop', lambda: flow('Continue, then a tap', '- tapOn:\n    text: "Continue"\n    waitToSettleTimeoutMs: 50\n- tapOn:\n    point: "50%,40%"\n    waitToSettleTimeoutMs: 50\n'), 3, fps=3)
        flow('the map page after the tap', see(TOWN))
    else:
        to_name('Indoor'); flow('the keyboard is up', tap('Name')); flow('a name typed', '- inputText: "Robin Lee"\n'); filmed('indoor', go, 9, fps=4, close=True); flow('the map page is there', see(TOWN))
        to_name('Hard'); flow('a name on the small phone', name('Alexandria')); filmed('hard on the small phone', go, 8, fps=3, close=True)
        to_name('Clay'); flow('a name for the swipe', name('Jordan'))
        filmed('a swipe back mid-swoop', lambda: flow('Continue, then a swipe', '- tapOn:\n    text: "Continue"\n    waitToSettleTimeoutMs: 50\n- swipe:\n    start: 5%, 50%\n    end: 92%, 50%\n    duration: 250\n    waitToSettleTimeoutMs: 50\n'), 6, fps=3)
        shot('s1'); say('after the swipe', '', ['s1'])
        flow('an email as a name', name('jo@example.com')); shot('s2'); say('what it says', '', ['s2'])
        part('leaving and coming back'); to_name('Hard'); flow('a last name', name('Jo')); filmed('sent to the home screen mid-swoop', lambda: (go(), sh('xcrun', 'simctl', 'launch', U, 'com.apple.Preferences'), time.sleep(3), sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app')), 8, fps=3)
        flow('it still went on', see(TOWN))
    end()
raise SystemExit(0)
