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
    body = {'name': f"big-{os.environ['WHICH']}: {title}", 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral',
            'output': {'title': title, 'summary': f'{time.time() - t0:.0f}s {msg}'[:20000], 'text': text[:65000]}}
    r = sh('gh', 'api', f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs", '--input', '-', i=json.dumps(body))
    print(title, msg[:1500], len(text), r.stderr[-200:], flush=True)
U = sh('xcrun', 'simctl', 'create', 'Welcome', os.environ.get('PHONE', 'iPhone 17 Pro')).stdout.strip() or sh('xcrun', 'simctl', 'create', 'Welcome', 'iPhone 16 Pro').stdout.strip()
sh('xcrun', 'simctl', 'boot', U); sh('xcrun', 'simctl', 'bootstatus', U, '-b', t=480)
sh('xcrun', 'simctl', 'install', U, glob.glob('built/*.app')[0]); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app')
D = sh('xcrun', 'simctl', 'get_app_container', U, 'co.courtside.app', 'data').stdout.strip() + '/Documents'
os.makedirs(D, exist_ok=True)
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
def app_dead(): return 'co.courtside.app' not in sh('xcrun', 'simctl', 'spawn', U, 'launchctl', 'list').stdout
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
def press(t, wait=4, name=None):
    """One button pressed through the app's own code, then a picture of what came."""
    global ok, n
    m = len(log()); cmd('press t=' + quote(t), wait); n += 1; shot(f'p{n}')
    got = [l for l in log()[m:] if '[press]' in l]; good = bool(got) and 'NOT FOUND' not in got[-1] and not app_dead(); ok &= good
    say(f"press {t} {'RIGHT' if good else 'WRONG'}", '\n'.join(log()[m:])[-1500:], [f'p{n}'])
time.sleep(45); cmd('mapvis v=none', 2)
def page(to, wait=8, back=True):
    global ok, n
    m = len(log()); cmd('go to=' + to, wait); n += 1; shot(f'p{n}'); dead = app_dead(); ok &= not dead
    say(f"page {to} {'WRONG' if dead else 'opens'}", '\n'.join(log()[m:])[-1200:], [f'p{n}']); part('after ' + to)
    if back: cmd('back', 2)
for to in ('/discuss', '/', '/coaches', '/profile'): page(to, back=False)
for to in ('/messages', '/notifications', '/settings', '/groups', '/practice-group', '/group-week', '/hits', '/activity', '/hit-request/hit-demo-8', '/edit-profile', '/invite', '/goals', '/follows'): page(to)
cmd('go to=/discuss', 5)
press('Create', 3); press('Schedule a hit.*', 7); press('One more player', 2); press('Schedule', 8); part('after scheduling')
sh('xcrun', 'simctl', 'terminate', U, 'co.courtside.app'); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(30)
cmd('go to=/hit-request/hit-demo-8', 6); press('Edit this hit', 6); press('Close', 4)
cmd('go to=/discuss', 5); cmd('tour', 6)
press('Next tip', .5); say('practice, landing B', '', burst('f', 3, .4)); part('after practice')
press('Next tip', 5); press('Next tip', 5); press('Next tip|Got it', 6)
say('first page by itself', '', burst('d', 2, 1.5)); press('Create', 3); press('Schedule a hit.*', 7); press('Schedule', 8); press('Ask .*', 4); press('See my hit', 6)
part('dark'); cmd('theme name=night', 1)
for to in ('/discuss', '/', '/profile'): page(to, back=False)
part('the end'); alive = not app_dead(); ok &= alive
say(f"finished {'RIGHT' if ok else 'WRONG'}", f'app still running: {alive}\n' + '\n'.join(log()[-30:]))
raise SystemExit(0 if ok else 1)
