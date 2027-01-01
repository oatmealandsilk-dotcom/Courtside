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
if os.environ['WHICH'] == 'up-name':
    HARD, WHO = 'Pick your court.*', 'Who invited you.*'
    def left(name): flow(name, '- swipe:\n    start: 75%, 45%\n    end: 20%, 45%\n    duration: 260\n' + see(HARD))
    cmd('go to=/onboarding', 6); press('No one invited me', 4); press('Continue', 4)
    swipe('name: the very first swipe goes back', 40, HARD); left('Hard swiped left gives Clay'); swipe('Clay swiped right gives Hard', 40, HARD); left('left again gives Clay')
    press('Continue', 4); swipe('name: first swipe after swiping courts', 40, HARD)
    swipe('Clay to Hard once more', 40, HARD); swipe('Hard swiped right goes back', 40, WHO); press('No one invited me', 4)
    flow('Grass tapped by finger', tap('Grass')); swipe('Grass from the edge goes back', 1, WHO); press('No one invited me', 4)
    flow('Continue tapped by finger', tap('Continue') + see('What’s your name.*')); press('Continue', 7)
    flow('the map dragged stays', '- swipe:\n    start: 40%, 60%\n    end: 75%, 60%\n    duration: 400\n' + see('Where do you play.*')); swipe('town from the edge goes back', 1, 'What’s your name.*')
    end()
if os.environ['WHICH'] == 'up-share':
    cmd('go to=/profile', 7); flow('the row opens the sheet', tap('Share CourtSide.*') + see('Copy your link'))
    flow('Send your link opens the share menu', tap('Send your link') + see('Reminders|More|Copy', 40000)); shot('m0'); time.sleep(20); shot('m1'); say('the share menu', '', ['m0', 'm1'])
    part('names'); sh('xcrun', 'simctl', 'terminate', U, 'co.courtside.app'); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(45); cmd('mapvis v=none', 2)
    flow('+ is tapped first thing after opening', tap('Create') + see('Schedule a hit')); press('Close', 3)
    cmd('go to=/onboarding', 6); press('No one invited me', 4); press('Continue', 4)
    flow('an email typed as a name', tap('Name|Your name') + '- eraseText: 40\n- inputText: "jo@example.com"\n'); say('it says why', '', burst('e', 1))
    flow('a real name', '- eraseText: 40\n- inputText: "Jo Reed"\n'); press('Continue', 5); say('on to the town', '', burst('g', 1))
    cmd('go to=/player/u-sam', 6); say('a player', '', burst('h', 1))
    end()
def at(x, y): return f'- tapOn:\n    point: "{x}%,{y}%"\n'
import threading
SHUT = see('Your groups.*')
def during(name, steps, pre, gap=0.35):
    t = threading.Thread(target=lambda: flow(name, steps)); t.start(); k = 0
    while t.is_alive() and k < 60: shot(f'{pre}{k:02d}'); k += 1; time.sleep(gap)
    t.join(); say(name + ', as it happens', '', [f'{pre}{x:02d}' for x in range(max(0, k - 14), k)])
FRONT, WHOS = 'Join a hit near you', 'See who.s playing'
T = os.environ['TAG']
def tries(name, t, want, most=4):
    """The same finger tap until the page answers, and how many it took."""
    for k in range(1, most + 1):
        if flow(f'{name}, tap {k}', tap(t) + see(want, 6000)): break
def fresh():
    sh('xcrun', 'simctl', 'terminate', U, 'co.courtside.app'); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(45); cmd('mapvis v=none', 2)
def to_friend():
    press('No one invited me', 4); press('Continue', 4); press('Continue', 6)
    for _ in range(6):
        m = len(log()); cmd('press t=' + quote('A friend'), 3)
        if 'NOT FOUND' not in ' '.join(log()[m:]): break
        cmd('press t=' + quote('Casual. I can rally and play sets|4–9 years|Continue'), 5)
def shown(t): return '- scrollUntilVisible:\n    element: "' + t + '"\n    direction: DOWN\n    timeout: 30000\n    centerElement: true\n'
cmd('go to=/discuss', 6); flow('down to the open hits', '- scrollUntilVisible:\n    element: "I.m in"\n    direction: DOWN\n    timeout: 60000\n    speed: 30\n'); time.sleep(2); say('the cards', '', burst('a', 1))
flow('a little further', drag(50, 75, 50, 45, 700)); say('more cards', '', burst('b', 1)); flow('further', drag(50, 75, 50, 35, 700)); say('even more', '', burst('c', 1))
flow('back up', drag(50, 40, 50, 70, 700)); tries('I am in', 'I.m in', 'Chat|You.re in.*'); time.sleep(2); say('joined', '', burst('d', 1))
tries('Chat', 'You.re in. Open the hit.s chat', 'Message.*'); time.sleep(2); say('the chat', '', burst('e', 1))
fresh(); cmd('go to=/discuss', 6); flow('down again', '- scrollUntilVisible:\n    element: "I.m in"\n    direction: DOWN\n    timeout: 60000\n    speed: 30\n'); flow('a face', '- tapOn:\n    text: "Open .*profile|.*.s profile"\n    index: 0\n'); time.sleep(3); say('the player', '', burst('f', 1))
cmd('go to=/theme', 5); flow('Night', tap('Night.*')); time.sleep(2); fresh(); cmd('go to=/discuss', 6); flow('down at night', '- scrollUntilVisible:\n    element: "I.m in"\n    direction: DOWN\n    timeout: 60000\n    speed: 30\n'); time.sleep(2); say('the cards at night', '', burst('g', 1))
fresh(); cmd('go to=/hits-near', 6); flow('the filter opens', tap('Within .*Filter hits') + see('Filter hits')); time.sleep(4)
flow('50 mi, after a wait', tap('50 mi.*')); time.sleep(2); say('50 picked', '', burst('h', 1)); flow('Show hits', tap('Show .* hits?') + see('Within 50 mi.*')); say('the pill', '', burst('i', 1))
fresh(); cmd('go to=/', 5); cmd('feed', 8); flow('down to the clip', drag(50, 75, 50, 20, 600)); time.sleep(2); say('the clip', '', burst('j', 1)); flow('a tap on it', at(40, 40)); time.sleep(5); say('the clip full screen', '', burst('k', 1)); flow('a swipe from the edge leaves it', drag(0, 50, 92, 50, 300)); time.sleep(2); say('after leaving', '', burst('l', 1))
end()
