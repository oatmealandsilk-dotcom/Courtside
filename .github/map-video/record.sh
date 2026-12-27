#!/bin/bash
# Everything here writes into out/, which is sealed before it is uploaded. Only which step it is on reaches the public log.
set -uo pipefail
mkdir -p out
root=$PWD/kit/.github/map-video
say() { echo "$(date +%T) $*"; }
# within SECONDS command…: gives up on a command that hangs.
within() { local s=$1; shift; perl -e 'alarm shift; exec @ARGV' "$s" "$@" < /dev/null; }

# The two logins, one a line: each is hidden from the log on its own too.
n=0; for name in A_EMAIL A_PASSWORD B_EMAIL B_PASSWORD; do n=$((n+1))
  v=$(printf '%s\n' "${DEMO_LOGINS:-}" | tr -d '\r' | grep -v '^[[:space:]]*$' | sed -n "${n}p" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
  if [ -n "$v" ]; then echo "::add-mask::$v"; export "MAESTRO_$name=$v"; say "$name: there"; else say "$name: missing"; fi
done

say "making the iPhone"
udid=$(xcrun simctl create "CourtSide video" "iPhone 17 Pro Max"); export udid
xcrun simctl boot "$udid"
within 420 xcrun simctl bootstatus "$udid" -b > out/boot.log 2>&1; say "booted: $?"
within 30 xcrun simctl ui "$udid" appearance light
within 30 xcrun simctl status_bar "$udid" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
# A public court: Central Park Tennis Center.
within 30 xcrun simctl location "$udid" set 40.78962,-73.96166
within 120 xcrun simctl install "$udid" built/*.app; say "installed: $?"
cd out
within 60 xcrun simctl launch "$udid" co.courtside.app > launch.log 2>&1; say "opened: $?"
sleep 12; within 30 xcrun simctl io "$udid" screenshot 00-first.png > /dev/null 2>&1; say "pictured: $?"
flow() { local f=$1 s=${2:-300}; shift; [ $# -gt 0 ] && shift; within "$s" maestro --device "$udid" test --debug-output "dbg-$f" --flatten-debug-output "$@" "$root/$f.yaml" > "$f.log" 2>&1; local r=$?; say "$f: $r"; return $r; }
tree() { within 120 maestro --device "$udid" hierarchy > "$1.json" 2>&1; within 30 xcrun simctl io "$udid" screenshot "$1.png" > /dev/null 2>&1; say "$1 kept"; }
flow look 420 || true; tree 01-after-look
say "done"
