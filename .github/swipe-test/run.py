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
U = sh('xcrun', 'simctl', 'create', 'Swipe', 'iPhone 17 Pro').stdout.strip()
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
def box():
    cmd('where'); b = [l for l in log() if '[t] box' in l]
    return list(map(int, b[-1].split('box ')[1].split())) if b else None
def place():
    b = None
    for n in range(15):
        cmd('go to=/', 8); b = box()
        if b and b[0] == 0: return b
    say('setup failed', '\n'.join(log()[-40:])); raise SystemExit(1)
L, R = 340, 80
def swipes(y, above):
    return [('quick left', L, R, 150, y), ('quick right', R, L, 150, y), ('slow left', L, R, 900, y), ('slow right', R, L, 900, y), ('flick left', L, 200, 80, y),
     ('left past the last', L, R, 200, y), ('right', R, L, 250, y), ('right past the first', R, L, 200, y), ('above the photos', L, R, 200, above)]
def go(steps, turn):
    n = len(log())
    open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n' + ''.join(f'- swipe:\n    start: "{a},{yy}"\n    end: "{z},{yy}"\n    duration: {ms}\n- waitForAnimationToEnd:\n    timeout: 2500\n' for _, a, z, ms, yy in steps))
    r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=600); time.sleep(3)
    say(f'round {turn}', '\n'.join(l for l in log()[n:] if '[t] ' in l) + '\n---\n' + (r.stdout + r.stderr)[-1200:])


WANT = 'photo 2,photo 1,photo 2,photo 1,photo 2,photo 1,section discussions'
bad = 0
for turn in range(1, 3):
    time.sleep(25); x, top, w, h = place(); n = len(log())
    go(swipes(min(top + 200, 740), top - 40), turn)
    got = ','.join(l.split('[t] ')[1] for l in log()[n:] if re.search(r'\[t\] (photo|section|tab \d)', l)); bad += got != WANT
    say(f'round {turn} ' + ('RIGHT' if got == WANT else 'WRONG'), got, False)
    if turn == 2: break
    # Afresh: a second start would put the post already seen lower down.
    sh('xcrun', 'simctl', 'uninstall', U, 'co.courtside.app'); sh('xcrun', 'simctl', 'install', U, glob.glob('built/*.app')[0]); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app')
    D = sh('xcrun', 'simctl', 'get_app_container', U, 'co.courtside.app', 'data').stdout.strip() + '/Documents'; os.makedirs(D, exist_ok=True)
cmd('dsection to=posts', 3)
open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n- tapOn:\n    point: "200,576"\n'); r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml'); time.sleep(3)
say('one tap opens the photo', (r.stdout + r.stderr)[-300:]); raise SystemExit(1 if bad else 0)
