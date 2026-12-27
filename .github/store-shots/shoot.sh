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
within 30 xcrun simctl status_bar "$udid" override --time 9:41 --batteryState discharging --batteryLevel 100 --cellularBars 4 --wifiBars 3
# The middle of the town the demo is moved to (EXPO_PUBLIC_SIM_TOWN in store-shots.yml).
within 30 xcrun simctl location "$udid" set 33.7490,-84.3880
within 180 xcrun simctl install "$udid" built/*.app; say "installed: $?"
within 30 xcrun simctl privacy "$udid" grant location co.courtside.app
within 60 xcrun simctl launch "$udid" co.courtside.app > /dev/null 2>&1; say "opened: $?"
D=$(within 30 xcrun simctl get_app_container "$udid" co.courtside.app data)/Documents; mkdir -p "$D"
cmd() { echo "$1" >> "$D/sim-cmd.txt"; }
snap() { within 40 xcrun simctl io "$udid" screenshot "out/$1.png" > /dev/null 2>&1; say "$1: $?"; }
go() { cmd "go to=$(python3 -c 'import sys,urllib.parse as u;print(u.quote(sys.argv[1],safe=""))' "$1")"; }
for i in $(seq 60); do cmd noop; sleep 1; grep -q noop "$D/sim-log.txt" 2>/dev/null && break; done; say "answering after $i"
sleep 10
# mapvis: the demo player has said yes to friends on the map. The town map first, before Up to hit moves it to one street.
cmd mapvis; cmd locon; sleep 2
shot() { go "$2"; sleep "${3:-6}"; snap "$1"; }
back() { cmd back; sleep 2; }
shot 01-community /discuss 14
shot 02-map /map 14
cmd "mapchip to=following"; sleep 5; snap 03-map-following
cmd "mapchip to=hits"; sleep 5; snap 04-map-hits
back
shot 05-map-friend '/map?user=u-omar' 12; back
shot 06-hit /hits/hit-demo-1 8; back
go /discuss; sleep 3; cmd "scroll y=430"; sleep 4; snap 07-open-hits; cmd "scroll y=0"; sleep 2
shot 08-feed / 7
shot 09-discussions '/?section=discussions' 6
shot 10-player /user/u-mira 7; back
shot 11-profile /profile 6
shot 12-week /weekly-recap 7; back
shot 13-health /health 6; back
shot 14-share-card '/share-session?post=p2' 9; back
shot 15-share-photo '/share-session?post=p-demo-whoop' 9; back
shot 16-messages /messages 6; back
cmd "theme name=us-open"; sleep 3; shot 17-new-york /profile 5
cmd "theme name=roland-garros"; sleep 3; shot 18-paris /profile 5
cmd "theme name=clean"; sleep 3
go /discuss; sleep 5; cmd uth; sleep 9; snap 19-up-to-hit
cp "$D/sim-log.txt" out/ 2>/dev/null
say "done"
