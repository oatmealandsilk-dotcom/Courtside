"""Counts the taps a simulated iPhone takes away on Schedule a hit, opened from + and on its own. Each result is a check-run with small pictures."""
import base64, glob, json, os, signal, subprocess, time
def sh(*a, t=300, i=None):
    try: return subprocess.run(a, capture_output=True, text=True, timeout=t, input=i or '')
    except subprocess.TimeoutExpired as e: return subprocess.CompletedProcess(a, 99, str(e.stdout or ''), 'timed out')
t0 = time.time(); ok = True; n = 0
def say(title, msg, jpg=None):
    text = ''
    if jpg and os.path.exists(jpg): text = base64.b64encode(open(jpg, 'rb').read()).decode()
    if len(text) > 65000: msg += f' (picture too big: {len(text)})'; text = ''
    body = {'name': f"taps-{os.environ['TAG']}: {title}", 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral',
            'output': {'title': title, 'summary': f'{time.time() - t0:.0f}s {msg}'[:20000], 'text': text}}
    print(title, msg[:600], len(text), sh('gh', 'api', f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs", '--input', '-', i=json.dumps(body)).stderr[-200:], flush=True)
U = sh('xcrun', 'simctl', 'create', 'Look', os.environ['PHONE']).stdout.strip() or sh('xcrun', 'simctl', 'create', 'Look', 'iPhone 16 Pro').stdout.strip()
sh('defaults', 'write', 'com.apple.iphonesimulator', 'ConnectHardwareKeyboard', '-bool', 'false')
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
def dead():
    r = sh('xcrun', 'simctl', 'spawn', U, 'launchctl', 'list', t=120)
    return r.returncode == 0 and bool(r.stdout) and 'co.courtside.app' not in r.stdout
see = lambda t, ms=15000: f'- extendedWaitUntil:\n    visible: "{t}"\n    timeout: {ms}\n'
gone = lambda t, ms=8000: f'- extendedWaitUntil:\n    notVisible: "{t}"\n    timeout: {ms}\n'
tap = lambda t: f'- tapOn:\n    text: "{t}"\n    retryTapIfNoChange: false\n'
def flow(name, steps):
    global ok, n
    n += 1; m = len(log())
    open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n' + steps)
    r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=900); time.sleep(2.5)
    good = r.returncode == 0 and not dead(); ok &= good
    t = [l.split('[tap-timing]')[1].split('|')[0] for l in log()[m:] if '[tap-timing]' in l]
    sh('xcrun', 'simctl', 'io', U, 'screenshot', '/tmp/s.png', t=90)
    sh('sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '50', '--resampleWidth', '420', '/tmp/s.png', '--out', '/tmp/s.jpg')
    say(f"{n:02d} {name} {'RIGHT' if good else 'WRONG'}: {sum('cancel' in x for x in t)} of {len(t)} taps taken away", '\n'.join(t) + ('' if good else '\n' + (r.stdout + r.stderr)[-1500:]), '/tmp/s.jpg')
def again():
    sh('xcrun', 'simctl', 'terminate', U, 'co.courtside.app'); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(35); cmd('mapvis v=none', 2)
T = time.time()
while not log() and time.time() - T < 420: time.sleep(2)
time.sleep(30); cmd('mapvis v=none'); cmd('go to=/discuss', 6)
W, WH, L, J, R, N = 'When: .*', 'Where: .*', 'Level: .*', 'Who can join: .*', 'Repeat: .*', 'Name and note: .*'
PAIR = ('- tapOn: "When: .*"\n- waitForAnimationToEnd:\n    timeout: 1200\n') * 2
WORDS = '- tapOn: "Doubles"\n- tapOn: "Singles"\n'
OPEN = tap('Create') + see('Schedule a hit') + tap('Schedule a hit') + see(W)
DIRECT = 'go to=/hit-request/new'
for k in (1, 2):
    again(); cmd('go to=/discuss', 6)
    flow(f'from the plus, {k}: opens', OPEN); flow(f'from the plus, {k}: lines', PAIR * 8); flow(f'from the plus, {k}: words', WORDS * 8)
    again(); cmd(DIRECT, 9)
    flow(f'on its own, {k}: lines', PAIR * 8); flow(f'on its own, {k}: words', WORDS * 8)
say(f"finished {'RIGHT' if ok else 'WRONG'}", '')
