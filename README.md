# Bambu P1S LCARS Console

> **Standalone iPhone branch** · [Setup, signing and camera guide (中文)](./docs/iOS-G7.zh.md) · [Relay builds and tests](./relay/README.md)
> The iPhone workflow produces unsigned Full and Lite builds. The Android release instructions below still refer to the original console.

[English](./README.md) · [简体中文](./README.zh.md) · [V1.3.6](https://github.com/wolf359-ncc-1701/bambu-P1S-LCARS-console/releases/tag/V1.3.6) · [MIT](./LICENSE)

An always-on landscape console for the Bambu Lab P1S, based on [bambulab-p1screen](https://github.com/0x5e/bambulab-p1screen). The five sections cover job status and camera, engineering, AMS, print files and timelapses, and settings. Select the condition indicator for the alert log.

![Simulated print](./screenshot/lcars-en-home.png)
![Voice command asking for the remaining print time, using simulated data](./screenshot/lcars-en-voice.png)
![Simulated chamber history](./screenshot/lcars-en-history.png)
![Simulated chamber telemetry](./screenshot/lcars-en-curve.png)
![Simulated filament alert](./screenshot/lcars-en-alert.png)

## Voice on Android

In the voice panel under interface settings, enable the microphone and grant recording permission. Say **Computer**, wait for the two notes, then ask **How long until the print is done?** You can also wake the console with **电脑**. The right-hand panel shows the live transcript and the result. Wake detection runs on the device. The microphone and cloud dictation are off by default.

Try **Computer, play the latest recording**, **open file named bracket** or **show the last six hours of chamber history** from any regular view. You can combine up to three compatible actions. File selection opens a preview. **Stop printing** opens a red dialog that requires a tap within 15 seconds. Touching the screen interrupts a pending voice request.

**“Computer, set the nozzle to 220 degrees” sends a real heating request.** Use “Set the bed to 60 degrees”, “Set the auxiliary fan to half”, “Switch to sport mode”, “Pause printing” or “Resume printing” from any normal view. Ask “What is the nozzle target?” to read the setting. Each printer change needs a separate wake. Motion, filament handling and stopping a print require a tap. A fault can block resume. Voice does not identify the speaker. See the [printer controls](docs/kiosk.zh.md#打印机语音控制) and [offline phrasebook](docs/LCARS-voice-zh.html).

**“Computer, set the chamber to 35 degrees” starts or adjusts HOLD** on a connected Celsius chamber controller with PTC protection. To check instead, ask “Is the chamber at 35 degrees?” Heater actions require a fresh wake and a single explicit command.

For less structured requests, the optional **Model** tab accepts a Chat Completions URL, a model ID and an API key entered in Android. It is off by default. Eligible unmatched text and the screen category can go to your chosen service. **Clear single commands stay on the phone**, including temperatures, fans, speed and resuming a normally paused print. Say the value and unit, e.g. “Set the part fan to sixty percent”. With separate consent, unclear, corrected or complex requests may send up to 12 seconds of post-wake audio to MiMo through OpenCode Go. See the [voice contract](docs/voice-api.md) and [voice guide](docs/kiosk.zh.md). The new capabilities require an updated Android app.

## Install

Choose a [release asset](https://github.com/wolf359-ncc-1701/bambu-P1S-LCARS-console/releases/latest). **V1.3.6 follows V1.3.55** and uses Android version code 10319. Versions up to V1.3.55 may need a manual download because the version label changed. Read the [upgrade notes](docs/V1.3.6.md) and check the fan model against your hardware before enabling HOLD.

- **Android** APKs ending in -preview use an independent package ID and a temporary debug signature. Use the same ID and signing key as your installed APK for an in-place update.
- **Web** Extract lcars-server.zip. Use Node.js 22 or newer and run `node server.cjs` in the extracted folder, or open start.cmd on Windows. Visit `http://HOST:8889/` in landscape.
- **Docker** Run the command below or use `docker compose up -d`. The container exposes port 8888.

```sh
docker run -d -p 8888:8888 ghcr.io/wolf359-ncc-1701/bambu-p1s-lcars-console:latest
```

Deploy only on a trusted LAN. Printer controls depend on firmware and LAN settings. Files and camera require a local link. Chamber control requires a separate heater controller. Run HOLD and schedules on one console and keep that page running.

## Build from source

```sh
npm ci
npm test
npm run build
node dist/server/index.js
```

## Kiosk operation
Camera viewscreen, standby screen, backlight policy, online web updates, error logs and wireless debugging: see [docs/kiosk.zh.md](docs/kiosk.zh.md) (Chinese).

## Hardware
- [P1S Screen Mod - Redmi 2 Direct Power Version](https://makerworld.com.cn/zh/models/2134336)
- [P1S Screen Mod - iPhone 7/Plus Version](https://makerworld.com.cn/zh/models/1945893)

## References
- [P1 Screen Operation Guide](https://wiki.bambulab.com/en/p1/manual/screen-operation)
- [P2S Screen Operation Guide](https://wiki.bambulab.com/en/p2s/manual/screen-operation)
- [LAN Control Protocol Docs (OpenBambuAPI)](https://github.com/Doridian/OpenBambuAPI/)
- [LAN Control Protocol Implementation (bambulabs_api)](https://github.com/BambuTools/bambulabs_api)
- [Print State Constants (ha-bambulab)](https://github.com/greghesp/ha-bambulab/blob/main/custom_components/bambu_lab/pybambu/const.py)
- [bambu-printer-manager > docs](https://github.com/synman/bambu-printer-manager/tree/main/docs)
