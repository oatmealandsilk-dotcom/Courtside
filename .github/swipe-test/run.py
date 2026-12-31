"""Schedules a hit on the court, then edits one. Each result is a check-run of its own, with a small picture."""
import base64, glob, json, os, re, subprocess, time
def sh(*a, t=300, i=None):
    try: return subprocess.run(a, capture_output=True, text=True, timeout=t, input=i or '')
    except subprocess.TimeoutExpired as e: return subprocess.CompletedProcess(a, 99, str(e.stdout or ''), 'timed out')
t0 = time.time()
def say(title, msg, pic=True):
    text = ''
    if pic:
        sh('xcrun', 'simctl', 'io', U, 'screenshot', '/tmp/s.png', t=90)
        sh('sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '45', '--resampleWidth', '360', '/tmp/s.png', '--out', '/tmp/s.jpg')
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
def tap(t): return see(t) + f'- tapOn: "{t}"\n- waitForAnimationToEnd:\n    timeout: 2500\n'
cmd('go to=/hit-request/new', 8)
flow('opens', see('Open spot. Invite a player') + see('1 player needed') + see('When: .*') + see('Name and note: Add') + see('Schedule'))
flow('Doubles', tap('Doubles') + see('3 players needed'))
flow('plus and minus', tap('One more player') + see('4 players needed') + tap('One fewer player') + see('3 players needed'))
flow('invite', tap('Open spot. Invite a player') + tap('Invite Mira Okafor, .*') + tap('Done · 1 added') + see('Mira Okafor, will be invited'))
flow('When', tap('When: .*') + see('Anytime that day.*'))
flow('Where', tap('Where: .*') + see('Bellwood Recreation Center. .*'))
flow('Who can join', tap('Who can join: .*') + see('.*nvites only.*|.*nly .*invite.*'))
flow('Repeat', tap('Repeat: Never'))
flow('Name and note', tap('Name and note: .*') + see('Name.*'))
again(); cmd('go to=/hit-request/new', 8)
flow('Eight players', tap('Doubles') + tap('One more player') * 4 + see('7 players needed'))
flow('Schedule', tap('Open spot. Invite a player') + tap('Invite Mira Okafor, .*') + tap('Done · 1 added') + see('Schedule and invite 1') + '- tapOn: "Schedule and invite 1"\n')
again(); cmd('go to=/edit-hit?id=hit-demo-8', 8)
flow('Edit your hit', see('Edit your hit') + tap('One more player') + see('2 players needed') + see('Save changes'))
cmd('theme name=dark', 3); flow('dark', see('Edit your hit'))
raise SystemExit(0 if ok else 1)
