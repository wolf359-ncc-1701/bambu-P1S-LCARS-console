#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if ! gem list -i xcodeproj -v 1.27.0 >/dev/null 2>&1; then
    gem install --user-install --no-document xcodeproj -v 1.27.0
fi
test -f ../dist/web/index.html
mkdir -p Web Assets.xcassets/AppIcon.appiconset
rsync -a --delete --exclude='web.zip' ../dist/web/ Web/
echo '{"info":{"author":"xcode","version":1}}' > Assets.xcassets/Contents.json
echo '{"images":[{"filename":"LCARS.png","idiom":"universal","platform":"ios","size":"1024x1024"}],"info":{"author":"xcode","version":1}}' > Assets.xcassets/AppIcon.appiconset/Contents.json
mkdir -p Assets.xcassets/AccentColor.colorset
echo '{"colors":[{"idiom":"universal","color":{"color-space":"srgb","components":{"red":"0.36","green":"0.80","blue":"0.99","alpha":"1.00"}}}],"info":{"author":"xcode","version":1}}' > Assets.xcassets/AccentColor.colorset/Contents.json
xcrun swift Icon.swift
ruby project.rb
