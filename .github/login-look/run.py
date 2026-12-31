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
def swipe(name, at, seen, y=45):
    """A real finger swipe to the right, from `at` percent across, then what must be on screen."""
    flow(name, f'- swipe:\n    start: {at}%, {y}%\n    end: 92%, {y}%\n    duration: 260\n' + see(seen, 9000))
def end():
    part('the end'); alive = not app_dead()
    say(f"finished {'RIGHT' if ok and alive else 'WRONG'}", f'app still running: {alive}\n' + '\n'.join(log()[-30:]))
    raise SystemExit(0 if ok and alive else 1)
time.sleep(30); cmd('mapvis v=none', 2)
if os.environ['WHICH'] == 'up-score':
    gone = lambda t, ms=9000: f'- extendedWaitUntil:\n    notVisible: "{t}"\n    timeout: {ms}\n'
    def name_on(court, name):
        part(court); cmd('go to=/discuss', 3); cmd('go to=/onboarding', 6); press('No one invited me', 4); press(court, 3); press('Continue', 4)
        flow(f'{court}: name typed', tap('Name|Your name') + '- eraseText\n' + f'- inputText: "{name}"\n')
        press('Continue', 0); say(f'{court}: down to the scoreboard', '', burst('b', 4)); say(f'{court}: then', '', burst('c', 4)); time.sleep(3)
        flow(f'{court}: the town page', see('Where do you play.*'))
    cmd('go to=/onboarding', 6); press('No one invited me', 4)
    swipe('court: from the edge goes back', 1, 'Who invited you.*'); press('No one invited me', 4)
    swipe('court: Hard swiped right goes back', 40, 'Who invited you.*'); press('No one invited me', 4)
    press('Clay', 3); swipe('court: Clay swiped right is still the court', 40, 'Pick your court.*')
    press('Continue', 4); swipe('name goes back to the court', 40, 'Pick your court.*')
    name_on('Clay', 'Robert')
    swipe('town: swiped back from the edge is the name', 1, 'What’s your name.*'); press('Continue', 1); say('same name again: no video', '', burst('d', 3))
    flow('town again', see('Where do you play.*')); swipe('town: back once more', 1, 'What’s your name.*'); swipe('name: swiped back is the court', 40, 'Pick your court.*')
    name_on('Grass', 'Bartholomew'); name_on('Hard', 'Mia')
    part('Indoor'); cmd('go to=/discuss', 3); cmd('go to=/onboarding', 6); press('No one invited me', 4); press('Indoor.*', 3); press('Continue', 4)
    flow('Indoor: name typed', tap('Name|Your name') + '- eraseText\n- inputText: "Zoe"\n'); press('Continue', 1)
    say('Indoor: down', '', burst('b', 2)); flow('a tap goes on at once', '- tapOn:\n    point: "50%,40%"\n' + see('Where do you play.*', 4000))
    end()
def drag(x1, y1, x2, y2, ms=400): return f'- swipe:\n    start: {x1}%, {y1}%\n    end: {x2}%, {y2}%\n    duration: {ms}\n'
gone = lambda t, ms=9000: f'- extendedWaitUntil:\n    notVisible: "{t}"\n    timeout: {ms}\n'
cmd('go to=/discuss', 5); say('Community', '', burst('a', 1))
def form(): cmd('go to=/discuss', 4); cmd('go to=/hit-request/new', 6)
flow('+ then Schedule a hit, by finger', tap('Create') + tap('Schedule a hit') + see('When: .*')); part('form'); form()
flow('the form, a scroll inside it', see('When: .*') + drag(40, 80, 40, 55) + see('When: .*|Schedule') + drag(40, 60, 40, 80))
part('sheet'); flow('a small pull on the court springs back', drag(30, 24, 30, 30, 500) + see('Open spot. Invite a player'))
flow('pulled down by the court it closes', drag(30, 22, 30, 85, 300) + gone('When: .*'))
part('players'); form()
flow('up to 8 players', ''.join(tap('One more player') + see(f'{k} players needed') for k in range(2, 8)))
flow('back to 2', ''.join(tap('One fewer player') for _ in range(5)) + see('2 players needed') + tap('One fewer player') + see('1 player needed'))
flow('When: tomorrow', tap('When: .*') + tap('Tomorrow, .*') + see('When: Tomorrow.*'))
flow('the time wheel turned by finger', drag(50, 66, 50, 58, 300)); flow('When folds', tap('When: .*'))
part('where'); flow('Where', tap('Where: .*') + see('Places to play|.*Recreation Center.*')); flow('Where folds', tap('Where: .*'))
flow('Repeat', '- scrollUntilVisible:\n    element: "Repeat: .*"\n    direction: DOWN\n' + tap('Repeat: .*') + tap('Every [A-Z][a-z]+day') + see('Repeat: Every.*') + tap('Repeat: Every.*') + tap('Never') + see('Repeat: Never'))
flow('Who can join', '- scrollUntilVisible:\n    element: "Who can join: .*"\n    direction: DOWN\n' + tap('Who can join: .*') + see('Anyone. .*') + tap('Anyone. .*'))
part('invite'); flow('an empty spot, invite, Done', tap('Open spot. Invite a player') + see('People you play with') + tap('Invite Mira Okafor, .*') + tap('Done · 1 added') + see('Schedule and invite 1'))
press('Schedule and invite 1', 0.2); say('scheduled: the ball over the net', '', burst('b', 4)); time.sleep(6); say('after it', '', burst('c', 1))
part('edit'); cmd('go to=/discuss', 5); press('Edit this hit', 5)
flow('Edit: Doubles, Save', tap('Doubles') + tap('Save changes') + gone('Edit your hit'))
part('delete'); press('Edit this hit', 5)
flow('Delete hit, then Cancel', '- scrollUntilVisible:\n    element: "Delete.*hit"\n    direction: DOWN\n' + tap('Delete.*hit') + see('Delete this hit.*') + tap('Cancel') + see('Edit your hit'))
flow('Delete hit, then Delete', tap('Delete.*hit') + see('Delete this hit.*') + tap('Delete') + gone('Edit your hit'))
part('open hits'); press('See all .*open hits', 4); flow('open hits, scrolled', drag(50, 75, 50, 45)); press('I’m in.*', 5)
say('open hits after', '', burst('z', 1)); flow('scrolled on', drag(50, 75, 50, 40) + drag(50, 75, 50, 40)); flow('and the bar still takes a tap', tap('Profile.*'))
end()
