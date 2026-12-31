"""Swipes a two-photo post on Discover and reads back what moved. Each result is a check-run of its own, with a small picture."""
import base64, glob, json, os, re, subprocess, time
def sh(*a, t=300, i=None):
    try: return subprocess.run(a, capture_output=True, text=True, timeout=t, input=i or '')
    except subprocess.TimeoutExpired as e: return subprocess.CompletedProcess(a, 99, str(e.stdout or ''), 'timed out')
t0 = time.time()
def say(title, msg, pic=True):
    text = ''
    if pic:
        sh('xcrun', 'simctl', 'io', U, 'screenshot', '/tmp/s.png', t=90)
        sh('sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '45', '--resampleWidth', '300', '/tmp/s.png', '--out', '/tmp/s.jpg')
        try: text = base64.b64encode(open('/tmp/s.jpg', 'rb').read()).decode()
        except OSError: pass
    body = {'name': f"swipe-{os.environ['WHICH']}: {title}", 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral',
            'output': {'title': title, 'summary': f'{time.time() - t0:.0f}s {msg}'[:20000], 'text': text[:65000]}}
    print(title, msg, sh('gh', 'api', f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs", '--input', '-', i=json.dumps(body)).stderr[-200:], flush=True)
U = sh('xcrun', 'simctl', 'create', 'Swipe', 'iPhone 17 Pro').stdout.strip() or sh('xcrun', 'simctl', 'create', 'Swipe', 'iPhone 16 Pro').stdout.strip()
sh('xcrun', 'simctl', 'boot', U); sh('xcrun', 'simctl', 'bootstatus', U, '-b', t=480)
sh('xcrun', 'simctl', 'install', U, glob.glob('built/*.app')[0]); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app')
D = sh('xcrun', 'simctl', 'get_app_container', U, 'co.courtside.app', 'data').stdout.strip() + '/Documents'
os.makedirs(D, exist_ok=True)
def log():
    try: return open(D + '/sim-log.txt').read().splitlines()
    except FileNotFoundError: return []
def cmd(c, wait=2):
    with open(D + '/sim-cmd.txt', 'a') as f: f.write(c + '\n')
    time.sleep(wait)
def boxes():
    n = len(log()); cmd('where')
    return [list(map(int, l.split('box ')[1].split())) for l in log()[n:] if '[t] box' in l]
def fail(why): say('setup failed: ' + why, '\n'.join(log()[-40:])); raise SystemExit(1)
L, R = 340, 80
def swipes(y): return [(L, R, 150, y), (R, L, 150, y), (L, R, 900, y), (R, L, 900, y), (L, 200, 80, y), (L, R, 200, y), (R, L, 250, y), (R, L, 200, y)]
def go(name, steps, want):
    n = len(log())
    open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n' + ''.join(f'- swipe:\n    start: "{s[0]},{s[3]}"\n    end: "{s[1]},{s[4] if len(s) > 4 else s[3]}"\n    duration: {s[2]}\n- waitForAnimationToEnd:\n    timeout: 2500\n' for s in steps))
    r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=600); time.sleep(3)
    new = [l.split('[t] ')[1] for l in log()[n:] if '[t] ' in l]
    got = ','.join(l for l in new if re.match(r'(photo|section|tab \d|view)', l) and not (l.startswith('photo') and 'view' in want))
    ok = got == want
    say(f"{name} {'RIGHT' if ok else 'WRONG'}", f'got {got}\nwant {want}\n' + '\n'.join(new) + '\n---\n' + (r.stdout + r.stderr)[-900:])
    return ok
def tap(x, y):
    open('/tmp/f.yaml', 'w').write(f'appId: co.courtside.app\n---\n- tapOn:\n    point: "{x},{y}"\n'); return sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=300)
def opened(n): return any('[t] view 1' in l for l in log()[n:])
ok = True
def shut():
    """The full screen photos put away, if a swipe opened them, so one wrong swipe is counted once."""
    v = [l for l in log() if '[t] view' in l]
    if v and 'closed' not in v[-1]: tap(36, 89); time.sleep(3)
def single(kind, s, at, want):
    """One swipe on its own, from a known photo."""
    global ok
    n = len(log())
    open('/tmp/f.yaml', 'w').write(f'appId: co.courtside.app\n---\n- swipe:\n    start: "{s[0]},{at}"\n    end: "{s[1]},{at}"\n    duration: {s[2]}\n')
    sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=300); time.sleep(3)
    new = [l for l in log()[n:] if '[t] ' in l]; short = [l.split('[t] ')[1] for l in new]
    got = ','.join(l for l in short if re.match(r'(photo|section|tab \d|view)', l)); good = got == want; ok &= good
    say(f"{kind} {s[0]} to {s[1]} in {s[2]} {'RIGHT' if good else 'WRONG'}", f'got {got} want {want}\n' + '\n'.join(new), not good)
    shut()

def community():
    """The page with the two-photo post under the finger: Community, or the Feed where Community is the map alone."""
    for page in ('/discuss', '/'):
        y = 0
        for n in range(14):
            cmd('go to=' + page, 3 if n else 20); b = [b for b in boxes() if b[0] == 0 and b[2] > 300]
            if b and 60 <= b[0][1] <= 260: return b[0]
            y = max(0, y + (b[0][1] - 160 if b else 350)); cmd(f'scroll y={y}', 3)
    say('photo post WRONG: not found', '\n'.join(log()[-40:])); return None
