"""Swipes a two-photo post on Discover and says, after each swipe, what is on screen. Results go out as notices."""
import json, re, subprocess, time, glob, os
def sh(*a, t=300):
    try: return subprocess.run(a, capture_output=True, text=True, timeout=t)
    except subprocess.TimeoutExpired: return subprocess.CompletedProcess(a, 99, '', 'timed out')
U = sh('xcrun','simctl','create','Swipe','iPhone 17 Pro').stdout.strip()
sh('xcrun','simctl','boot',U); sh('xcrun','simctl','bootstatus',U,'-b', t=480)
sh('xcrun','simctl','install',U, glob.glob('built/*.app')[0]); sh('xcrun','simctl','launch',U,'co.courtside.app'); time.sleep(15)
t0 = time.time()
def note(title, msg): print(f"::notice title={title}::" + msg[-3000:].replace('%','%25').replace('\n','%0A'), flush=True)
def flow(steps):
    open('/tmp/f.yaml','w').write('appId: co.courtside.app\n---\n' + steps)
    r = sh('maestro','--udid',U,'test','/tmp/f.yaml')
    return r.returncode == 0, r.stdout + r.stderr
def screen():
    """Every spoken label with its box, from what is on screen."""
    r = sh('maestro','--udid',U,'hierarchy'); s = r.stdout; out = []
    try: root = json.loads(s[s.index('{'):])
    except Exception: return [('unreadable: ' + (s + r.stderr)[-300:], 0, 0, 0, 0)]
    def walk(n):
        a = n.get('attributes', {}); w = a.get('accessibilityText') or a.get('text') or ''; b = re.findall(r'-?\d+', a.get('bounds', ''))
        if w and len(b) == 4:
            x1, y1, x2, y2 = map(int, b)
            if x2 > 0 and x1 < 402 and y2 > 0 and y1 < 874 and x2 > x1: out.append((w, x1, y1, x2, y2))
        for c in n.get('children', []): walk(c)
    walk(root); return out
def dots():
    d = [e for e in screen() if re.match(r'Photo \d of \d', e[0])]
    return d
ok, log = flow('- tapOn: "Discover"\n- scrollUntilVisible:\n    element: "Photo 1 of .*"\n    direction: DOWN\n    speed: 30\n    timeout: 90000\n    centerElement: true\n')
d = dots()
if not d: note('setup FAILED', log[-1200:] + str([e[0][:40] for e in screen()][:40])); raise SystemExit(1)
label, x1, y1, x2, y2 = d[0]; y = y1 - 150
note('setup', f'{label} at {d[0][1:]}, swiping at y {y}, {time.time()-t0:.0f}s')
fails = 0
def swipe(name, a, b, ms, want, at=None):
    """want: the photo to be on show after, or None for the page to have turned (no dots on screen)."""
    global fails
    yy = at if at is not None else y
    ok, log = flow(f'- swipe:\n    start: "{a},{yy}"\n    end: "{b},{yy}"\n    duration: {ms}\n'); time.sleep(1.5)
    s = screen(); now = [e[0] for e in s if re.match(r'Photo \d of \d', e[0])]
    good = ok and (now[:1] == [want] if want else not now); fails += not good
    note(f"{'ok' if good else 'WRONG'}: {name}", f"wanted {want or 'the page to turn'}, got {now or 'no photo post'} ({time.time()-t0:.0f}s)" + ('' if good else '\n' + ' | '.join(e[0][:30] for e in s[:45]) + ('' if ok else log[-500:])))
    return good
P1, P2 = label, label.replace('1 of', '2 of')
L, R = 340, 80
steps = [('quick left', L, R, 150, P2), ('quick right', R, L, 150, P1), ('slow left', L, R, 900, P2), ('slow right', R, L, 900, P1),
         ('flick left', L, 200, 80, P2), ('left past the last', L, R, 200, P2), ('right', R, L, 250, P1), ('right past the first', R, L, 200, P1)]
for s in steps:
    if not swipe(*s) and os.environ.get('STOP') != '0' and not dots(): note('stopped', 'the page turned under the photos'); break
else:
    swipe('below the photos, the page still turns', L, R, 200, None, at=(y1 + y2) // 2)
note('done', f'{fails} wrong')
raise SystemExit(1 if fails else 0)
