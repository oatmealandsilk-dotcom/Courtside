# Location: how it works, for App Review

Rewritten Dec 25, 2026, for version **1.0.1 (build 33 or later)**. The words to paste into App Store Connect are in
the project's files (`app-review/notes-for-apple.txt`), not here: they carry demo logins, and this repository is
public. Build 29 was rejected on Dec 4 under guideline **5.1.2(i)** because of people on the map. No one can promise a
pass: reviewers judge each build themselves.

## What this version does

| | |
|---|---|
| Who appears on the map | Only someone who tapped **Up to hit** or **I'm playing here**, each time. Nothing automatic. |
| Who sees them | Only people who follow each other. Strangers never see a pin, a position or a distance. |
| When it ends | Up to hit: 10pm, or 2 hours after a tap from 8pm on. I'm playing here: the time picked, 30 minutes to 4 hours. |
| Ending it sooner | **Turn off** (tap Up to hit again), Location off, No one, or signing out. Each ends both at once. |
| I'm done | On the court's page: ends I'm playing here only. |
| Friends' alerts | Friends may get an alert. The question before the first share says so. |
| Under 18, or no birthday | An area about 1 km wide, friends only, off until they turn it on. No I'm playing here. |
| Location permission | While Using only. The app never asks for Always and has no location background mode. |
| Kept | The current check-in, swept within 15 minutes of ending. A court visit (court, day, part of day) for 2 days. |

## Where it is on

- **Website and iPhone build 33 or later:** friends show on the map.
- **iPhone builds up to 32:** no other person is drawn on any map (`LAST_IOS_BUILD_WITHOUT_PEOPLE` in
  `src/features/players/mapPeople.ts`), until Apple approves the new build. Up to hit still puts someone on friends'
  maps on the website and newer builds, so the app's words there still say so, and Turn off is where it always was.
- **Court detection** (noticing courts by itself) is off for everyone: `COURT_DETECT_ON` in
  `src/features/places/courtDetect.ts`. Do not describe it to Apple while it is off.

## Ending both at once

The server's `check_out_of_map` and `forget_last_seen` leave a court's "I'm playing here" alone (migration 209), so the
app calls `check_out_of_court` with them. App versions from before Dec 25 do not, until they take the phone update.
