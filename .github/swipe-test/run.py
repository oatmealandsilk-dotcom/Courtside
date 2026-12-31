"""Opens the + page and each thing on it. Each result is a check-run of its own, with a small picture."""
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
def again():
    sh('xcrun', 'simctl', 'terminate', U, 'co.courtside.app'); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(30)
ok = True
def flow(name, steps):
    global ok
    n = len(log())
    open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n' + steps)
    r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=600); time.sleep(2); ok &= r.returncode == 0
    say(f"{name} {'RIGHT' if r.returncode == 0 else 'WRONG'}", '\n'.join(log()[n:]) + '\n---\n' + (r.stdout + r.stderr)[-1500:])
def see(t): return f'- extendedWaitUntil:\n    visible: "{t}"\n    timeout: 20000\n'
time.sleep(30)
PLUS = see('Create') + '- tapOn: "Create"\n' + see('Schedule a hit.*')
flow('the + page', PLUS + see('Create a post.*') + see('Create a thread or question.*'))
flow('closes', '- tapOn: "Close"\n' + '- extendedWaitUntil:\n    notVisible: "Create a post.*"\n    timeout: 10000\n')
flow('Schedule a hit', PLUS + '- tapOn: "Schedule a hit.*"\n' + see('Schedule · .*'))
flow('Schedule a hit, When', '- tapOn: ".*(Today|Tomorrow|day).* at .*"\n- waitForAnimationToEnd:\n    timeout: 3000\n')
flow('back on the page', '- tapOn: "Close"\n' + '- extendedWaitUntil:\n    notVisible: "Schedule · .*"\n    timeout: 10000\n' + see('Create'))
again(); flow('Session', PLUS + '- tapOn: "Session.*"\n' + see('Start a session.*'))
again(); flow('Thread', PLUS + '- tapOn: "Create a thread or question.*"\n- waitForAnimationToEnd:\n    timeout: 4000\n- assertNotVisible: "Create a post.*"\n')
again(); flow('Post', PLUS + '- tapOn: "Create a post.*"\n- waitForAnimationToEnd:\n    timeout: 4000\n- assertNotVisible: "Create a thread or question.*"\n')
again(); cmd('go to=/hit-request/hit-demo-8', 8)
flow('the + on a hit still invites', '- tapOn: "Open spot. Invite a player"\n' + see('Invite players') + '- tapOn: "Invite Mira Okafor, .*"\n- tapOn: "Invite 1 player"\n' + see('Spot saved for an invited player'))
raise SystemExit(0 if ok else 1)
