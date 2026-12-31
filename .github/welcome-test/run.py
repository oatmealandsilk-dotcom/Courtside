"""Walks the first day, the Groups welcome, the group's week and the tutorial in a simulated iPhone. Each result is a check-run with small pictures."""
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
    body = {'name': f'welcome-test: {title}', 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral',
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
time.sleep(30); cmd('mapvis v=none', 2); shot('start'); say('opened', '\n'.join(log()[-15:]), ['start'])

part('first day')
# The first day: the court, then a hit scheduled and a friend asked.
cmd('go to=/day-one', 1); cmd('fwatch ms=9000', 0); names = burst('d', 4, 1.4); time.sleep(4); say('first day court', frames('d'), names)
flow('first day: create', see('Who’s your next hit with.*') + tap('Create') + see('Schedule a hit') + tap('Schedule a hit.*') + see('Schedule'))
good = flow('first day: scheduled', tap('Schedule') + see('Who’s it with.*', 20000))
if not good: flow('first day: scheduled, tapped low', '- tapOn:\n    point: "50%,92%"\n' + see('Who’s it with.*', 30000)); say('log', '\n'.join(log()[-40:]))
flow('first day: asked', '- tapOn:\n    text: "Ask .*"\n    index: 0\n' + see('See my hit'))
time.sleep(1); say('first day end', '', burst('e', 2, 1))

part('tutorial')
# The tutorial, with its practice tap.
cmd('go to=/discuss', 3); cmd('tour', 4); names = burst('t', 1)
open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n- tapOn:\n    point: "7%,80%"\n')
L0 = len(log()); cmd('fwatch ms=60000', 0); mp = subprocess.Popen(['maestro', '--udid', U, 'test', '/tmp/f.yaml'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
k = 0
while mp.poll() is None and k < 150: shot(f'z{k}'); k += 1
sizes = [os.path.getsize(f'/tmp/z{i}.png') for i in range(k)]
# The frames where the picture changes most are the jump.
moved = sorted(range(1, k), key=lambda i: -abs(sizes[i] - sizes[i - 1]))[:6]; first = min(moved) if moved else 0
say('landing on the map', f'{k} pictures, from {first}\n' + '\n'.join(log()[L0:])[-3000:], [f'z{i}' for i in range(max(0, first - 1), min(k, first + 4))]); names += burst('u', 1)
cmd('tour do=next', 2.5); names += burst('v', 1); say('tutorial', '', names)
part('dark')
# Dark mode.
cmd('theme name=night', 1); cmd('go to=/groups-welcome', 6); names = burst('k', 1); cmd('go to=/discuss', 2); cmd('go to=/group-week', 24); say('dark', '', names + burst('l', 1))
part('the end')
crash = sh('xcrun', 'simctl', 'spawn', U, 'launchctl', 'list').stdout
alive = 'co.courtside.app' in crash; ok &= alive
say(f"finished {'RIGHT' if ok else 'WRONG'}", f'app still running: {alive}\n' + '\n'.join(log()[-30:]))
raise SystemExit(0 if ok else 1)
