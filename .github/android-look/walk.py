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
# Swiping a post's photos moves the photos, never the page or the tab: in each list that has such a post, and full screen.
def photo_y():
    """How far down a post with three photos is, once it stands well inside the page."""
    for sel in (dict(descriptionMatches=r'(?i).*photo.* 1 of 3.*'), dict(text='1/3')):
        e = d(**sel)
        if e.exists:
            x1, y1, x2, y2 = e[0].bounds(); y = (y1 + y2) / 2 / H
            if .2 < y < .8: return y
for tab in ('Discover', 'Community'):
    tap(tab, pause=4); y = None
    for _ in range(14):
        y = photo_y()
        if y: break
        swipe(.5, .7, .5, .42, s=.4, p=1)
    if not y: print('   no three-photo post seen in', tab, flush=True); continue
    swipe(.8, y, .25, y, s=.2, p=2); step('photos swiped in ' + tab, [r'2 of 3|2/3'], wait=3)
go('post/p-demo-carousel'); y = photo_y() or .45
swipe(.8, y, .25, y, s=.2, p=2); step('photos swiped on the post', [r'2 of 3|2/3'], wait=3); back()
