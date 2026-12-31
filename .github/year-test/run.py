"""Walks Your year in tennis in a simulated iPhone. Each result is a check-run with small pictures."""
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
    body = {'name': f'year-test: {title}', 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral',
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

marks = lambda: [l for l in log() if '[year]' in l or '[tap]' in l]
def watch(tag, secs, lags):
    """A picture of each part, a moment after the page says it has begun."""
    got = {}; k = len(marks()); end = time.time() + secs
    while time.time() < end and len(got) < len(lags):
        new = marks()[k:]
        for l in new:
            k += 1; w = l.split('[year] ')[-1].split(' ')[0]
            if '[year]' in l and w in lags and w not in got:
                time.sleep(lags[w]); shot(tag + w); got[w] = tag + w
        time.sleep(0.1)
    return got
def check(name, good, msg, names=()):
    global ok
    ok &= good; say(f"{name} {'RIGHT' if good else 'WRONG'}", msg, names)
part('plays by itself')
cmd('go to=/discuss', 3)
k = len(marks()); cmd('fwatch ms=30000', 0); cmd('go to=/wrapped', 0)
got = watch('p', 60, {'photos0': 0.6, 'photos6': 0.8, 'photos11': 0.9, 'all': 1.4, 'liked': 1.2, 'people': 1.2, 'end': 3})
time.sleep(5)
check('plays by itself, 1', len(got) == 7, '\n'.join(marks()[k:]) + '\n' + frames('p'), [got[w] for w in ['photos0', 'photos6'] if w in got])
say('plays by itself, 2', '', [got[w] for w in ['photos11', 'all'] if w in got])
say('plays by itself, 3', '', [got[w] for w in ['liked', 'people'] if w in got])
say('plays by itself, 4', '', [got[w] for w in ['end'] if w in got])
part('taps')
# By place, and without waiting for the picture to stand still: here it never does.
at = lambda x, y: f'- tapOn:\n    point: "{x}%,{y}%"\n    waitToSettleTimeoutMs: 50\n    retryTapIfNoChange: false\n'
def taps(name, steps):
    k = len(marks()); open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n' + steps)
    r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=420); time.sleep(2)
    return marks()[k:], (r.stdout + r.stderr)[-1200:]
m, o = taps('again', '- tapOn:\n    text: "Watch again"\n    waitToSettleTimeoutMs: 50\n    retryTapIfNoChange: false\n' + at(75, 60) * 4)
check('watch again, then taps on', any('[year] photos0' in l for l in m) and sum('[tap] 1' in l for l in m) >= 1, '\n'.join(m) + '\n' + o)
time.sleep(25)
m, o = taps('back', '- tapOn:\n    text: "Watch again"\n    waitToSettleTimeoutMs: 50\n    retryTapIfNoChange: false\n' + at(75, 60) * 2 + at(8, 60))
check('a tap on the left goes back', any('[tap] -1' in l for l in m), '\n'.join(m) + '\n' + o)
time.sleep(30)
m, o = taps('hold', '- tapOn:\n    text: "Watch again"\n    waitToSettleTimeoutMs: 50\n    retryTapIfNoChange: false\n- longPressOn:\n    point: "75%,60%"\n')
check('a hold waits', any('held=true' in l for l in m) and any('held=false' in l for l in m[1:]) and not any('[tap]' in l for l in m), '\n'.join(m) + '\n' + o)
time.sleep(30)
m, o = taps('share', '- tapOn:\n    text: "Share your year"\n    retryTapIfNoChange: false\n'); time.sleep(8); shot('share'); say('share sheet', o, ['share'])
part('dark')
sh('xcrun', 'simctl', 'terminate', U, 'co.courtside.app'); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(20); cmd('mapvis v=none', 2)
cmd('theme name=night', 1); cmd('go to=/wrapped', 0); got = watch('k', 60, {'all': 1.4, 'end': 3}); say('dark', '', list(got.values()))
part('the end')
alive = not app_dead(); ok &= alive
say(f"finished {'RIGHT' if ok else 'WRONG'}", f'app still running: {alive}\n' + '\n'.join(log()[-15:]))
raise SystemExit(0 if ok else 1)
