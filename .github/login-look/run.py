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
if T.startswith('fh'):
    flow('Find a hit from the + button', tap('Create') + tap('Find a hit') + see(FRONT)); time.sleep(3); say('Find a hit', '', burst('a', 1))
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
    cmd('go to=/discuss', 6); part('the bigger map'); say('Community', '', burst('ma', 1)); flow('the map opens in full', at(20, 43) + gone('Coaching')); time.sleep(4); say('the full map', '', burst('mb', 1))
    flow('the back arrow leaves the full map', at(8, 10) + see('Coaching')); time.sleep(2); say('Community again', '', burst('mc', 1))
    flow('the Up to hit pill', at(84, 22)); time.sleep(3); say('Up to hit', '', burst('md', 1))
    part('a chat'); cmd('go to=/messages', 5); flow('a chat is opened', tap('Open conversation with June.*') + see('View profile')); flow('swiped right, the chat closes', drag(40, 30, 92, 30, 260) + gone('View profile'))
elif T.startswith('vd'):
    part('videos')
    cmd('go to=/user/u-june', 4); cmd('go to=/', 5); cmd('feed', 8); say('it plays in the post', '', burst('a', 2, 1.5))
    flow('up a little', drag(50, 70, 50, 52, 900)); say('the buttons', '', burst('b', 1))
    flow('a tap on the video', at(50, 45)); say('sound changed', '', burst('c', 2, 1)); flow('another tap', at(50, 45)); say('sound back', '', burst('d', 2, 1))
    flow('two quick taps', '- doubleTapOn:\n    point: "50%,45%"\n'); say('liked', '', burst('e', 1))
    press('Watch full screen', 4); say('full screen', '', burst('f', 2, 1)); flow('a tap pauses', at(50, 50)); say('paused', '', burst('g', 2, 1)); flow('a tap plays', at(50, 50))
    flow('swiped to the photo', drag(75, 50, 15, 50, 250) + see('2 of 3')); say('the photo', '', burst('h', 1)); flow('and back', drag(20, 50, 85, 50, 250) + see('1 of 3'))
    flow('closed with the cross', tap('Close') + SHUT); say('it carries on', '', burst('i', 2, 1)); press('Watch full screen', 4); flow('pulled down closes it', drag(50, 40, 50, 88, 250) + SHUT); say('it carries on again', '', burst('j', 2, 1))
    part('a clip alone'); flow('down to the clip', drag(50, 75, 50, 20, 600) + drag(50, 75, 50, 40, 600)); say('the clip in the feed', '', burst('k', 1)); flow('it opens', at(50, 55)); time.sleep(5); say('the clip full screen', '', burst('l', 1))
    during('a hold on the left', '- longPressOn:\n    point: "12%,50%"\n', 'm'); during('a hold on the right', '- longPressOn:\n    point: "86%,45%"\n', 'n'); during('a hold in the middle', '- longPressOn:\n    point: "50%,50%"\n', 'o')
    flow('a swipe from the edge leaves', '- swipe:\n    start: 1%, 50%\n    end: 92%, 50%\n    duration: 300\n' + SHUT); say('after leaving', '', burst('p', 1))
    part('a wide photo'); cmd('go to=/user/u-nadia', 8); flow('down to the photos', drag(50, 75, 50, 45)); say('their posts', '', burst('q', 1)); flow('the first post', at(17, 60)); time.sleep(4); say('their post', '', burst('r', 1)); flow('the photo opens', at(50, 45)); time.sleep(3); say('the wide photo full screen', '', burst('s', 1))
else:
    part('finding things'); cmd('go to=/help', 6); flow('a question opens', tap('How do I connect my watch.*') + see('Watch and health')); say('the answer', '', burst('g', 1)); flow('its button', tap('Watch and health')); time.sleep(3); say('where it leads', '', burst('h', 1))
    cmd('go to=/settings', 6); flow('Settings search', tap('Search settings') + '- inputText: "tips"\n'); time.sleep(2); say('tips searched', '', burst('i', 1))
    cmd('go to=/user/u-june', 6); flow('the three dots', tap('More options.*|More.*')); time.sleep(2); say('their menu', '', burst('j', 1)); flow('Ask to hit', tap('Ask.*to hit')); time.sleep(4); say('the hit form', '', burst('k', 1))
    cmd('go to=/discuss', 5)
    flow('Community search finds dark mode', tap('Search players, courts or places') + '- inputText: "dark mode"\n' + see('Theme.*')); say('dark mode searched', '', burst('e', 1)); flow('Theme opens', '- hideKeyboard\n', False); flow('Theme tapped', tap('Theme.*')); time.sleep(3); say('the Theme page', '', burst('f', 1))
    part('log a session'); cmd('go to=/new-session', 5); flow('Log one yourself', tap('Log one yourself') + see('Save.*')); time.sleep(3); say('opens at its top, Save at the foot', '', burst('lg', 1))
    flow('a score typed', '- tapOn:\n    text: ".*([Ss]core|[Nn]ote|went well).*"\n    index: 0\n'); time.sleep(2); say('Save over the keyboard', '', burst('lh', 1))
    part('my court'); cmd('go to=/profile', 5); cmd('go to=/profile-details', 9); say('my court', '', burst('ca', 1)); flow('scrolled', drag(50, 75, 50, 30)); say('further', '', burst('cb', 1))
    flow('Log a session', '- scrollUntilVisible:\n    element: "Log a session"\n    direction: DOWN\n    timeout: 30000\n' + tap('Log a session')); time.sleep(4); say('Log a session opens at its top', '', burst('cc', 1))
    part('a friend'); cmd('go to=/onboarding', 6); press('No one invited me', 4); press('Continue', 4); press('Continue', 6)
    for _ in range(6):
        m = len(log()); cmd('press t=' + quote('A friend'), 3)
        if 'NOT FOUND' not in ' '.join(log()[m:]): break
        shot('fr'); cmd('press t=' + quote('Casual. I can rally and play sets|4–9 years|Continue'), 5)
    say('A friend', '', burst('fa', 1)); flow('a whole username', tap('Which friend') + '- inputText: "samhits"\n' + see('.*Sam Ortiz.*')); time.sleep(2); say('the box over the keyboard', '', burst('fb', 1))
    flow('one tap adds them', tap('Pick Sam Ortiz.*|Add') + see('.*picked.*|Invited by.*')); say('picked', '', burst('fc', 1)); flow('Finish', tap('Finish')); time.sleep(4); say('after Finish', '', burst('fd', 1))
end()
