#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export LCARS_SIMULATOR_TEST=1
bash bootstrap.sh
xcrun simctl list runtimes
echo 'Compile WKWebView harness for the simulator'
xcodebuild -project LCARS.xcodeproj -scheme LCARS -configuration Debug \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath "$PWD/Derived" \
  ONLY_ACTIVE_ARCH=NO ARCHS="$(uname -m)" CODE_SIGNING_ALLOWED=YES build -quiet
echo 'Boot the most recent available simulator'
udid=$(python3 Tests/boot.py)
echo "Using simulator $udid"
app="$PWD/Derived/Build/Products/Debug-iphonesimulator/LCARS.app"
id=com.wolf359.p1slcars
xcrun simctl install "$udid" "$app"
source Tests/start-peer.sh
echo "Launching smoke test"
xcrun simctl launch "$udid" "$id" -lcars-smoke
path=$(xcrun simctl get_app_container "$udid" "$id" data)
report="$path/Documents/smoke.txt"
for i in {1..230}; do if [[ -s "$report" ]]; then break; fi; sleep 1; done
mkdir -p ../dist/simulator
for diag in "$path"/Documents/*-failure.txt; do
  if [[ -s "$diag" ]]; then echo "$(basename "$diag")"; cat "$diag"; echo; fi
done
for name in home chamber connection login activity-running activity-pause activity-offline; do
  if [[ -s "$path/Documents/$name.png" ]]; then cp "$path/Documents/$name.png" ../dist/simulator/; fi
done
if [[ ! -s "$report" ]]; then
  xcrun simctl io "$udid" screenshot ../dist/simulator/unresponsive.png
  xcrun simctl spawn "$udid" log show --last 75s --predicate 'process == "LCARS"' --style compact | tail -40 || true
  echo 'No WKWebView test result'; exit 1
fi
cp "$report" ../dist/simulator/
cat "$report"; echo
grep -q '^PASS' "$report"
grep -q '^Authenticated same-printer session' "$peer/fixture.log"
grep -q '^Authenticated native progress' "$peer/fixture.log"
grep -q '^Authenticated simulator fan change' "$peer/fixture.log"
for image in home chamber connection login activity-running activity-pause activity-offline; do test -s "../dist/simulator/$image.png"; done

# The process and session storage are disposable. Only an allowlisted station
# and the authenticated peer should survive, never the previous command.
echo 'Exercise a separate cold launch'
sleep 3
xcrun simctl terminate "$udid" "$id"
mv "$report" "$peer/first-launch.txt"
xcrun simctl launch "$udid" "$id" -lcars-smoke
for i in {1..130}; do if [[ -s "$report" ]]; then break; fi; sleep 1; done
test -s "$report"
cp "$report" ../dist/simulator/reopen.txt
cat "$report"; echo
grep -q '^PASS cold launch' "$report"
test "$(grep -c 'Authenticated simulator fan change' "$peer/fixture.log")" -eq 1
