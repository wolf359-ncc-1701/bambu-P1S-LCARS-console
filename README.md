# Bambu P1S LCARS Console

[简体中文 · 安装与开发指南](README.zh.md) · [V1 releases](https://github.com/wolf359-ncc-1701/bambu-P1S-LCARS-console/releases) · [G7 setup](docs/kiosk.zh.md) · [iPhone setup](docs/iOS-G7.zh.md) · [MIT](LICENSE)

A landscape console for the Bambu Lab P1S, built on [bambulab-p1screen](https://github.com/0x5e/bambulab-p1screen). Monitor a print, inspect the camera, manage AMS and files, and review alerts from a browser or a dedicated Android screen. A G7 can also run chamber control and share one printer with an iPhone, a team app and an MCP client.

![LCARS home screen showing a simulated print](screenshot/lcars-en-home.png)

## Choose a starting point

| Goal | Component and source version | What to expect |
| --- | --- | --- |
| Run a local screen | [Web](frontend/) and [server](backend/) · V1.3.6 line | Desktop browser or container on a trusted LAN. See the [V1.3.6 upgrade notes](docs/V1.3.6.md) for the tagged release. |
| Keep a screen by the printer | [Android G7](android/) · V1.3.6-G7.4 (10323) | Device-tested camera reconnect fix, bilingual voice control, chamber history and schedules. |
| Use a personal iPhone | [iOS](ios/) · 1.0.3 | Unsigned Full and Lite builds for iOS 16.2+. Full includes widgets and Live Activities. Background tracking is scheduled by iOS. |
| Share the printer with a team | [LCARS Team](team/README.md) · Android 1.0.2 | Direct connection with automatic relay fallback. Provisioned APKs contain access grants and are private. |
| Connect from another network | [G7 relay](relay/README.md) · 1.1.6 and [Worker](relay/worker/) | G7 publishes outbound. Separate viewer, publisher and optional team roles. |
| Connect Muse or another client | [P1S LCARS MCP](mcp/README.md) · 1.0.0 | Local or AWS-hosted adapter with six tools. Test locally without a printer. |
| Explore the interactive cutaway | `preview/v2.0.x` · V2.0.0-preview.1 | Separate preview with simulated telemetry, app ID and update channel. Switch to that branch for its own guide. |

These versions identify source and tested builds. Public downloads depend on the selected release. Check the Android package ID and signing certificate before updating an installed console.

## Run the web console

Use Node.js 24 and npm at the repository root. The build runs lint, type checks and both compilers.

```sh
npm ci
npm test
npm run build
node dist/server/index.js
```

Open [localhost:8889](http://localhost:8889/) in landscape. For hot reload use `npm run dev` and open [localhost:8888](http://localhost:8888/). For the published container use `docker compose up -d` on port 8888. Keep the console on a trusted network.

To distribute a web build, run `node tools/package-server.mjs` after building. Extract `dist/assets/lcars-server.zip` and run `node server.cjs` from its directory. Keep `version.json` and `web.zip` from the same build together.

## How the components connect

```mermaid
flowchart LR
  Web[Browser] --> Server[Node server]
  Server --> Printer[P1S]
  G7[G7 console] --> Printer
  G7 --> Chamber[External chamber controller]
  Phone[iPhone] --> Cloud[Bambu Cloud]
  Cloud --> Printer
  Phone -->|Local chamber link| G7
  Phone -->|Camera and chamber| Worker[Cloudflare Worker]
  Relay[G7 relay app] -->|Outbound WebSocket| Worker
  Relay -->|Local link| G7
  Clients[Team app and MCP] -->|Tailscale| Relay
  Clients -->|Fallback| Worker
```

The G7 owns chamber targets, timers and print-end shutdown. A viewer can disconnect without cancelling those settings. A separate chamber controller is required. The two team routes converge on the same G7. If the host loses connectivity, neither route can reach it. After an unknown write result, check the current state before deciding whether to act again.

| Path | Responsibility |
| --- | --- |
| [frontend/src/lcars](frontend/src/lcars/) | Vue views, shared chamber state, team actions and voice UI |
| [backend](backend/) · [packages/printer-api](packages/printer-api/) | Node web server, transport bridges and shared printer protocol |
| [android](android/) · [ios](ios/) | G7 host, native voice and iPhone app with its extensions |
| [relay/android](relay/android/) · [relay/worker](relay/worker/) | Companion app, HTTPS camera and restricted WebSocket routes |
| [team](team/) · [mcp](mcp/) | Android team UI and native transport, Node MCP adapter |
| [simulator](simulator/) · [tools](tools/) · [docs](docs/) | Fixtures, packaging, verification and operator guides |

## Build and verify each client

Start with the root install above. Shell examples use POSIX syntax. On Windows use `.\android\gradlew.bat` and set environment variables in PowerShell.

**G7** requires JDK 21, Android SDK 36 and Build Tools 36.0.0. The first build downloads and checks the voice runtime and models. This preview uses a separate application ID. The regression test uses a local TLS peer.

```sh
LCARS_PREVIEW=1 ./android/gradlew -p android :app:assembleDebug
python android/tests/bridge/replay.py
```

The APK is in `dist/apk/debug/`. Read the [signing and verification guide](docs/operations.md) before building a release. See the [kiosk guide](docs/kiosk.zh.md), [offline phrasebook](docs/LCARS-voice-zh.html) and [voice API](docs/voice-api.md). Voice commands can operate a connected printer. Wake detection does not identify the speaker.

**iPhone** builds on macOS with Xcode 26. Follow the [iOS workflow](.github/workflows/ios-standalone.yml) for device binary checks and [signing guide](docs/iOS-G7.zh.md) for installation. Keep the Full extension when signing. Test lock-screen duration on a physical phone.

```sh
LCARS_IOS=1 LEGACY=0 TAG_NAME=V1.0.3-iOS npm run build:web
bash ios/package.sh
bash ios/test-simulator.sh
```

**Relay and Team** use the G7 Gradle wrapper with separate project roots. These commands build the unsigned relay, check the Worker locally and build the team UI. [Relay setup](relay/README.md) covers signing, deployment and verification. The [team guide](team/README.md) covers Go, the NDK, private staging and enrollment.

```sh
./android/gradlew -p relay/android :app:assembleRelease :app:lintRelease
(cd relay/worker && npm ci && npm test && npm run check)
npx --no-install vite build --config team/web/vite.config.mjs
```

**MCP** has an independent lockfile. Its offline probe checks `discover`, `status`, `track`, `camera`, `control` and `chamber` with dispatch disabled. See [Muse setup](mcp/Muse-接入.md) and [AWS deployment](docs/operations.md#deploy-the-mcp-adapter).

```sh
cd mcp
npm ci --ignore-scripts
npm test
npm run doctor
node muse-config.mjs --probe
```

## Branches and changes

- `main` is the default branch. `lcars-console` holds the V1.3.6 release line. `ios/v1.3.6-g7` is the iOS 1.0.3 baseline. `android/lcars-team-g7` integrates the newer G7, team, relay and MCP work.
- Keep `preview/v2.0.x` isolated. Its packaging, ports and update protocol differ from V1. Use separate worktrees when testing both.
- Start short-lived branches from the intended target. Keep one logical change per commit, include regression tests and open a pull request with build and device-test scope. Run the relevant [checks](docs/operations.md) before merging.
- Keep generated grants, signed builds, device captures and machine-specific deployment scripts outside version control. Tags can trigger Android releases and Docker publication. Reserve them for reviewed releases.

<details>
<summary>Voice examples and more screenshots</summary>

In the voice panel under interface settings, enable the microphone and grant recording permission. Say **Computer**, wait for the two notes, then ask **How long until the print is done?** You can also wake the console with **电脑**. The right-hand panel shows the live transcript and the result. Wake detection runs on the device. The microphone and cloud dictation are off by default.

Try **Computer, play the latest recording**, **open file named bracket** or **show the last six hours of chamber history** from any regular view. You can combine up to three compatible actions. File selection opens a preview. **Stop printing** opens a red dialog that requires a tap within 15 seconds. Touching the screen interrupts a pending voice request.

**“Computer, set the nozzle to 220 degrees” sends a real heating request.** Use “Set the bed to 60 degrees”, “Set the auxiliary fan to half”, “Switch to sport mode”, “Pause printing” or “Resume printing” from any normal view. Ask “What is the nozzle target?” to read the setting. Each printer change needs a separate wake. Motion, filament handling and stopping a print require a tap. A fault can block resume. Voice does not identify the speaker. See the [printer controls](docs/kiosk.zh.md#打印机语音控制) and [offline phrasebook](docs/LCARS-voice-zh.html).

**“Computer, set the chamber to 35 degrees” starts or adjusts HOLD** on a connected Celsius chamber controller with PTC protection. To check instead, ask “Is the chamber at 35 degrees?” Heater actions require a fresh wake and a single explicit command.

For less structured requests, the optional **Model** tab accepts a Chat Completions URL, a model ID and an API key entered in Android. It is off by default. Eligible unmatched text and the screen category can go to your chosen service. **Clear single commands stay on the phone**, including temperatures, fans, speed and resuming a normally paused print. Say the value and unit, e.g. “Set the part fan to sixty percent”. With separate consent, unclear, corrected or complex requests may send up to 12 seconds of post-wake audio to MiMo through OpenCode Go. See the [voice contract](docs/voice-api.md) and [voice guide](docs/kiosk.zh.md). The new capabilities require an updated Android app.

![Voice command asking for the remaining print time, using simulated data](./screenshot/lcars-en-voice.png)
![Simulated chamber history](./screenshot/lcars-en-history.png)
![Simulated chamber telemetry](./screenshot/lcars-en-curve.png)
![Simulated filament alert](./screenshot/lcars-en-alert.png)

</details>

<details>
<summary>Hardware and protocol references</summary>

### Hardware
- [P1S Screen Mod - Redmi 2 Direct Power Version](https://makerworld.com.cn/zh/models/2134336)
- [P1S Screen Mod - iPhone 7/Plus Version](https://makerworld.com.cn/zh/models/1945893)

### References
- [P1 Screen Operation Guide](https://wiki.bambulab.com/en/p1/manual/screen-operation)
- [P2S Screen Operation Guide](https://wiki.bambulab.com/en/p2s/manual/screen-operation)
- [LAN Control Protocol Docs (OpenBambuAPI)](https://github.com/Doridian/OpenBambuAPI/)
- [LAN Control Protocol Implementation (bambulabs_api)](https://github.com/BambuTools/bambulabs_api)
- [Print State Constants (ha-bambulab)](https://github.com/greghesp/ha-bambulab/blob/main/custom_components/bambu_lab/pybambu/const.py)
- [bambu-printer-manager > docs](https://github.com/synman/bambu-printer-manager/tree/main/docs)

</details>
