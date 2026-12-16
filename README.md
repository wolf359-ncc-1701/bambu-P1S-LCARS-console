# Bambu P1S LCARS Console · V2.0.0-preview.1

[English](./README.md) · [简体中文](./README.zh.md) · [Preview guide in Chinese](docs/V2.0.0-preview.1.md) · [Stable V1](https://github.com/wolf359-ncc-1701/bambu-P1S-LCARS-console/blob/lcars-console/README.md) · [MIT](./LICENSE)

**V2.0.x is a side-by-side preview.** Android installs BambuLab Screen V2 Preview as `com.bambulab.p1screen.v2` with its own data and update channel. With no saved printer, opening the root address starts a simulated print in the new Systems view.

![Simulated P1S print with the nozzle selected and no chamber probe connected](./screenshot/lcars-v2-en.png)

1. Tap **Nozzle** or its dot in the drawing. Use **Detail** to inspect the selected section.
2. Compare **Auxiliary** with **Exhaust** while enlarged. Choose **Overview** and switch glass, light and focus independently.
3. Selections only change the display. **Controls** takes you to the relevant engineering page. To leave the sample, use **Return → SIM ▴ → End Simulation**.

## Console features

An always-on landscape console for the Bambu Lab P1S, based on [bambulab-p1screen](https://github.com/0x5e/bambulab-p1screen). The five sections cover job status and camera, engineering, AMS, print files and timelapses, and settings. Select the condition indicator for the alert log.

![Simulated print](./screenshot/lcars-en-home.png)
![Voice command asking for the remaining print time, using simulated data](./screenshot/lcars-en-voice.png)
![Simulated chamber history](./screenshot/lcars-en-history.png)
![Simulated chamber telemetry](./screenshot/lcars-en-curve.png)
![Simulated filament alert](./screenshot/lcars-en-alert.png)

## Voice on Android

In the voice panel under interface settings, enable the microphone and grant recording permission. Say **Computer**, wait for the two notes, then ask **How long until the print is done?** You can also wake the console with **电脑**. The right-hand panel shows the live transcript and the result. Recognition runs on the device. The microphone is off by default.

The [voice guide](docs/kiosk.zh.md) includes English and Chinese examples. Installing the web bundle alone cannot add speech recognition to an older Android app.

## Try V2

- **Android** Install the V2 debug APK built from this branch. Look for the separate V2 icon. Cancel if the installer asks to replace V1.
- **Web** Extract `lcars-v2-server.zip` to its own folder. Use Node.js 22 or newer and run `node server.cjs`, or open `start.cmd` on Windows. Visit `http://127.0.0.1:8899/`.
- **Docker** Run `docker compose up --build -d` on this branch. The local preview uses port 8898. Its build workflows do not publish production tags.

Deploy only on a trusted LAN. Printer controls depend on firmware and LAN settings. Files and camera require a local link. Chamber control requires a separate heater controller. Run HOLD and schedules on one console and keep that page running.

## Build from source

```sh
npm ci
npm test
npm run build
node dist/server/index.js
```

## Kiosk operation
Camera viewscreen, standby screen, backlight policy, online web updates, error logs and wireless debugging: see [docs/kiosk.zh.md](docs/kiosk.zh.md) (Chinese). Those examples use V1. V2 serves Android on port 8898, Node on 8899 and reads only the p1s-v2 channel from `v2-version.json` and `v2-web.zip`.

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
