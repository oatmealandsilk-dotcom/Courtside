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
def community():
    """Community, with the two-photo post under the finger."""
    y = 0
    for n in range(25):
        cmd('go to=/discuss', 3 if n else 25); b = [b for b in boxes() if b[0] == 0 and b[2] > 300]
        if b and 60 <= b[0][1] <= 260: return b[0]
        y = max(0, y + (b[0][1] - 160 if b else 350)); cmd(f'scroll y={y}', 3)
    fail('post not found')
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
def flow(name, steps):
    n = len(log())
    open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n' + steps)
    r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=600); time.sleep(2)
    say(f"{name} {'RIGHT' if r.returncode == 0 else 'WRONG'}", '\n'.join(log()[n:]) + '\n---\n' + (r.stdout + r.stderr)[-1500:])
    return r.returncode == 0, log()[n:]
# Holding a face: the big picture comes, stays after the finger lifts, and a tap puts it away.
b = community(); fy = b[1] + b[3] + 25
_, new = flow('hold a face', f'- longPressOn:\n    point: "34,{fy}"\n- waitForAnimationToEnd:\n    timeout: 2000\n')
up = any('[t] face ' in l and 'closed' not in l for l in new) and not any('face closed' in l for l in new)
_, new = flow('tap puts it away', '- tapOn:\n    point: "200,700"\n- waitForAnimationToEnd:\n    timeout: 2000\n')
away = any('face closed' in l for l in new); say(f"face stays {'RIGHT' if up else 'WRONG'}, goes {'RIGHT' if away else 'WRONG'}", '', False); ok &= up and away
# The + on your own hit.
cmd('go to=/hit-request/hit-demo-8', 6); say('your hit', '')
good, _ = flow('the + invites', '- tapOn: "Open spot. Invite a player"\n- extendedWaitUntil:\n    visible: "Invite players"\n    timeout: 15000\n- takeScreenshot: /tmp/list\n- tapOn: "Invite Mira Okafor, .*"\n- tapOn: "Invite 1 player"\n- extendedWaitUntil:\n    visible: "Spot saved for an invited player"\n    timeout: 15000\n'); ok &= good
# Swipes, each on its own; `touch, move, up, cancel` in the log say what the phone was handed.
b = community(); y = b[1] + 220; say('Community in place', str(b))
for r in (1, 2, 3):
    single(f'Community {r}', (L, R, 150), y, 'photo 2'); single(f'Community {r}', (R, L, 150), y, 'photo 1')
    single(f'Community {r}', (L, R, 400), y, 'photo 2'); single(f'Community {r}', (R, L, 400), y, 'photo 1')
go('Community in a row', swipes(y), 'photo 2,photo 1,photo 2,photo 1,photo 2,photo 1'); shut()
b = community(); y = b[1] + 220
for turn in (1, 2):
    n = len(log()); tap(200, y); time.sleep(3); got = opened(n); ok &= got; say(f"tap {turn} {'RIGHT' if got else 'WRONG'}", '\n'.join(log()[n:]))
    if not got: cmd('view', 4)
    if not opened(n): ok = False; break
    ok &= go(f'full screen {turn}', swipes(430), 'view 2,view 1,view 2,view 1,view 2,view 1')
    ok &= go(f'swipe down closes {turn}', [(200, 210, 200, 350, 640)], 'view closed'); shut()
raise SystemExit(0 if ok else 1)

