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
def fresh(what):
    part(what); sh('xcrun', 'simctl', 'terminate', U, 'co.courtside.app'); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(25); cmd('mapvis v=none', 2)
def down(t): return f'- scrollUntilVisible:\n    element: "{t}"\n    direction: DOWN\n    timeout: 30000\n    centerElement: true\n'
# The app splits a command at & and =, so a page's own are written out.
def go(page, wait=6): cmd('go to=' + quote(page), wait)
SCORE, ME, HER = 'Score, your games first.*', 'Alex.* your photo', 'Mira.* their photo'
LOG = '/log-session?nudged=1&hand=1'
class Miss(Exception): pass
def ask(how, t, v=None, limit=90):
    """Through the app's own code, tried again until it is there. Starting a finger takes minutes on a busy Mac."""
    end_ = time.time() + limit
    while True:
        m = len(log()); cmd(f'{how} t={quote(t)}' + (f'&v={quote(v)}' if v else ''), 1.2)
        for _ in range(40):
            got = [l for l in log()[m:] if f'[{how}]' in l]
            if got: break
            time.sleep(0.5)
        if got and 'NOT FOUND' not in got[-1]: trail.append(got[-1].split(' ', 1)[1]); return time.sleep(1.5)
        if time.time() > end_: raise Miss(f'{how} {t}: {got[-1:] or "no answer"}')
def part2(name, steps):
    """Steps are (how, words[, value]), ('pic',), ('wait', s)."""
    global ok, trail
    trail, names, wrong = [], [], ''
    try:
        for s in steps:
            if s[0] == 'pic': time.sleep(1.5); k = f'{name[:3]}{len(names)}'.replace(' ', '_'); shot(k); names.append(k)
            elif s[0] == 'wait': time.sleep(s[1])
            else: ask(*s)
    except Miss as e: wrong = str(e); ok = False; shot('miss'); names.append('miss')
    say(f"{name} {'WRONG' if wrong else 'RIGHT'}", wrong + ' || ' + ' | '.join(trail), names[:4])
    for j in range(4, len(names), 4): say(f'{name}, more pictures', '', names[j:j + 4])
P, S, T, PIC = (lambda t: ('press', t)), (lambda t: ('see', t)), (lambda v: ('type', SCORE, v)), ('pic',)
SLIDE = S('Slide the photo.*')
if os.environ['WHICH'] == 'h2h-one':
    go(LOG)
    part2('hand match', [P('Match'), T('6-4 7-5'), P('Mira Okafor'), P('Save'), S('You won 6.4 7.5'), ('wait', 3), PIC,
        P(ME), S('Photo 1 of 2.*'), PIC, P('Photo 1 of 2.*'), SLIDE, PIC, P(HER), P('Photo 2 of 2.*'), SLIDE, PIC, P(HER), S('Take my photo off'), PIC])
    fresh('no score'); go(LOG)
    part2('no score', [P('Match'), P('Mira Okafor'), P('Save'), S('What was the score.*'), PIC, P('Add the score'), T('6-4 7-5'), PIC, P('Save'), S('You won 6.4 7.5'), ('wait', 3), PIC])
    ask('press', ME); ask('press', 'Photo 1 of 2.*')
    flow('a real finger slides the photo', see('Slide the photo.*') + drag(38, 40, 8, 40, 500) + gone('Slide the photo.*'))
    end()
go('/hit-sheet?hit=hit-demo-6&step=ask')
part2('doubles hit', [P('Yes, we played'), P('Continue'), S('How was it.*'), T('6-1 6-2'), P('Dev.*'), PIC, P('Next'), S('You two won.*'), ('wait', 3), PIC,
    P(ME), S('One photo of you and Dev.*'), PIC, P('One photo of you and Dev.*'), P('Photo 2 of 2.*'), SLIDE, PIC, P('Continue'), S('Post session'), PIC])
go('/user/u-dev', 8); part2('partner page', [S('You and Dev.*'), PIC])
go('/head-to-head?with=u-mira', 8); part2('from a player', [S('You lead.*'), PIC])
end()
