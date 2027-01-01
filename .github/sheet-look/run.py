"""+ to Schedule a hit, and its lines, in a simulated iPhone, by real taps. Each result is a check-run with small pictures."""
import base64, glob, json, os, signal, subprocess, time
def sh(*a, t=300, i=None):
    try: return subprocess.run(a, capture_output=True, text=True, timeout=t, input=i or '')
    except subprocess.TimeoutExpired as e: return subprocess.CompletedProcess(a, 99, str(e.stdout or ''), 'timed out')
t0 = time.time(); ok = True; n = 0
def say(title, msg, jpg=None):
    text = ''
    if jpg and os.path.exists(jpg): text = base64.b64encode(open(jpg, 'rb').read()).decode()
    if len(text) > 65000: msg += f' (picture too big: {len(text)})'; text = ''
    body = {'name': f"sheet-{os.environ['TAG']}: {title}", 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral',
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
def flow(name, steps, film=True):
    """Runs the taps while filming; the picture is every frame that changed, in order, then the screen as it ended."""
    global ok, n
    n += 1; mov = f'/tmp/m{n}.mov'; rec = None
    if film:
        rec = subprocess.Popen(['xcrun', 'simctl', 'io', U, 'recordVideo', '--codec=h264', '--force', mov], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(3)
    open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n' + steps)
    r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=420); time.sleep(1.5)
    good = r.returncode == 0 and not dead(); ok &= good
    if rec: rec.send_signal(signal.SIGINT); rec.wait(30)
    err = '' if good else (r.stdout + r.stderr)[-2000:] + '\n'.join(log()[-15:])
    sh('xcrun', 'simctl', 'io', U, 'screenshot', '/tmp/s.png', t=90)
    sh('sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '50', '--resampleWidth', '420', '/tmp/s.png', '--out', '/tmp/s.jpg')
    say(f"{n:02d} {name} {'RIGHT' if good else 'WRONG'}", err, '/tmp/s.jpg')
    if film and os.path.exists(mov):
        for q in ('7', '12', '18'):
            f = sh('ffmpeg', '-y', '-v', 'error', '-i', mov, '-vf', 'mpdecimate=hi=900:lo=400:frac=0.03,scale=116:-2,tile=12x3', '-frames:v', '1', '-q:v', q, '/tmp/t.jpg')
            if os.path.exists('/tmp/t.jpg') and os.path.getsize('/tmp/t.jpg') < 48000: break
        p = sh('ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', mov).stdout.split()
        say(f'{n:02d} {name}: frames', f'{f.stderr[-300:]} {len(p)} frames filmed', '/tmp/t.jpg')
        if os.path.exists('/tmp/t.jpg'): os.remove('/tmp/t.jpg')
def again():
    sh('xcrun', 'simctl', 'terminate', U, 'co.courtside.app'); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(35); cmd('mapvis v=none', 2)
T = time.time()
while not log() and time.time() - T < 420: time.sleep(2)
time.sleep(30); cmd('mapvis v=none'); cmd('go to=/discuss', 6)
W, WH, L, J, R, N = 'When: .*', 'Where: .*', 'Level: .*', 'Who can join: .*', 'Repeat: .*', 'Name and note: .*'
flow('plus opens the box', tap('Create') + see('Schedule a hit'))
flow('box to sheet', tap('Schedule a hit') + see(W))
flow('When', tap(W) + see('Anytime that day.*'))
flow('Level', tap(L) + see('Any level'))
flow('Who can join', tap(J) + see('Invites only'))
flow('Name', tap(N) + see('Done'))
flow('typed', '- inputText: "Morning singles"\n', False)
flow('Done', tap(N) + see('Name and note: Morning singles'))
flow('closed, and the page under it takes a tap', tap('Close') + gone(W) + tap('Create') + see('Schedule a hit'))
flow('opened again', tap('Schedule a hit') + see(W))
flow('invited', tap('Open spot. Invite a player') + tap('Invite Mira Okafor, .*') + tap('Done · 1 added') + see('Schedule and invite 1'), False)
flow('scheduled', tap('Schedule and invite 1') + gone(W, 12000))
flow('the page under it takes a tap after', tap('Create') + see('Schedule a hit'), False)
flow('box closes', tap('Close') + gone('Schedule a hit'))
again(); cmd('go to=/edit-hit%3Fid%3Dhit-demo-8', 8)
flow('Edit your hit', see(W) + tap(W) + see('Anytime that day.*'))
flow('Edit, the note', tap(N) + see('Done'))
say(f"finished {'RIGHT' if ok else 'WRONG'}", '\n'.join(log()[-20:]))
raise SystemExit(0 if ok else 1)
