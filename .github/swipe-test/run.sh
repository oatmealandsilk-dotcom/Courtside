#!/bin/bash
# The same swipes on the fixed app, then on the app as it is on main (only this one file differs).
set -uo pipefail
mkdir -p out; root=$PWD
udid=$(xcrun simctl create "Swipe" "iPhone 17 Pro"); xcrun simctl boot "$udid"; xcrun simctl bootstatus "$udid" -b > out/boot.log 2>&1
note() { echo "::notice title=$1::$(echo "$2" | sed 's/%/%25/g' | tail -c 3500 | awk '{printf "%s%%0A",$0}')"; }
flow() { # NAME FLOW
  xcrun simctl terminate "$udid" co.courtside.app 2>/dev/null; xcrun simctl launch "$udid" co.courtside.app > /dev/null; sleep 12
  local log; log=$(cd out && maestro --udid "$udid" test "$root/kit/.github/swipe-test/$2.yaml" 2>&1); local code=$?
  xcrun simctl io "$udid" screenshot "out/$1-$2.png" > /dev/null 2>&1
  note "$1 $2: $([ $code = 0 ] && echo passed || echo FAILED)" "$(echo "$log" | grep -vE '^\s*$|^\s+at ')"
}
app=$(ls -d "$root"/built/*.app)
xcrun simctl install "$udid" "$app"
for f in fast slow ends page; do flow fixed $f; done
cd code && git show HEAD~1:src/features/activity/feedLooks/ActivitiesList.tsx > src/features/activity/feedLooks/ActivitiesList.tsx
npx expo export:embed --entry-file node_modules/expo-router/entry.js --platform ios --dev false --reset-cache --bundle-output ../out/main.jsbundle --assets-dest "$app" > ../out/bundle.log 2>&1
node_modules/hermes-compiler/hermesc/osx-bin/hermesc -emit-binary -max-diagnostic-width=80 -O -out "$app/main.jsbundle" ../out/main.jsbundle > ../out/hermes.log 2>&1 || note "old code: bundle failed" "$(tail -20 ../out/bundle.log)"
rm -f ../out/main.jsbundle; cd ..
xcrun simctl install "$udid" "$app"
for f in fast slow; do flow old $f; done
