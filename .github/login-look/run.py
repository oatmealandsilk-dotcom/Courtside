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
    body = {'name': f"both-{os.environ.get('TAG','')}{os.environ['WHICH']}: {title}", 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral',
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
def swipe(name, at, seen, y=45):
    """A real finger swipe to the right, from `at` percent across, then what must be on screen."""
    flow(name, f'- swipe:\n    start: {at}%, {y}%\n    end: 92%, {y}%\n    duration: 260\n' + see(seen, 9000))
def end():
    part('the end'); alive = not app_dead()
    say(f"finished {'RIGHT' if ok and alive else 'WRONG'}", f'app still running: {alive}\n' + '\n'.join(log()[-30:]))
    raise SystemExit(0 if ok and alive else 1)
time.sleep(30); cmd('mapvis v=none', 2)
def drag(x1, y1, x2, y2, ms=400): return f'- swipe:\n    start: {x1}%, {y1}%\n    end: {x2}%, {y2}%\n    duration: {ms}\n'
gone = lambda t, ms=9000: f'- extendedWaitUntil:\n    notVisible: "{t}"\n    timeout: {ms}\n'
FRONT, WHOS = 'Join a hit near you', 'See who.s playing'
# footlog
def foot(name): say(name, '\n'.join(l for l in log() if '[foot]' in l)[-1800:], burst('ft', 1))
flow('Send my link', tap('Send my link')); shot('s0'); time.sleep(12); shot('s1'); time.sleep(20); shot('s2'); say('the share sheet', '\n'.join(l for l in log() if '[foot]' in l)[-900:], ['s0', 's1', 's2'])
flow('closed without sending', '- runFlow:\n    when:\n      visible: "Close|close"\n    commands:\n      - tapOn: "Close|close"\n' + see('Invite two friends.*')); foot('after closing')
flow('Send my link again', tap('Send my link')); time.sleep(8); shot('s3'); flow('Copy', tap('Copy')); time.sleep(3); foot('after Copy'); say('the sheet before Copy', '', ['s3']); flow('one more to go', see('One more to go'))
flow('the invite page, Skip for now', tap('Skip for now') + gone('Send my link')); time.sleep(3)
cmd('go to=/onboarding', 6); flow('a group code typed', tap('Who invited you|Code or @username') + '- inputText: "k7q2m"\n' + see('.*Silver Lake sunrise.*')); time.sleep(3)
flow('Continue', tap('Continue') + see('You.re in with.*|Pick your court.*', 7000)); foot('after the first tap')
flow('Continue again', '- runFlow:\n    when:\n      visible: "No one invited me"\n    commands:\n      - tapOn: "Continue"\n' + see('You.re in with.*|Pick your court.*', 7000)); foot('after the second tap')
cmd('go to=/user/u-june', 6); press('Create', 4); press('Find a hit', 7); say('Find a hit', '', burst('a', 1))
part('courts'); flow('See who is playing', see(FRONT) + tap(WHOS) + see('Next hit')); time.sleep(3); say('the first court', '', burst('b', 1))
flow('swiped left: the next hit', drag(70, 30, 20, 30, 250) + see('The hit before')); flow('swiped right: the one before, still here', drag(30, 30, 80, 30, 250) + gone('The hit before') + see('Next hit'))
flow('swiped left on the words too', drag(75, 78, 20, 78, 250) + see('The hit before')); flow('a slow swipe right from a third across', drag(33, 30, 90, 30, 700) + gone('The hit before') + see('Next hit'))
flow('the arrows', tap('Next hit') + see('The hit before') + tap('The hit before') + gone('The hit before') + see('Next hit'))
part('the edge'); flow('from the second hit, an edge swipe leaves', tap('Next hit') + see('The hit before') + drag(0, 40, 92, 40, 300) + see(FRONT)); say('after the edge swipe', '', burst('c', 1))
flow('back in', tap(WHOS) + see('Next hit')); flow('on the first hit, a swipe right from the middle', drag(40, 30, 92, 30, 260)); say('what it does', '', burst('d', 1))
cmd('go to=/hits-near', 5); flow('the filter opens', tap('Within .*Filter hits') + see('How far you.ll go|Level')); say('the filter', '', burst('e', 1))
flow('50 miles, then Show hits', tap('50 mi') + tap('Show \\d+ hits?') + see('Within 50 mi.*')); say('wider', '', burst('f', 1))
part('joining'); flow('I am in', tap('I.m in') + see('Open the chat|See the hit', 9000)); time.sleep(2); say('joined', '', burst('g', 1))
k = 0
while k < 14:
    m = len(log()); cmd('press t=' + quote('None of these|Next hit'), 2); k += 1
    if 'NOT FOUND' in ' '.join(log()[m:]): break
say('the last page', f'{k} pressed', burst('h', 1)); flow('the last page says so', see('None of those.*')); flow('swiped back from the last page', drag(30, 30, 80, 30, 250) + see('None of these'))
flow('the arrow at the top goes back', tap('Go back') + see(FRONT))
part('players'); flow('See players near you', tap('See players near you') + see('Players near you') + see('Up to hit')); say('players', '', burst('i', 1))
flow('a face opens the player', '- tapOn:\n    text: ".*open profile"\n    index: 0\n' + gone('Players near you')); time.sleep(3); say('the player', '', burst('j', 1)); flow('swiped back to the players', drag(0, 50, 92, 50, 300) + see('Players near you'))
part('dark'); cmd('go to=/theme', 6); press('Dark theme', 4); cmd('go to=/find-hit', 6); say('Find a hit in dark', '', burst('k', 1)); cmd('go to=/hits-near', 6); say('a court in dark', '', burst('l', 1)); cmd('go to=/players-near', 5); say('players in dark', '', burst('m', 1)); cmd('go to=/hit-filter', 4); say('the filter in dark', '', burst('n', 1))
end()
