# The walk itself (run.py reads it). First look: sign in to the demo, then every page by its link.
go('sign-in'); step('log in page')
tap('Enter', must=False, pause=6); step('after Enter')
for t in ('Skip.*', 'Not now', 'Maybe later', 'Close.*', 'Got it'): tap(t, wait=1.5, must=False)
step('the app')
PAGES = '''discuss coaches profile messages messages/new notifications settings theme search map find-hit free-times hit-request/new
compose?mode=post compose?mode=session log-session start-session edit-profile permissions health find-contacts groups group-form
share-app user/u-sam post/p-dev-photo comments?id=p-dev-photo likes?id=p-dev-photo share-card?id=p-dev-photo wrapped tournaments
ai-coach shop help about goals city-board workouts tips account privacy-center hits-near open-to-hit players-near day-one'''.split()
for p in PAGES:
    go(p); step(p, no=['Unmatched', 'not found'], wait=2)
go(''); step('home again')
