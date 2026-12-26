#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export LCARS_SIMULATOR_TEST=1
bash bootstrap.sh
xcrun simctl list runtimes
udid=$(xcrun simctl list devices available -j | python3 -c '
import json,sys,re
devices=json.load(sys.stdin)["devices"]
rows=[(int(m.group(1)), int(m.group(2)), x["name"], x["udid"])
      for k,v in devices.items() if (m:=re.search(r"iOS-(\d+)-(\d+)",k)) and int(m.group(1))>=18
      for x in v if x["name"].startswith("iPhone") and x["isAvailable"]]
print(sorted(rows, key=lambda x:(-x[0],-x[1],"Pro" not in x[2],x[2]))[0][-1])')
echo "Using simulator $udid"
xcrun simctl boot "$udid" || true
xcodebuild -project LCARS.xcodeproj -scheme LCARS -configuration Debug \
  -destination "platform=iOS Simulator,id=$udid" -derivedDataPath "$PWD/Derived" \
  ONLY_ACTIVE_ARCH=YES build -quiet
xcrun simctl bootstatus "$udid" -b
app="$PWD/Derived/Build/Products/Debug-iphonesimulator/LCARS.app"
id=com.wolf359.p1slcars
xcrun simctl install "$udid" "$app"
peer="$(mktemp -d)"
javac -d "$peer" ../android/app/src/main/java/com/bambulab/p1screen/ChamberWire.java Tests/PeerFixture.java
shared=$(node --input-type=module -e "import {sharedKey} from '../tools/g7-share.mjs'; console.log(sharedKey('a'.repeat(64),'https://loopback.invalid','TEST00000000001','TEST1234').toString('base64'))")
java -cp "$peer" com.bambulab.p1screen.PeerFixture Tests/chamber-fixture.json "$shared" > "$peer/fixture.log" &
peer_pid=$!
node Tests/RelayFixture.mjs &
ws_pid=$!
trap 'kill "$ws_pid" "$peer_pid" 2>/dev/null || true' EXIT
xcrun simctl launch "$udid" "$id" -lcars-smoke
path=$(xcrun simctl get_app_container "$udid" "$id" data)
report="$path/Documents/smoke.txt"
for i in {1..55}; do if [[ -s "$report" ]]; then break; fi; sleep 1; done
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
