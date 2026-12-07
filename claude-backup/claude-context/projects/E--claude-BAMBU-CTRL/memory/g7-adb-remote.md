---
name: g7-adb-remote
description: "How to reach and install on the G7 console phone remotely, and the traps hit doing it"
metadata:
  node_type: memory
  type: reference
  originSessionId: ef48adcb-5846-46d9-baba-5d5291ce1621
  modified: 2026-12-01T16:53:29.011Z
---

The LG G7 console phone (LM-G710, Android 10, Chrome 83 WebView, app id com.bambulab.p1screen) is reached by adb over Tailscale at [IPENC:eb4612fd]:5555, relayed via DERP hkg (~30–100 KB/s, drops on long transfers).

- No root: Magisk app 23.0 is installed but inactive (no su). adb tcpip is lost on every reboot; someone must run `adb tcpip 5555` over USB (USB mode "charge only"). Tailscale is set as always-on VPN (settings secure always_on_vpn_app).
- Run adb push/shell with device paths from PowerShell, not Git Bash: Git Bash rewrites `/data/local/tmp` into `C:/Program Files/Git/...` and pushes silently "succeed" to the wrong place (or use MSYS_NO_PATHCONV=1).
- Install large APKs in 2 MB pieces with retries and join on the phone (script pattern: split, push each, stat-check size, `cat` together, `pm install -r`). A plain push of 17 MB dies midway over the relay.
- If adb shows "device offline", `adb kill-server` then reconnect.
- WebView DevTools: forward tcp:9333 to localabstract:webview_devtools_remote_<pid> and drive the page with CDP Runtime.evaluate. Scripted tests do not count as touches: the console's autopilot returns to home after 2 min, so dispatch pointerdown on `.lcars` periodically. Never log the camera (6000) channel — its login packet carries the access code.

Related: [[p1s-lan-facts]]
