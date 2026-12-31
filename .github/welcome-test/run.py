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

# The Groups welcome.
cmd('go to=/groups-welcome', 0.6); cmd('fwatch ms=6000', 0); names = burst('g', 4, 0.6); time.sleep(3); say('groups wall', frames('g'), names)
part('groups again')
if not ok: cmd('go to=/groups-welcome?days=g-wakefield', 5); shot('gd'); say('groups days alone', '', ['gd']); part('groups people')
flow('groups: people', see('Start my group') + tap('Start my group') + see('Who do you play with.*'))
flow('groups: days', tap('Wakefield crew.*') + tap('Next') + see('Which days will you play.*') + tap('Tuesday.*') + tap('Saturday.*'))
flow('groups: promise', tap('Next') + '- longPressOn: "Hold to promise 2 days"\n' + see('.*(next|first) week', 20000))
time.sleep(3); shot('gend'); say('groups end', '', ['gend'])

part('first day')
# The first day: the court, then a hit scheduled and a friend asked.
cmd('go to=/day-one', 1); cmd('fwatch ms=9000', 0); names = burst('d', 4, 1.4); time.sleep(4); say('first day court', frames('d'), names)
flow('first day: create', see('Who’s your next hit with.*') + tap('Create') + see('Schedule a hit') + tap('Schedule a hit.*') + see('Schedule'))
flow('first day: scheduled', tap('Schedule') + see('Who’s it with.*', 20000))
flow('first day: asked', '- tapOn:\n    text: "Ask .*"\n    index: 0\n' + see('See my hit'))
time.sleep(1); say('first day end', '', burst('e', 2, 1))

part('tutorial')
# The tutorial, with its practice tap.
cmd('go to=/discuss', 3); cmd('tour', 3); names = burst('t', 1)
flow('tutorial: practice', see('Free to play.*') + tap('Next tip') + see('That’s how friends find you.*'))
say('tutorial', '', names + burst('u', 1))
part('dark')
# Dark mode.
cmd('theme name=dark', 1); cmd('go to=/group-week', 3); names = burst('k', 1); cmd('go to=/day-one', 4); say('dark', '', names + burst('l', 1))
part('weekly promise')
cmd('theme name=light', 1); cmd('go to=/group-week', 4); shot('gw'); cmd('go to=/practice-group', 5); shot('pp'); say('week and promise', '', ['gw', 'pp'])
part('the end')
crash = sh('xcrun', 'simctl', 'spawn', U, 'launchctl', 'list').stdout
alive = 'co.courtside.app' in crash; ok &= alive
say(f"finished {'RIGHT' if ok else 'WRONG'}", f'app still running: {alive}\n' + '\n'.join(log()[-30:]))
raise SystemExit(0 if ok else 1)
