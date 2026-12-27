#!/bin/bash
# The app's own simulator commands (src/lib/simDriver.ts) do the moving, so nothing here depends on where a button sits.
set -uo pipefail
mkdir -p out; root=$PWD
say() { echo "$(date +%T) $*"; }
within() { local s=$1; shift; perl -e 'alarm shift; exec @ARGV' "$s" "$@" < /dev/null; }
say "making the iPhone"
udid=$(xcrun simctl create "CourtSide pictures" "iPhone 17 Pro Max")
xcrun simctl boot "$udid"; within 480 xcrun simctl bootstatus "$udid" -b > out/boot.log 2>&1; say "booted: $?"
within 30 xcrun simctl ui "$udid" appearance light
within 30 xcrun simctl status_bar "$udid" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
# The demo's own town, Los Angeles (made-up players round its middle).
within 30 xcrun simctl location "$udid" set 34.0689,-118.2468
within 180 xcrun simctl install "$udid" built/*.app; say "installed: $?"
within 30 xcrun simctl privacy "$udid" grant location co.courtside.app
within 60 xcrun simctl launch "$udid" co.courtside.app > /dev/null 2>&1; say "opened: $?"
D=$(within 30 xcrun simctl get_app_container "$udid" co.courtside.app data)/Documents; mkdir -p "$D"
cmd() { echo "$1" >> "$D/sim-cmd.txt"; }
snap() { within 40 xcrun simctl io "$udid" screenshot "out/$1.png" > /dev/null 2>&1; say "$1: $?"; }
go() { cmd "go to=$(python3 -c 'import sys,urllib.parse as u;print(u.quote(sys.argv[1],safe=""))' "$1")"; }
for i in $(seq 60); do cmd noop; sleep 1; grep -q noop "$D/sim-log.txt" 2>/dev/null && break; done; say "answering after $i"
sleep 10; snap 00-open
cmd mapvis; cmd locon; sleep 2
shot() { go "$2"; sleep "${3:-6}"; snap "$1"; }
shot 01-community /discuss 14
cmd uth; sleep 8; snap 02-community-up
shot 03-map /map 14
cmd "mapchip to=following"; sleep 5; snap 04-map-following
cmd back; sleep 2
cmd "scroll y=420"; go /discuss; sleep 4; snap 05-open-hits
shot 06-feed / 7
shot 07-discussions '/?section=discussions' 6
shot 08-thread /question/q1 6; cmd back; sleep 2
shot 09-player /user/u-mira 7; cmd back; sleep 2
shot 10-profile /profile 6
shot 11-week /weekly-recap 7; cmd back; sleep 2
shot 12-health /health 6; cmd back; sleep 2
shot 13-theme /theme 6; cmd back; sleep 2
shot 14-post /post/p-mira-whoop 6; cmd back; sleep 2
shot 15-share-card '/share-session?postId=p-mira-whoop' 7; cmd back; sleep 2
shot 16-messages /messages 6; cmd back; sleep 2
shot 17-days /your-days 6; cmd back
cp "$D/sim-log.txt" out/ 2>/dev/null
say "done"
