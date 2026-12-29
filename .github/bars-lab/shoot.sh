#!/bin/bash
# Pages opened in the simulated iPhone's own Safari, one picture each. $1: the phone, $2: the iOS runtime id, $3: a name.
set -uo pipefail
mkdir -p out
within() { local s=$1; shift; perl -e 'alarm shift; exec @ARGV' "$s" "$@" < /dev/null; }
u=$(xcrun simctl create "bars-$3" "$1" "$2") || exit 0
xcrun simctl boot "$u"; within 420 xcrun simctl bootstatus "$u" -b >/dev/null 2>&1; echo "$3 booted $(date +%T)"
within 30 xcrun simctl ui "$u" appearance dark
within 60 xcrun simctl openurl "$u" "http://localhost:8123/lab.html?m=base"; sleep 45
while read -r name url wait; do
  within 60 xcrun simctl openurl "$u" "$url"; sleep "${wait:-6}"
  within 90 xcrun simctl io "$u" screenshot "out/$3-$name.png" >/dev/null 2>&1; echo "$3 $name $(date +%T)"
done < .github/bars-lab/pages
xcrun simctl shutdown "$u"
