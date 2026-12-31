"""Walks sign-up's town page in a simulated iPhone. Pictures and films are kept as loose blobs, named in one check-run."""
import base64, glob, json, os, signal, subprocess, time
from urllib.parse import quote
def sh(*a, t=300, i=None):
    try: return subprocess.run(a, capture_output=True, text=True, timeout=t, input=i or '')
    except subprocess.TimeoutExpired as e: return subprocess.CompletedProcess(a, 99, str(e.stdout or ''), 'timed out')
os.environ['SIMCTL_CHILD_TZ'] = 'America/New_York'; A = 'co.courtside.app'; R = os.environ['GITHUB_REPOSITORY']; W = os.environ['WHICH']; t0 = time.time(); made = []; notes = []
def keep(name, path):
    r = sh('gh', 'api', f'repos/{R}/git/blobs', '--input', '-', '--jq', '.sha', i=json.dumps({'encoding': 'base64', 'content': base64.b64encode(open(path, 'rb').read()).decode()}))
    made.append(f'{name} {r.stdout.strip() or r.stderr[-200:]}'); print(made[-1], flush=True)
def say(title, end=False):
    body = {'name': f'town-{W}: {title}', 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral', 'output': {'title': title, 'summary': '\n'.join(notes)[-30000:] or '-', 'text': '\n'.join(made)}}
    print(title, sh('gh', 'api', f'repos/{R}/check-runs', '--input', '-', i=json.dumps(body)).stderr[-300:], flush=True)
def note(x): notes.append(f'{time.time() - t0:.0f}s {x}'); print(notes[-1], flush=True)
def shot(name):
    sh('xcrun', 'simctl', 'io', U, 'screenshot', f'/tmp/{name}.png', t=90)
    sh('sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '60', '--resampleWidth', '590', f'/tmp/{name}.png', '--out', f'/tmp/{name}.jpg'); keep(name + '.jpg', f'/tmp/{name}.jpg')
class film:
    def __init__(s, name): s.n = name
    def __enter__(s): s.p = subprocess.Popen(['xcrun', 'simctl', 'io', U, 'recordVideo', '--codec=h264', '--force', f'/tmp/{s.n}.mp4'], stderr=subprocess.DEVNULL); time.sleep(2.5)
    def __exit__(s, *a):
        s.p.send_signal(signal.SIGINT)
        try: s.p.wait(60); keep(s.n + '.mp4', f'/tmp/{s.n}.mp4')
        except Exception as e: note(f'film {s.n}: {e}')
def log():
    try: return open(D + '/sim-log.txt').read().splitlines()
    except FileNotFoundError: return []
def cmd(c, wait=1.0):
    with open(D + '/sim-cmd.txt', 'a') as f: f.write(c + '\n')
    time.sleep(wait)
def press(t, wait=3):
    m = len(log()); cmd('press t=' + quote(t), wait); note(f"press {t}: " + ' | '.join(l for l in log()[m:] if '[press]' in l))
def flow(name, steps):
    open('/tmp/f.yaml', 'w').write(f'appId: {A}\n---\n' + steps)
    r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=300); note(f"{name}: {'RIGHT' if r.returncode == 0 else 'WRONG ' + (r.stdout + r.stderr)[-1200:]}")
def frames(since): note('\n'.join(l for l in log()[since:] if '[map]' in l or '[fwatch]' in l)[-6000:])
def to_town(tag, real=False):
    global D
    sh('xcrun', 'simctl', 'launch', U, A); D = sh('xcrun', 'simctl', 'get_app_container', U, A, 'data').stdout.strip() + '/Documents'; os.makedirs(D, exist_ok=True)
    m = len(log()); s = time.time()
    while len(log()) == m and time.time() - s < 400: time.sleep(2)
    time.sleep(25 if real else 12); cmd('mapvis v=none', 2); cmd('go to=/onboarding', 5); press('No one invited me', 3); press('Continue', 3)
    if real:
        flow('name typed with the keyboard', '- tapOn: "Name"\n- eraseText: 40\n- inputText: "Robert"\n'); shot(tag + '-name-keys')
        ink = lambda m: note(' | '.join(l.split(' ', 1)[1] for l in log()[m:] if '[ink]' in l))
        go = '- tapOn: "Continue"\n- extendedWaitUntil:\n    visible: "Use my location"\n    timeout: 5000\n'
        with film(tag + '-name-to-town'): m = len(log()); flow('Continue with the keyboard up', go); ink(m)
        for i in range(5):
            press('Back', 3); m = len(log()); flow(f'again {i}', '- tapOn: "Name"\n' + go); ink(m)
        if any('[press] pressed Back' in l for l in log()[-3:]) or 'WRONG' in notes[-2]: press('Continue', 6)
    else: press('Continue', 7)
    shot(tag + '-ask')
U = sh('xcrun', 'simctl', 'create', 'Town', os.environ['PHONE']).stdout.strip(); note(f"phone {os.environ['PHONE']} {U}")
sh('xcrun', 'simctl', 'boot', U); sh('xcrun', 'simctl', 'bootstatus', U, '-b', t=480)
sh('defaults', 'write', 'com.apple.iphonesimulator', 'ConnectHardwareKeyboard', '-bool', 'false')
sh('xcrun', 'simctl', 'install', U, glob.glob('built/*.app')[0]); sh('xcrun', 'simctl', 'privacy', U, 'grant', 'location', A); sh('xcrun', 'simctl', 'location', U, 'set', '35.7821,-78.6402')
try:
    to_town('a', real=True); say('the page opens')
    m = len(log())
    with film('zoom'): cmd('fwatch ms=11000', 0); press('Use my location', 13)
    frames(m); shot('b-town'); say('the ride')
    m = len(log())
    with film('place'): press('[^,]+, [0-9]+ courts?[.] Show on the map', 4)
    frames(m); shot('c-place'); say('a place')
    typed = lambda w: cmd('type to=Town&t=' + quote(w), 3)
    press('Change your town', 3); shot('d-typing'); typed('Ralei'); shot('e-list'); press('Use Raleigh, NC', 6); shot('f-picked')
    m = len(log()); press('Change your town', 3); typed('Austin'); press('Use Austin, TX', 9); frames(m); shot('g-austin')
    press('Change your town', 2); typed('Bosto'); press('Done', 9); shot('g1-done'); say('typing and picking')
    press('Change your town', 3)
    flow('swiped back from the typing', '- swipe:\n    start: 1%, 45%\n    end: 85%, 45%\n'); time.sleep(3); shot('g2-swiped')
    press('Continue', 4); shot('h-next'); press('Back', 6); shot('i-back'); say('on and back')
    sh('xcrun', 'simctl', 'terminate', U, A); sh('xcrun', 'simctl', 'privacy', U, 'revoke', 'location', A)
    to_town('j'); press('Use my location', 4); shot('k-denied')
    cmd('theme name=night', 2); shot('l-dark')
except Exception as e: note(f'STOPPED {e!r}')
note('running still: ' + str(A in sh('xcrun', 'simctl', 'spawn', U, 'launchctl', 'list', t=120).stdout)); note('\n'.join(log()[-25:])); say('finished')
