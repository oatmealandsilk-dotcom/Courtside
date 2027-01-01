# The walk itself (run.py reads it): sign in to the demo, every page by its link, then what Android does its own way.
NOTES = ('Skip.*', 'Not now', 'Maybe later', 'Got it', 'Close.*')
tap('Log in', pause=3); step('log in page', ['Enter'])
tap('Enter', pause=7); step('after Enter')
for t in NOTES: tap(t, wait=1, must=False)
step('the app', ['Discover', 'Profile'])
for t in ('Community', 'Coaching|Coaches', 'Profile', 'Discover'): tap(t, pause=3); step('tab ' + t)
PAGES = """messages messages/new notifications settings theme search map find-hit free-times hit-request/new
compose?mode=post compose?mode=session log-session start-session edit-profile permissions health find-contacts groups group-form
share-app user/u-sam post/p-dev-photo comments?id=p-dev-photo share-card?id=p-dev-photo wrapped tournaments
ai-coach shop help about goals city-board workouts tips account privacy-center hits-near open-to-hit players-near day-one""".split()
for p in PAGES:
    go(p); time.sleep(20 if p == 'map' else 0); step(p, no=['Unmatched', 'not found', 'Something went wrong'], wait=1)
    if p in ('messages/new', 'search', 'group-form'): back()   # the keyboard first
    back()
step('back out of every page', ['Profile'])
# Swiping a post's photos moves the photos, never the page: back and forth, eight times, on a post with three. One flick on a
# slow emulator proves nothing either way, so it counts. (The demo has no such post in Discover or Community.)
def photo_at():
    for w in words():
        m = re.fullmatch(r'Photo (\d) of 3', w)
        if m: return int(m[1])
go('post/p-demo-carousel', pause=6); right = 0; tale = []
for i in range(8):
    was = photo_at(); ahead = was in (1, None) or (was == 2 and i % 4 == 1)
    swipe(.8 if ahead else .2, .4, .2 if ahead else .8, .4, s=.3, p=2)
    now = photo_at(); right += now == (was or 1) + (1 if ahead else -1); tale.append(f'{was}>{now}')
print('photo swipes:', right, 'of 8', tale, flush=True)
if right < 7: bad.append(f'photo swipes {right} of 8')
step(f'photos swiped {right} of 8', [r'Photo \d of 3'], wait=3); back()
# And the page's own swipe still goes from Posts to Discussions.
go('messages'); back(); tap('Discover', pause=4); swipe(.85, .55, .15, .55, s=.3, p=3); step('swiped to Discussions', ['threads$'], wait=4)
