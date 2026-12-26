#!/usr/bin/env bash
# Source from the ios directory in either native preflight or simulator test.
peer="$(mktemp -d)"
javac -d "$peer" ../android/app/src/main/java/com/bambulab/p1screen/ChamberWire.java Tests/PeerFixture.java
shared=$(node --input-type=module -e "import {sharedKey} from '../tools/g7-share.mjs'; console.log(sharedKey('a'.repeat(64),'https://loopback.invalid','TEST00000000001','TEST1234').toString('base64'))")
java -cp "$peer" com.bambulab.p1screen.PeerFixture Tests/chamber-fixture.json "$shared" > "$peer/fixture.log" &
peer_pid=$!
node Tests/RelayFixture.mjs > "$peer/relay.log" &
ws_pid=$!
trap 'cat "$peer/fixture.log" "$peer/relay.log"; kill "$ws_pid" "$peer_pid" 2>/dev/null || true' EXIT
for i in {1..30}; do if grep -q 'Peer ready' "$peer/fixture.log" && grep -q 'Simulator relay ready' "$peer/relay.log"; then break; fi; sleep 1; done
grep -q 'Simulator relay ready' "$peer/relay.log"
grep -q 'Peer ready' "$peer/fixture.log"
kill -0 "$peer_pid"
