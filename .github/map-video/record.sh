#!/bin/bash
# Everything here writes into out/, which is sealed before it is uploaded. Nothing from the app is printed to the public log.
set -uo pipefail
mkdir -p out
root=$PWD
udid=$(xcrun simctl create "CourtSide video" "iPhone 17 Pro Max")
xcrun simctl boot "$udid" && xcrun simctl bootstatus "$udid" -b > out/boot.log 2>&1
xcrun simctl ui "$udid" appearance light
xcrun simctl status_bar "$udid" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
# A public court: Central Park Tennis Center.
xcrun simctl location "$udid" set 40.78962,-73.96166
xcrun simctl install "$udid" built/*.app
for n in A_EMAIL A_PASSWORD B_EMAIL B_PASSWORD; do v="DEMO_$n"; [ -n "${!v:-}" ] && echo "DEMO_$n: set" || echo "DEMO_$n: missing"; done
cd out
maestro --device "$udid" test "$root/.github/map-video/look.yaml" > look.log 2>&1; echo "look: $?"
maestro --device "$udid" hierarchy > hierarchy.json 2>&1
xcrun simctl io "$udid" screenshot last.png > /dev/null 2>&1
xcrun simctl listapps "$udid" | grep -c co.courtside.app
