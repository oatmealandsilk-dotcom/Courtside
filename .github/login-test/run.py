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
    body = {'name': f"login-{os.environ['WHICH']}: {title}", 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral',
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
time.sleep(30)
for k in range(5):
    open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n' + see('Create'))
    r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=400)
    if r.returncode == 0: break
say(f'the tapping tool started, try {k + 1}: {r.returncode}', (r.stdout + r.stderr)[-600:] if r.returncode else '')
cmd('mapvis v=none', 2); shot('start'); say('opened', '\n'.join(log()[-15:]), ['start'])


HIT = 'Who’s your next hit with.*'
part('tutorial')
cmd('go to=/discuss', 4); cmd('tour', 5); cmd('tourrects', 1); shot('t0')
face = [l for l in log() if '[tour] map-lead' in l][-1:]
say('tutorial, first tip', '\n'.join(l for l in log() if '[tour]' in l), ['t0'])
try: r = json.loads(face[0].split('map-lead ')[1]); at = f"{int(r['x'] + min(34, r.get('width', r.get('w', 68)) / 2))},{int(r['y'] + 36)}"
except Exception as e: at = '7%,80%'; print('face', face, e)
flow(f'tutorial: tap your own face at {at}', f'- tapOn:\n    point: "{at}"\n    retryTapIfNoChange: false\n' + see('Just practice.*', 8000))
flow('tutorial: on to the Feed', tap('Next tip') + see('Swipe to your Feed.*'))
time.sleep(2); flow('tutorial: Share your tennis', tap('Next tip') + see('Share your tennis.*'))
time.sleep(1); flow('tutorial over, the first page opens by itself', tap('Got it') + see(HIT, 20000))
part('first page')
cmd('fwatch ms=6000', 0); names = burst('d', 4, 1.2); time.sleep(3); say('first page, the court', frames('d'), names)
flow('Not yet', tap('Not yet') + see('No hit yet.*'))
flow('Meet tennis people', tap('Meet tennis people') + see('Players (around|worth).*'))
flow('and back', tap('Back') + see('No hit yet.*') + tap('Back') + see(HIT))
flow('the + opens Create', tap('Create') + see('Schedule a hit.*'))
flow('Schedule a hit', tap('Schedule a hit.*') + see('Schedule · .*'))
flow('scheduled', tap('Schedule · .*') + see('Who’s it with.*', 20000))
flow('a friend asked', '- tapOn:\n    text: "Ask .*"\n    index: 0\n' + see('See my hit.*'))
time.sleep(1); say('the end of it', '', burst('e', 2, 1))
flow('See my hit', tap('See my hit.*') + see('Call off.*'))
part('ask a question')
cmd('go to=/discuss', 4); cmd('go to=/day-one', 5)
flow('Ask a question', tap('Not yet') + see('No hit yet.*') + tap('Ask a question') + '- waitForAnimationToEnd:\n    timeout: 3000\n- assertNotVisible: "No hit yet.*"\n')
part('dark')
cmd('theme name=night', 1); cmd('go to=/discuss', 4); cmd('go to=/day-one', 6); say('dark', '', burst('k', 1))
part('the end')
alive = not app_dead(); ok &= alive
say(f"finished {'RIGHT' if ok else 'WRONG'}", f'app still running: {alive}\n' + '\n'.join(log()[-30:]))
raise SystemExit(0 if ok else 1)
