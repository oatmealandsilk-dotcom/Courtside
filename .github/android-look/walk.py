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
