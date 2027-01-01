# Standalone G7 camera and chamber relay

The [iPhone and G7 guide](../docs/iOS-G7.zh.md) covers personal setup. This branch leaves the Android console, its signing identity, and chamber control on the G7. The companion package is `com.wolf359.lcarsrelay`. It makes outbound connections to the Worker. An optional team gateway also accepts authorized connections on the configured Tailscale interface. Neither the relay nor the Worker exports the console's web server.

## Transport

| Route on the HTTPS origin | Bearer role | Response |
| --- | --- | --- |
| `GET /v1/status` | `VIEW_TOKEN` | `{"service":"lcars-camera-v1","publisher":true}` when the G7 is connected. Does not wake the camera |
| `GET /v1/frame.jpg` | `VIEW_TOKEN` | `200 image/jpeg`, `204` if waiting or duplicate, `503` if offline |
| `GET /v1/publish` with WebSocket upgrade | `PUBLISH_TOKEN` | A single TLS WebSocket. A new publisher replaces the previous one |
| `GET /v1/control` with WebSocket upgrade | `VIEW_TOKEN` | One authenticated chamber transaction per connection. The Worker relays opaque challenge and AES-GCM frames between iPhone and G7 |
| `GET /v1/team` with WebSocket upgrade | `TEAM_TOKEN` | Optional team-only channel to the restricted G7 gateway. Requires a provisioned team role and a compatible publisher. |

Publishers from 1.1.2 onward negotiate the `X-LCARS-Heartbeat: ping-v1` header. Each sends a text ping every 20 seconds and reconnects after 55 seconds without a pong. The Worker automatically answers without waking the camera. The status response adds `heartbeatAgeMs` for these clients, initially `null`. Requests expire a publisher after 75 seconds of silence. Older publishers retain the original protocol.

The publisher and viewer use distinct keys, each made of 32 random bytes represented by 64 lowercase hex digits. The optional team route requires a third independent key. See the [team provisioning guide](../team/README.md#automatic-failover). Upload a binary JPEG only after receiving the text message `watch`. Renewals are at least three seconds apart. The request lease is 12 seconds. The object holds only the latest frame in memory for at most 5 seconds, up to 4 MiB. The viewer uses `X-Last-Frame` with the last `X-Frame-Id` UUID and checks `X-Frame-Age` in milliseconds. No query parameter authentication, redirects, proxy routes, HTML viewer or recording. TLS terminates at Cloudflare.

The chamber route is not a general proxy. Each viewer WebSocket may request one G7 challenge and send one encrypted request. Messages carry a 16-byte request id, are size-bounded, and are forwarded only to the connected publisher. The Android relay then opens `127.0.0.1:8891` on the same phone and passes the existing AES-GCM chamber protocol through unchanged. Cloudflare never receives the chamber key or plaintext action.

## Shared chamber and job progress

The G7 is the only thermostat and schedule owner. To provision same-printer access on a trusted development G7, follow the [one-time procedure](../docs/iOS-G7.zh.md#同步仓温). The viewer must also demonstrate possession of the printer credential. The native client obtains the matching device record from the signed-in account. All writes include the revision returned by the last authenticated snapshot and use that same route once. Read failures may fall back between the LAN and the relay.

The read-only progress operation returns the G7's current printer job identity, phase, percent, layer counts, remaining minutes and sample age. Invalid or stale samples are rejected. The optional iOS 26 continued-processing task is bound to one explicitly selected job. Losing this task cannot change the heater state. Neither a failed request nor a cancelled viewer should disconnect an independent camera viewer.

## Build and test

Use Node.js 24 LTS. From `relay/worker` the following commands use disposable local fixtures. No Cloudflare account, public deployment, printer or camera is required.

```sh
npm ci --no-audit --no-fund
npm test
npm run check
```

A real deployment is a separate operator action. `npm run deploy` uses the official Wrangler CLI, stores deployment metadata in the current user's `.lcars-camera` folder, and generates separate `g7.json` and `iphone.json` files. Store them like passwords. `npm run verify` only checks the status route. `npm run rotate` requires typing `ROTATE` and replaces both keys and the object channel. Do not use a shared workstation or check any generated credentials into Git.

The Android build uses the repository's Gradle wrapper and an independent Gradle root. Install JDK 21 and Android SDK 36, set `JAVA_HOME` and `ANDROID_HOME`, then run from the repository root. On Windows use `android\gradlew.bat`. Use your own key to sign the resulting APK after alignment.

```sh
./android/gradlew -p relay/android :app:assembleRelease :app:lintRelease
```

The JVM tests use only a temporary certificate for loopback. They check the exact printer authentication header, fragmented input, bounded JPEG parsing, and certificate mismatch rejection. The optional loopback test runs the same OkHttp release as the G7 against a local HTTPS instance of the Worker with disposable credentials. From the repository root on Windows with Git for Windows and JDK 21 installed, after the builds above, run the following in PowerShell.

```powershell
$work = Join-Path ([IO.Path]::GetTempPath()) ("lcars-test-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $work | Out-Null
$java = Join-Path $env:JAVA_HOME 'bin'
$cache = Join-Path $env:USERPROFILE '.gradle/caches/modules-2/files-2.1'
$deps = Get-ChildItem -LiteralPath "$cache/com.squareup.okhttp3/okhttp/4.12.0","$cache/com.squareup.okio/okio-jvm/3.6.0","$cache/org.jetbrains.kotlin/kotlin-stdlib/2.2.10" -Recurse -Filter '*.jar'
$cp = "$work;" + (($deps | Select-Object -ExpandProperty FullName) -join ';')
& 'C:\Program Files\Git\usr\bin\openssl.exe' req -newkey rsa:2048 -x509 -nodes -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' -days 1 -keyout "$work/server.key" -out "$work/server.crt"
& "$java/javac.exe" -encoding UTF-8 -proc:none -cp "$cp" -d "$work" relay/android/app/src/main/java/com/wolf359/lcarsrelay/Camera.java relay/android/app/src/main/java/com/wolf359/lcarsrelay/ControlLink.java relay/android/Tests/CameraTest.java relay/android/Tests/ControlLinkTest.java relay/android/Tests/RelayLoopback.java
& "$java/java.exe" -cp "$cp" com.wolf359.lcarsrelay.CameraTest "$work/server.crt"
node relay/worker/loopback.mjs "$work/server.crt" "$work/server.key" "$java/java.exe" "$cp"
```

The generated test directory contains a short-lived, local-only fixture key. Discard it after the test. Keep all signing material outside this repository.

## iPhone

The [macOS workflow](../.github/workflows/ios-standalone.yml) installs the application dependencies and runs `ios/package.sh` followed by the unsigned device-binary checks and `ios/test-simulator.sh`. A local Mac can do the same from the repository root.

```sh
npm ci --no-audit --no-fund
LCARS_IOS=1 LEGACY=0 TAG_NAME=V1.0.3-iOS npm run build:web
bash ios/package.sh
bash ios/test-simulator.sh
```

`ios/Tests/verify.py` takes the workflow's ZIP and an empty output directory. `ios/Tests/transport.mjs` takes an extracted `Payload/LCARS.app/Web` directory and an output directory. Set `PLAYWRIGHT_PATH` to a local playwright-core installation and `BROWSER_CHANNEL` to your installed Chrome or Edge channel. This test denies outbound browser requests and drives an in-memory printer with synthetic MQTT acknowledgements.
