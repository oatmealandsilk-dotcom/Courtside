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
    body = {'name': f"contacts-{os.environ.get('TAG','')}{os.environ['WHICH']}: {title}", 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral',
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

def words():
    """Every label on screen, for when a button isn't called what was expected."""
    r = sh('maestro', '--udid', U, 'hierarchy', t=120).stdout
    import re
    return ' | '.join(dict.fromkeys(x for x in re.findall(r'"(?:accessibilityText|text|title|label)"\s*:\s*"([^"]+)"', r) if x.strip()))[:3000]
def peek(name): shot('k_' + name); say('look: ' + name, words(), ['k_' + name])
SPOT = 'Open spot. Invite a player'
def sheet():
    cmd('go to=/hit-request/new', 8)
    flow('the empty spot opens the list', tap(SPOT) + see('Look in my contacts'))
def reopen():
    sh('xcrun', 'simctl', 'terminate', U, 'co.courtside.app'); sh('xcrun', 'simctl', 'privacy', U, 'reset', 'contacts', 'co.courtside.app')
    time.sleep(3); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(30); cmd('mapvis v=none', 2)
if os.environ['WHICH'] == 'all':
    sheet(); flow('the row brings Apple’s question', tap('Look in my contacts')); peek('apple1')
    flow('Continue', tap('Continue|Allow|OK')); time.sleep(2); peek('apple2')
    flow('share everyone', '- tapOn:\n    text: "(Share All|Allow Full).*"\n    optional: true\n' + see('Check my contacts'))
    flow('check', tap('Check my contacts') + see('Not on CourtSide yet')); peek('found')
    flow('tick the player, invite another', tap('Invite Theo Park, .*') + tap('Invite John Appleseed by text') + see('Done . 2 added')); part('back')
    flow('back slides to the list', tap('Back to invite players') + see('Invite players')); part('again')
    flow('take the player out', tap('Take Theo Park out') + tap('Done . 1 added') + see('Schedule and invite John')); peek('sheet')
    flow('schedule', tap('Schedule and invite John')); say('the text opens', '', burst('m', 4, 1.2)); peek('messages')
    sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(4); peek('back in the app')
    reopen(); sheet(); flow('asked again', tap('Look in my contacts')); flow('no', tap('Don.t Allow') + see('CourtSide can.t see your contacts')); peek('refused')
    flow('back to the list', tap('Back to invite players') + see('Invite players'))
    end()
sheet(); flow('the row brings Apple’s question', tap('Look in my contacts')); flow('Continue', tap('Continue|Allow|OK')); time.sleep(2); peek('apple2')
flow('only some', tap('Select Contacts.*')); time.sleep(3); peek('picker')
flow('two people', tap('John Appleseed.*') + tap('Anna Haro.*')); peek('picked')
flow('done', tap('Continue|Done|Select.*|Add.*|.*Selected.*')); time.sleep(3); peek('after picker')
flow('allow them', '- tapOn:\n    text: "Allow.*"\n    optional: true\n' + see('Check my contacts'))
flow('check', tap('Check my contacts') + see('You shared 2 contacts')); peek('found')
flow('add more', tap('You shared 2 contacts.*')); time.sleep(4); peek('more picker')
flow('one more', tap('Kate Bell.*')); flow('done again', tap('Done|Continue|Add.*|Select.*')); time.sleep(4); peek('after more')
flow('invite two', tap('Invite John Appleseed by text') + tap('Invite Anna Haro by text') + tap('Done . 2 added') + see('Schedule and invite 2'))
flow('schedule', tap('Schedule and invite 2') + see('Now send your texts, one tap each.')); peek('texts')
flow('first text', tap('Text John')); time.sleep(4); peek('messages')
sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app'); time.sleep(4)
flow('done', tap('Done') + gone('Now send your texts, one tap each.')); peek('end')
end()
