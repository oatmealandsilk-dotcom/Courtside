"""Walks the tutorial and the first login in a simulated iPhone. Each result is a check-run with small pictures."""
import base64, glob, json, os, subprocess, time
import signal
def sh(*a, t=300, i=None):
    """A command that is really over at its limit, its children too (a hung simctl kept the pipe open)."""
    p = subprocess.Popen(a, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, start_new_session=True)
    try: o, e = p.communicate(i or '', timeout=t); return subprocess.CompletedProcess(a, p.returncode, o, e)
    except subprocess.TimeoutExpired:
        try: os.killpg(p.pid, signal.SIGKILL)
        except OSError: pass
        print('TIMED OUT', a[:5], flush=True); return subprocess.CompletedProcess(a, 99, '', 'timed out')
t0 = time.time(); ok = True; n = 0
def shot(name):
    sh('xcrun', 'simctl', 'io', U, 'screenshot', f'/tmp/{name}.png', t=90)
def say(title, msg, names=()):
    """Up to four pictures in one row."""
    text = ''
    if names:
        js = []
        for k in names:
            sh('sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '50', '--resampleWidth', '330', f'/tmp/{k}.png', '--out', f'/tmp/{k}.jpg')
            try: js.append(base64.b64encode(open(f'/tmp/{k}.jpg', 'rb').read()).decode())
            except OSError: pass
        text = '|'.join(js)
    body = {'name': f"search-{os.environ['WHICH']}: {title}", 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral',
            'output': {'title': title, 'summary': f'{time.time() - t0:.0f}s {msg}'[:20000], 'text': text[:65000]}}
    r = sh('gh', 'api', f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs", '--input', '-', i=json.dumps(body))
    print(title, msg[:1500], len(text), r.stderr[-200:], flush=True)
# A mouse click on the Simulator's own window: to the app it is a finger. (Maestro's driver never starts on a slow Mac.)
open('/tmp/click.swift', 'w').write("""
import CoreGraphics
import Foundation
let a = CommandLine.arguments
let fx = Double(a[1])!, fy = Double(a[2])!, aspect = Double(a[3])!
let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as! [[String: Any]]
var best = CGRect.zero
for w in all where (w[kCGWindowOwnerName as String] as? String) == "Simulator" {
  let b = CGRect(dictionaryRepresentation: w[kCGWindowBounds as String] as! CFDictionary)!
  if b.height > 200 && b.width * b.height > best.width * best.height { best = b }
}
print("window", best)
if best == .zero { exit(2) }
let h = best.width * aspect
let p = CGPoint(x: best.minX + best.width * fx, y: best.maxY - h * (1 - fy))
print("point", p)
for (t, ms) in [(CGEventType.mouseMoved, 300), (.leftMouseDown, 90), (.leftMouseUp, 50)] {
  CGEvent(mouseEventSource: nil, mouseType: t, mouseCursorPosition: p, mouseButton: .left)!.post(tap: .cghidEventTap)
  usleep(UInt32(ms * 1000))
}
""")
c = sh('swiftc', '/tmp/click.swift', '-o', '/tmp/click', t=600); print('click built', c.returncode, c.stderr[-500:], flush=True)
sh('defaults', 'write', 'com.apple.iphonesimulator', 'ShowChrome', '-bool', 'false')
U = sh('xcrun', 'simctl', 'create', 'Welcome', os.environ.get('PHONE', 'iPhone 17 Pro')).stdout.strip() or sh('xcrun', 'simctl', 'create', 'Welcome', 'iPhone 16 Pro').stdout.strip()
sh('xcrun', 'simctl', 'boot', U); sh('xcrun', 'simctl', 'bootstatus', U, '-b', t=480)
sh('xcrun', 'simctl', 'location', U, 'set', '35.7796,-78.6382')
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
    r = sh('maestro', '--udid', U, 'test', '/tmp/f.yaml', t=900); good = r.returncode == 0; ok &= good; n += 1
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


open('/tmp/fr.swift', 'w').write("""
import AVFoundation
import AppKit
let a = CommandLine.arguments
let g = AVAssetImageGenerator(asset: AVURLAsset(url: URL(fileURLWithPath: a[1])))
g.requestedTimeToleranceBefore = .zero; g.requestedTimeToleranceAfter = .zero; g.maximumSize = CGSize(width: 400, height: 900)
let end = CMTimeGetSeconds(g.asset.duration); var last: Data? = nil; var k = 0; var t = 0.0
while t < end && k < 60 {
  if let c = try? g.copyCGImage(at: CMTime(seconds: t, preferredTimescale: 600), actualTime: nil), let d = NSBitmapImageRep(cgImage: c).representation(using: .png, properties: [:]) {
    if d != last { try! d.write(to: URL(fileURLWithPath: "/tmp/\\(a[2])\\(String(format: "%02d", k)).png")); print(k, t); k += 1; last = d }
  }
  t += 1.0 / 30
}
""")
c = sh('swiftc', '/tmp/fr.swift', '-o', '/tmp/fr', t=600); print('frames built', c.returncode, c.stderr[-500:], flush=True)
time.sleep(25); cmd('mapvis v=mutuals', 2); cmd('go to=/discuss', 10)
sh('open', '-a', 'Simulator', '--args', '-CurrentDeviceUDID', U); time.sleep(40)
ASPECT = '2.174'
def film(tag, act, secs=3):
    """What the phone drew while `act` happened: each frame that differs from the one before, and the picture it ends on."""
    global n
    n += 1; f = f'/tmp/v{n}.mp4'
    v = subprocess.Popen(['xcrun', 'simctl', 'io', U, 'recordVideo', '--force', f], stdout=subprocess.PIPE, stderr=subprocess.PIPE); time.sleep(4)
    m = len(log()); out = act(); time.sleep(secs); v.send_signal(signal.SIGINT)
    try: v.wait(60)
    except subprocess.TimeoutExpired: v.kill()
    r = sh('/tmp/fr', f, f'v{n}_'); ns = sorted(os.path.basename(x)[:-4] for x in glob.glob(f'/tmp/v{n}_*.png')); shot(f'e{n}')
    say(tag, f'{len(ns)} frames\n{out}\n' + '\n'.join(log()[m:])[-800:] + r.stdout[-900:] + r.stderr[-300:], [f'e{n}'])
    step = max(1, len(ns) // 12)
    if len(ns) > 2: say(tag + ', as it happens', '', ns[::step][:12])
def finger(x, y):
    sh('osascript', '-e', 'tell application "Simulator" to activate', t=60)
    return sh('/tmp/click', str(x), str(y), ASPECT).stdout
def typing(w):
    for k in range(1, len(w) + 1): cmd('type t=' + quote(w[:k]), .35)
for look in ['light', 'night']:
    if look == 'night': cmd('theme name=night', 6)
    film(f'{look}: a finger on the box opens the search', lambda: finger(.4, .165))
    film(f'{look}: park', lambda: typing('park'))
    film(f'{look}: Jjk', lambda: typing('Jjk'), 4)
    film(f'{look}: raleigh', lambda: typing('raleigh'), 4)
    film(f'{look}: a finger on Cancel', lambda: finger(.9, .165))
film('open again', lambda: finger(.4, .165)); typing('sam'); film('a finger on the first player', lambda: finger(.4, .25), 5)
cmd('back', 5); film('back: the search as it was left', lambda: None)
end()
