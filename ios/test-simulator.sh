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
peer="$(mktemp -d)"
javac -d "$peer" ../android/app/src/main/java/com/bambulab/p1screen/ChamberWire.java Tests/PeerFixture.java
shared=$(node --input-type=module -e "import {sharedKey} from '../tools/g7-share.mjs'; console.log(sharedKey('a'.repeat(64),'https://loopback.invalid','TEST00000000001','TEST1234').toString('base64'))")
java -cp "$peer" com.bambulab.p1screen.PeerFixture Tests/chamber-fixture.json "$shared" > "$peer/fixture.log" &
peer_pid=$!
node Tests/RelayFixture.mjs > "$peer/relay.log" &
ws_pid=$!
trap 'cat "$peer/fixture.log" "$peer/relay.log"; kill "$ws_pid" "$peer_pid" 2>/dev/null || true' EXIT
for i in {1..30}; do if grep -q 'Simulator relay ready' "$peer/relay.log"; then break; fi; sleep 1; done
grep -q 'Simulator relay ready' "$peer/relay.log"
kill -0 "$peer_pid"
echo "Launching smoke test"
xcrun simctl launch "$udid" "$id" -lcars-smoke
path=$(xcrun simctl get_app_container "$udid" "$id" data)
report="$path/Documents/smoke.txt"
for i in {1..115}; do if [[ -s "$report" ]]; then break; fi; sleep 1; done
mkdir -p ../dist/simulator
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
