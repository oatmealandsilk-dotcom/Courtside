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
    body = {'name': f"both-{os.environ['WHICH']}: {title}", 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral',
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
if os.environ['WHICH'].startswith('out'):
    time.sleep(40); say('signed out, the welcome', '\n'.join(log()[-10:]), burst('w', 1))
    press('Log in|I already have an account', 4); press('Show password', 2); press('Hide password', 2)
    press('Log in', 6); part('after a failed log in')
    press('New here.*|Create an account|Sign up.*|Create account', 4)
    press('Continue|Next', 4); press('Back', 4); press('Back', 4)
    cmd('theme name=night', 2); press('Log in|I already have an account', 4)
    part('the end'); alive = not app_dead(); ok &= alive
    say(f"finished {'RIGHT' if ok else 'WRONG'}", f'app still running: {alive}\n' + '\n'.join(log()[-30:]))
    raise SystemExit(0 if ok else 1)
if os.environ['WHICH'].startswith('up'):
    time.sleep(45); cmd('mapvis v=none', 2)
    cmd('go to=/onboarding', 0); say('sign-up opens', '', burst('a', 4, .2)); time.sleep(4)
    m = len(log()); cmd('press t=' + quote('No one invited me'), 0); say('the move to the court', '\n'.join(log()[m:]), burst('b', 4))
    for s in ('Clay', 'Grass', 'Indoor', 'Hard'): press(s, 3)
    press('Back', 4); press('No one invited me', 4); part('after the court')
    press('Clay', 2); press('Continue', 4); press('Continue', 8); say('the town on the map', '', burst('m', 2, 4)); part('after the town')
    press('Back', 4); press('Continue', 5); press('Continue', 5); press('I know my NTRP or UTR|Your rating.*', 4); press('UTR', 2); press('Higher', 2); press('NTRP', 2); press('Back', 3)
    press('Casual.*', 5); press('4–9 years', 5); part('after the level')
    press('Right', 2); press('Instagram', 2); press('Finish', 6); part('after finish')
    cmd('go to=/look', 5); press('Dark', 1); say('light to dark', '', burst('k', 3, .3)); press('Light', 3); part('after the look')
    cmd('go to=/birthday', 5); say('birthday', '', burst('h', 1))
    part('the end'); alive = not app_dead(); ok &= alive
    say(f"finished {'RIGHT' if ok else 'WRONG'}", f'app still running: {alive}\n' + '\n'.join(log()[-30:]))
    raise SystemExit(0 if ok else 1)
time.sleep(45); cmd('mapvis v=none', 2)
cmd('go to=/discuss', 5); cmd('tour', 6)
press('Next tip', 1.2); say('practice, the face landing', '', burst('f', 3, .5)); part('after practice')
press('Next tip', 5); press('Next tip', 5); press('Next tip|Got it', 6)
part('first page by itself'); say('first page by itself', '', burst('d', 2, 1.5))
press('Not yet'); press('Meet tennis people', 6); press('Back'); press('Back'); press('See open hits near you', 5); press('Back')
part('schedule'); press('Create', 3); press('Schedule a hit.*', 6); press('Schedule · .*', 8)
press('Ask .*', 1); say('a friend asked', '', burst('g', 3, 1)); part('after asking')
press('See my hit', 6)
cmd('go to=/discuss', 4); cmd('go to=/day-one', 6); press('Not yet'); press('Ask a question', 6)
part('the end'); alive = not app_dead(); ok &= alive
say(f"finished {'RIGHT' if ok else 'WRONG'}", f'app still running: {alive}\n' + '\n'.join(log()[-30:]))
raise SystemExit(0 if ok else 1)
