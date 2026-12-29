"""Swipes a two-photo post on Discover and reads back what moved. Results go out as notices."""
import glob, os, re, subprocess, time
def sh(*a, t=300):
    try: return subprocess.run(a, capture_output=True, text=True, timeout=t, stdin=subprocess.DEVNULL)
    except subprocess.TimeoutExpired as e: return subprocess.CompletedProcess(a, 99, str(e.stdout or ''), 'timed out')
def note(title, msg): print(f"::notice title={title}::" + msg[-3000:].replace('%', '%25').replace('\n', '%0A'), flush=True)
t0 = time.time()
U = sh('xcrun', 'simctl', 'create', 'Swipe', 'iPhone 17 Pro').stdout.strip()
sh('xcrun', 'simctl', 'boot', U); sh('xcrun', 'simctl', 'bootstatus', U, '-b', t=480)
sh('xcrun', 'simctl', 'install', U, glob.glob('built/*.app')[0]); sh('xcrun', 'simctl', 'launch', U, 'co.courtside.app')
D = sh('xcrun', 'simctl', 'get_app_container', U, 'co.courtside.app', 'data').stdout.strip() + '/Documents'
os.makedirs(D, exist_ok=True)
def log():
    try: return open(D + '/sim-log.txt').read().splitlines()
    except FileNotFoundError: return []
def cmd(c, wait=1.5):
    with open(D + '/sim-cmd.txt', 'a') as f: f.write(c + '\n')
    time.sleep(wait)
def box():
    cmd('where'); b = [l for l in log() if '[t] box' in l]
    return list(map(int, b[-1].split('box ')[1].split())) if b else None
time.sleep(20); b = None
for n in range(8):
    cmd('go to=/', 4); b = box()
    if b: break
if not b: note('setup FAILED', '\n'.join(log()[-40:])); raise SystemExit(1)
cmd(f'actscroll by={b[1] - 150}', 3); b = box(); x, top, w, h = b
note('setup', f'photos at {b}, {time.time() - t0:.0f}s')
y = max(top, 120) + 200; below = top + h + 40
L, R = 340, 80
# name, from, to, ms, height, what should move
S = [('quick left', L, R, 150, y, 'photo 2'), ('quick right', R, L, 150, y, 'photo 1'), ('slow left', L, R, 900, y, 'photo 2'), ('slow right', R, L, 900, y, 'photo 1'),
     ('flick left', L, 200, 80, y, 'photo 2'), ('left past the last', L, R, 200, y, ''), ('right', R, L, 250, y, 'photo 1'), ('right past the first', R, L, 200, y, ''),
     ('below the photos, the page turns', L, R, 200, below, 'section discussions')]
bad = 0
def go(steps):
    open('/tmp/f.yaml', 'w').write('appId: co.courtside.app\n---\n' + ''.join(f'- swipe:\n    start: "{a},{yy}"\n    end: "{z},{yy}"\n    duration: {ms}\n' for _, a, z, ms, yy, _ in steps))
    return sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=240)
for s in S:
    n = len(log()); r = go([s]); time.sleep(2)
    got = [l.split('[t] ')[1] for l in log()[n:] if '[t] ' in l]; ok = r.returncode == 0 and got == ([s[5]] if s[5] else [])
    bad += not ok
    note(('ok: ' if ok else 'WRONG: ') + s[0], f"wanted {s[5] or 'nothing to turn'}, got {got or 'nothing turned'} ({time.time() - t0:.0f}s)" + ('' if r.returncode == 0 else '\n' + (r.stdout + r.stderr)[-800:]))
    if any(g.startswith(('section', 'tab')) for g in got): cmd('go to=/', 2); cmd('dsection to=posts', 2)
note('done', f'{bad} wrong of {len(S)}, {time.time() - t0:.0f}s'); raise SystemExit(1 if bad else 0)
