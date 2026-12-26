#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
bash bootstrap.sh
xcodebuild -project LCARS.xcodeproj -scheme LCARS -configuration Release -destination 'generic/platform=iOS' \
  -derivedDataPath "$PWD/Derived" CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO \
  ONLY_ACTIVE_ARCH=NO ARCHS=arm64 ENABLE_BITCODE=NO build -quiet
app="$PWD/Derived/Build/Products/Release-iphoneos/LCARS.app"
ext="$app/PlugIns/LCARSWidgets.appex"
test -s "$app/Web/index.html" && test -s "$app/Assets.car"
test -s "$ext/LCARSWidgets"
test ! -f "$app/Smoke.js"
for f in "$app/LCARS" "$ext/LCARSWidgets"; do
  xcrun lipo "$f" -verify_arch arm64
  xcrun vtool -show-build "$f" | grep -E 'platform[[:space:]]+IOS[[:space:]]*$'
done
stage=$(mktemp -d)
mkdir -p "$stage/Payload" ../dist/ios
ditto "$app" "$stage/Payload/LCARS.app"
dest="$PWD/../dist/ios"
for variant in Full Lite; do
  if [[ "$variant" == Lite ]]; then
    mv "$stage/Payload/LCARS.app/PlugIns" "$stage/excluded-extensions"
    /usr/libexec/PlistBuddy -c 'Delete :BGTaskSchedulerPermittedIdentifiers' "$stage/Payload/LCARS.app/Info.plist"
    /usr/libexec/PlistBuddy -c 'Delete :UIBackgroundModes' "$stage/Payload/LCARS.app/Info.plist"
    /usr/libexec/PlistBuddy -c 'Delete :NSSupportsLiveActivities' "$stage/Payload/LCARS.app/Info.plist"
  fi
  out="$dest/P1S-LCARS-1.0.3-$variant-unsigned.ipa"
  (cd "$stage" && /usr/bin/zip -qr -X -y "$stage/$variant.ipa" Payload)
  cp "$stage/$variant.ipa" "$out"
  unzip -tq "$out"
done
(cd "$dest" && shasum -a 256 *.ipa > SHA256SUMS.txt && cat SHA256SUMS.txt)
