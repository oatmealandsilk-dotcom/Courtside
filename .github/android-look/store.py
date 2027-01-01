# The pictures for the Google Play page (run.py reads it, Android 16 only): the pages as they are, at the 9:16 shape Google
# asks for, under a tidy status bar (9:41, full battery). Each goes into the run's log as text, big and lossless:
# store/google-play/screenshots/from-log.py takes them out and make.js adds the words.
demo = lambda *a: shell('am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', *a)
def tidy():
    demo('enter'); demo('clock', '-e', 'hhmm', '0941'); demo('battery', '-e', 'level', '100', '-e', 'plugged', 'false')
    demo('network', '-e', 'wifi', 'show', '-e', 'level', '4', '-e', 'fully', 'true'); demo('network', '-e', 'mobile', 'hide')
    demo('notifications', '-e', 'visible', 'false')
def shot(name):
    tidy(); time.sleep(1); b = io.BytesIO(); pic = d.screenshot().convert('RGB'); pic.save(b, 'WEBP', lossless=True)
    text = base64.b64encode(b.getvalue()).decode(); print(f'SHOT {name} {pic.size} {len(text)}', flush=True)
    for i in range(0, len(text), 8000): print(f'SHOT-PART {name} {text[i:i+8000]}', flush=True)
    step('store ' + name)
shell('settings', 'put', 'global', 'sysui_demo_allowed', '1')
# A Saturday morning in the demo's own town, so no page explains a time difference.
adb('root'); time.sleep(4); adb('wait-for-device'); shell('settings', 'put', 'global', 'auto_time', '0'); shell('settings', 'put', 'global', 'auto_time_zone', '0')
shell('cmd', 'alarm', 'set-timezone', 'America/Los_Angeles'); shell('date', '@1799516460'); print('the phone says', shell('date').strip(), flush=True); d = u2.connect()
shell('am', 'force-stop', APP); shell('wm', 'size', '1440x2560'); shell('wm', 'density', '560'); time.sleep(5)
W, H = 1440, 2560; launch(); time.sleep(12); enter()
for t in NOTES: tap(t, wait=1, must=False)
for name, page, wait in (('map', 'map', 30), ('open-hit', 'hits-near', 6), ('schedule', 'hit-request/new', 6), ('messages', 'messages', 5),
                         ('players', 'players-near', 6), ('head-to-head', 'user/u-mira', 7), ('week', 'weekly-recap', 7)):
    go(page); time.sleep(wait); shot(name); back()
tap('Discover', pause=3); tap('Discussions', pause=5); shot('discussions')
go('theme'); swipe(.5, .8, .5, .3); tap('New York', pause=4); back(); tap('Profile', pause=5); shot('new-york')
shell('wm', 'size', 'reset'); shell('wm', 'density', 'reset'); demo('exit'); time.sleep(3)
