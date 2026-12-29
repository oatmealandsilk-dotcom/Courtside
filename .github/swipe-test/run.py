"""Swipes a two-photo post on Discover and reads back what moved. Each result is a check-run of its own, with a small picture."""
import base64, glob, json, os, subprocess, time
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
time.sleep(25); b = None
for n in range(15):
    cmd('go to=/', 8); b = box()
    if b and b[0] == 0: break
say('open', f'photos at {b}')
if not b or b[0]: say('setup failed', '\n'.join(log()[-40:])); raise SystemExit(1)
if b[1] > 200: cmd(f'actscroll by={b[1] - 200}', 4); b = box()
x, top, w, h = b; y = min(top + 200, 740); above = top - 40
say('placed', f'photos at {b}, swiping at {y}, the page at {above}')
L, R = 340, 80
S = [('quick left', L, R, 150, y), ('quick right', R, L, 150, y), ('slow left', L, R, 900, y), ('slow right', R, L, 900, y), ('flick left', L, 200, 80, y),
     ('left past the last', L, R, 200, y), ('right', R, L, 250, y), ('right past the first', R, L, 200, y), ('above the photos', L, R, 200, above)]
def go(steps):
    n = len(log())
    open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n' + ''.join(f'- swipe:\n    start: "{a},{yy}"\n    end: "{z},{yy}"\n    duration: {ms}\n- waitForAnimationToEnd:\n    timeout: 2500\n' for _, a, z, ms, yy in steps))
    r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=600); time.sleep(3)
    say(steps[0][0] + (' and the rest' if len(steps) > 1 else ''), '\n'.join(l for l in log()[n:] if '[t] ' in l) + '\n---\n' + (r.stdout + r.stderr)[-1200:])
go(S[:3]); go(S[3:6]); go(S[6:])
