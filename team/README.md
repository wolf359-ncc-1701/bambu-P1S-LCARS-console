# LCARS Team for Android

This client is a separate application, `com.wolf359.lcarsteam`. It uses an embedded tsnet node to reach the designated G7 on TCP 8894. Since 1.0.2 the same G7 is also available through a dedicated encrypted WebSocket on the existing camera Worker. The initiating Android device needs neither device-wide VPN access nor a Bambu login. The app includes no camera publisher or viewer token. Each installation stores its own network identity under noBackupFilesDir. The communications page shows the public node name (lcars-team- followed by ten random hex digits) for the owner to match to the Machines list. A fresh install gets a new identity.

## What the phone can do

The status page and the printer hologram use the same LCARS font, rendering and audio assets as V1. The device can show the printer, camera and chamber, adjust numeric targets, fans, lighting and speed, pause, resume, stop and set the print-end shutdown. The G7 is the sole thermostat. A team member cannot replace the controller, change its sensors or protection, send G-code, operate mechanical axes, pair an owner device, invoke voice services or access a general proxy. Confirmations bind to a specific revision of the current machine and job. A timeout never causes a control retry.

## G7 companion

The owner provisions a random 32-byte local link key, a different team key and a Tailscale IPv4 address. The main app holds the local key in a private record tied to its existing sharing generation. The relay holds both keys in a private record. The team-only gateway key, tagged enrollment key and separate Worker team credential travel to guests. Without the private records the gateway stays off. Only a matching TUN interface can listen, and the G7 validates a separate authenticated loopback connection before forwarding actions to its existing controller. The G7 relay can serve a small preview and a full still without competing with the iPhone stream. Changing printer credentials or revoking sharing requires owner reprovisioning.

## Automatic failover

Start with the existing owner Worker, companion 1.1.5 or newer and the same scoped gateway configuration. In the private owner directory next to the existing deployment metadata, create a separate team/cloud.json with exactly the same HTTPS origin and a fresh independent TEAM_TOKEN (32 random bytes as lowercase hex). The Worker installer reads this record for deployment. Never set it equal to an owner token. Its optional boolean paused field disables team WebSocket admission when redeployed. Disabling the role leaves the two original exports unchanged. Allow up to five minutes for existing connections to age out.

Only authenticated state reads select a route. A slow primary gets 2.4 seconds before relay fallback. While on the relay, the app checks the primary about every 20 seconds. A valid state read is required to switch back. Explicit approval, policy or login refusals lock commands. Writes are sent once, without a queue, replay or automatic retry. A missing reply requires checking the actual state. Both paths terminate at the same restricted G7 gateway. It coalesces overlapping reads and invalidates snapshots around edits.

The camera relay forwards only the new binary messages on /v1/team. The application uses the existing authenticated encryption for the command, photo and status payloads with per-request challenges. The Worker can observe connection metadata and timing. Its owner viewer and publisher roles remain separate. Twenty team sockets share their own pool, separate from the owner slots. Each actively viewing client may use multiple sockets. If both routes lose the G7, control is unavailable. Printing and temperature control stay on the host.

Companion 1.1.6 monitors the publisher heartbeat and retries transient transport failures. A default network change can shorten a pending retry. Explicit server backoff, disabled sharing and authorization failures take precedence. A permanent publisher refusal leaves an independently provisioned Tailscale gateway available.

## Check both routes

On the provisioned Windows owner PC, run `py -3.11 -X utf8 team/tools/diagnose.py`. This uses the private team configuration and deployment record to request one authenticated state per route. It needs the Python packages cryptography and websocket-client. The check does not start the camera or issue any control command. It uses the existing HTTP proxy on loopback port 7897 when available for the WebSocket. Results describe the connection from that PC. A client on another network also needs a working route to the Worker. If both routes are offline the UI locks the controls until it has a current state again.

## Enrollment and withdrawal

Only provision a tagged, reusable key for `tag:lcars-team` after verifying the effective network policy. The sole destination for that tag is the single G7 Tailscale address on TCP 8894. A wildcard source or any other rule that includes this tag can widen its permissions. Test that the network rejects ADB, the owner ports, and other nodes before enrolling. See [Tailscale grants](https://tailscale.com/docs/features/access-control/grants) and [auth keys](https://tailscale.com/docs/features/access-control/auth-keys).

Treat the signed APK like a key. Anyone who obtains the package can extract the shared team credentials, including the independent fallback role. Share privately. For a lost package, pause the team gateway, revoke its auth key, remove affected nodes, disable team WebSocket admission, rotate the team gateway and relay credentials, then reissue the APK. Revoking the enrollment key alone leaves previously enrolled devices on the network. The owner can run `py -3.11 team/tools/manage.py status`, `pause` or `resume` from the trusted PC with its existing authorized G7 ADB session. These controls do not send heater or printer commands.

## Build

1. Run the main workspace tests and `node_modules/.bin/vite build --config team/web/vite.config.mjs`. The frontend consumes shared LCARS modules. There is no simulated telemetry in the production client.
2. Use Go 1.27.5 and Android NDK r30. Run `team/tools/native.ps1 -Ndk <absolute-ndk> -Out <absolute-libs>`. Supply the third-party license notices in the libs directory. Check all four ABI binaries for 16 KiB load alignment.
3. Keep all service credentials, signing keys, intermediate assets and signed APKs outside Git. Run `py -3.11 team/tools/stage.py --libs <libs> --access <private-record> --stage <private-dir>/team-build-<unique>`. The input record contains exactly `address`, `node` (G7 stable node ID), `auth` (tagged enrollment key), `key` (Base64 team-only gateway key), `origin` (existing Worker) and `relay` (team-only Worker token).
4. Set `LCARS_TEAM_STAGE` and `LCARS_TEAM_BUILD` to private build folders outside the repository. Use the main Gradle wrapper with `-p team/android :app:assembleRelease`, then sign with the owner's dedicated key. Check the final manifest, certificate, native libraries, asset allowlist and installed behavior before distribution. A QA build has a different package name and must never be distributed as an enrolled client.
