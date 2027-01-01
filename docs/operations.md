# Build checks and deployment

[Project overview](../README.md) · [中文概览](../README.zh.md) · [Android workflow](../.github/workflows/android-build.yml) · [iPhone workflow](../.github/workflows/ios-standalone.yml)

Use Node.js 24 for the web workspaces and Worker, JDK 21 for Android and Java fixtures, and Python 3.11 for the helper scripts. The MCP and Worker each have their own lockfile. Run commands from the repository root unless a different directory is shown.

## Check a change locally

| Changed area | How to check | Expected result |
| --- | --- | --- |
| Console and printer API | `npm ci`, `npm test`, `npm run build` | Unit tests, lint, both type checks and the production build pass. The local site opens on port 8889 with `node dist/server/index.js`. |
| G7 Android | `LCARS_PREVIEW=1 ./android/gradlew -p android :app:assembleDebug` | A debug APK under `dist/apk/debug/` with the `.preview` suffix on the application ID. |
| G7 camera bridge | `python android/tests/bridge/replay.py --iterations 100` after the Android build | Early closure, early EOF and a normal round trip each pass 100 times. The fixture uses only a loopback socket and a temporary test keystore. Pass `--gradle PATH` for a custom Gradle user home. |
| Relay | `./android/gradlew -p relay/android :app:assembleRelease :app:lintRelease` and the [Worker tests](../relay/README.md#build-and-test) | The unsigned companion builds. Worker tests and `npm run check` pass without deploying. |
| Team | `npx --no-install vite build --config team/web/vite.config.mjs` and `go -C team/native test -mod=readonly -tags ts_omit_logtail ./...` | The web assets build and native routing tests pass. The Go module specifies the toolchain version. See [team tests](../team/tests/) for route, concurrency and recovery fixtures. |
| iPhone | Follow the [macOS workflow](../.github/workflows/ios-standalone.yml) | Check Full and Lite in `dist/ios/`, run the simulator suite and check restoration after cold launch. Use a signed physical device for lock-screen continuity. |
| MCP | From `mcp/` run `npm ci --ignore-scripts`, `npm test` and `npm run doctor` | Both stdio and HTTP report `P1S-PROBE-OK`, six tools and `dispatch=false`. |

For a packaged web release, build once, run `node tools/package-server.mjs` and keep the server ZIP and update files from that build. For V2, use the preview branch's own packaging workflow. Regenerating the web bundle between APK assembly and packaging changes the manifest and can invalidate the asset comparison.

## Android signing

A local debug build uses the SDK debug identity when no complete release configuration is present. Set `LCARS_PREVIEW=1` to keep a G7 test install separate. Without the signing inputs below, a local release build is unsigned. To update an installed console, keep its application ID and original signing certificate.

| Build input | Local Gradle | GitHub Actions |
| --- | --- | --- |
| Keystore | `SIGNING_STORE_FILE` points to an external JKS. The fallback is `android/keystore.jks`. | Supply `SIGNING_KEY_STORE_BASE64` as a repository secret. |
| Store password | `SIGNING_STORE_PASSWORD` | Secret with the same name |
| Signing alias | `SIGNING_KEY_ALIAS` | Secret with the same name |
| Key password | `SIGNING_KEY_PASSWORD` | Secret with the same name |

Inject these values through a private build environment. The workflow uses a preview build when the store is absent. If a store is supplied with incomplete signing secrets, the workflow stops before assembly. The Android relay and team builds have separate signing and provisioning steps. Never publish an enrolled team APK.

For Windows tests with PowerShell, limit the preview switch to the build process or restore its previous value afterward.

```powershell
$previous = $env:LCARS_PREVIEW
try {
    $env:LCARS_PREVIEW = '1'
    .\android\gradlew.bat -p android :app:assembleDebug
} finally {
    $env:LCARS_PREVIEW = $previous
}
```

## Deploy the MCP adapter

This procedure works on a private Linux host such as an AWS instance. It uses stdio and requires no public MCP listener. The server needs Node.js 22.13 or newer and a route to the G7 gateway or its authorized relay.

1. Export the tracked `mcp/` directory from the reviewed commit. For example, run `git archive --format=tar --output=../p1s-mcp.tar HEAD:mcp` with an output path outside the checkout. Transfer the archive to a new release directory owned by the service user. Keep the previous release available for rollback.
2. In that new directory run `npm ci --ignore-scripts`, `npm test` and `npm run doctor`. The probe must pass on both transports with dispatch disabled. Run `node muse-config.mjs --probe` to generate an isolated client entry.
3. Have the operator provision a separate grant outside all release directories. See [the adapter guide](../mcp/README.md) for file permissions and authorization scope. Set `P1S_GRANT_FILE` to its absolute path and `P1S_MODE=read`. Keep grants out of build archives, Git, logs and chat.
4. On an authorized host run `node doctor.mjs --live` for a read-only check. Confirm the expected printer state. Without a live route, retain the existing release and retry later. Only add `--camera` if a real frame is needed.
5. Point the service's stable `current` path to the validated release, or update just the `p1s-lcars` entry using `node muse-config.mjs`. Reload the client and verify `discover` and `status` through that entry. Revert to the previous directory if either check fails.

[The Muse guide](../mcp/Muse-接入.md) covers host configuration. Real control requires separate authorization. Preserve the approval policy, keep the action ledger outside release directories and check `track` after an uncertain result. An existing host may have a separate publishing service. Check its watch path before editing a live source tree.