def flow(name, steps):
    global ok
    n = len(log())
    open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n' + steps)
    r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=600); time.sleep(2); ok &= r.returncode == 0
    say(f"{name} {'RIGHT' if r.returncode == 0 else 'WRONG'}", '\n'.join(log()[n:]) + '\n---\n' + (r.stdout + r.stderr)[-1500:])
    return r.returncode == 0, log()[n:]
def again():
    sh('xcrun', 'simctl', 'terminate', U, 'co.courtside.app'); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(30)
def see(t, ms=20000): return f'- extendedWaitUntil:\n    visible: "{t}"\n    timeout: {ms}\n'
def gone(t): return f'- extendedWaitUntil:\n    notVisible: "{t}"\n    timeout: 10000\n'
REST = '- waitForAnimationToEnd:\n    timeout: 3000\n'
# Two things on a sheet are called Close: the dark outside (first) and the X (second).
X = '- tapOn:\n    text: "Close"\n    index: 1\n'
def taps(name, n, before):
    """The + on your own hit, tapped once each time: does the invite list open?"""
    global ok
    good = 0; lines = []
    for k in range(n):
        before(); m = len(log())
        open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n- tapOn:\n    text: "Open spot. Invite a player"\n    retryTapIfNoChange: false\n' + see('Invite players', 8000))
        r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=300); time.sleep(1); good += r.returncode == 0
        lines.append(f"{k + 1} {'opened' if r.returncode == 0 else 'MISSED'} " + ' | '.join(l for l in log()[m:] if 'tap-timing' in l))
    ok &= good == n; say(f"{name} {good} of {n} {'RIGHT' if good == n else 'WRONG'}", '\n'.join(lines))
def fresh(): again(); cmd('go to=/hit-request/hit-demo-8', 8)
def hop(): cmd('go to=/discuss', 4); cmd('go to=/hit-request/hit-demo-8', 8)
time.sleep(30)
for k in range(4):
    open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n' + see('Create'))
    r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=400)
    if r.returncode == 0: break
say(f'the tapping tool started, try {k + 1}: {r.returncode}', (r.stdout + r.stderr)[-600:] if r.returncode else '', False)
if os.environ.get('ONLY') == 'live':
    # The bar's words: another tab lit, then a new count on Profile (Notifications read), then back.
    for to in ('/profile', '/settings', '/messages', '/settings', '/notifications', '/discuss', '/profile'):
        cmd('go to=' + to, 8); say('bar at ' + to, '')
    taps('+ right after opening the app', 5, fresh); taps('+ with the app open a while', 6, hop)
    fresh()
    flow('Edit opens', '- tapOn: "Edit this hit"\n' + see('Nothing changed yet'))
    flow('Edit, the X closes it', X + gone('Nothing changed yet') + see('Call off'))
    raise SystemExit(0 if ok else 1)
time.sleep(30)
for to in ('/discuss', '/', '/coaches', '/profile', '/messages', '/notifications', '/settings'):
    cmd('go to=' + to, 10); say('looks at ' + to, '')
again()
PLUS = see('Create') + '- tapOn: "Create"\n' + see('Schedule a hit.*')
flow('the + page', PLUS + see('Create a post.*') + see('Create a thread or question.*'))
flow('Schedule a hit', '- tapOn: "Schedule a hit.*"\n' + see('When: .*'))
flow('Schedule a hit, When', '- tapOn: "When: .*"\n' + REST)
flow('Schedule a hit, the X closes it', X + gone('Who can join: .*') + see('Create'))
again(); flow('Session', PLUS + '- tapOn: "Session.*"\n' + see('Start a session.*'))
again(); flow('Thread', PLUS + '- tapOn: "Create a thread or question.*"\n' + REST + '- assertNotVisible: "Create a post.*"\n')
again(); flow('Post', PLUS + '- tapOn: "Create a post.*"\n' + REST + '- assertNotVisible: "Create a thread or question.*"\n')
again(); cmd('go to=/hit-request/hit-demo-8', 8)
flow('Edit opens', '- tapOn: "Edit this hit"\n' + see('Nothing changed yet'))
flow('Edit, the X closes it', X + gone('Nothing changed yet') + see('Call off'))
flow('the + on a hit invites', '- tapOn: "Open spot. Invite a player"\n' + see('Invite players') + '- tapOn: "Invite Mira Okafor, .*"\n- tapOn: "Invite 1 player"\n' + see('Spot saved for an invited player'))
again(); cmd('go to=/hit-request/hit-demo-8', 8)
flow('Edit saves', '- tapOn: "Edit this hit"\n' + see('Nothing changed yet') + '- tapOn: "Game: .*"\n' + REST + '- tapOn: "Doubles"\n' + REST + '- tapOn: "Save changes"\n' + gone('Save changes') + see('.*3 spots left.*'))
again(); b = community()
if b:
    fy = b[1] + b[3] + 25
    _, new = flow('hold a face', f'- longPressOn:\n    point: "34,{fy}"\n' + REST)
    up = any('[t] face ' in l and 'closed' not in l for l in new)
    _, new = flow('tap puts it away', '- tapOn:\n    point: "200,700"\n' + REST)
    good = up and any('face closed' in l for l in new); ok &= good; say(f"holding a face {'RIGHT' if good else 'WRONG'}", '', False)
    b = community()
if b:
    y = b[1] + 220; say('photos in place', str(b))
    for r in (1, 2):
        single(f'photos {r}', (L, R, 150), y, 'photo 2'); single(f'photos {r}', (R, L, 400), y, 'photo 1')
    ok &= go('photos in a row', swipes(y), 'photo 2,photo 1,photo 2,photo 1,photo 2,photo 1'); shut()
ok &= bool(b)
raise SystemExit(0 if ok else 1)
