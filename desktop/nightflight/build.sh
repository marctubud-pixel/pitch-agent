#!/bin/bash
set -eu
source_dir=$(cd "$(dirname "$0")" && pwd)
repo=${1:?请提供含有已构建工作台的仓库目录}
app=${2:?请提供新的 .app 输出路径}
profile=${3:-desktop}
case "$profile" in desktop|review|brainstorm|director|team|integrated|strategy|studio|editorial|tempo|cinema|storyboard|insight|locked|screen|comparison|polish|creative|sprint) ;; *) echo "数据配置只能是 desktop、review、brainstorm、director、team、integrated、strategy、studio、editorial、tempo 、cinema 、storyboard、insight、locked、screen、comparison、polish、creative 或 sprint" >&2; exit 1 ;; esac
test ! -e "$app"
test -f "$repo/apps/workbench-preview/dist/nightflight/index.html"
contents="$app/Contents"
runtime="$contents/Resources/runtime"
mkdir -p "$contents/MacOS" "$runtime/apps/workbench-preview"
swiftc -module-cache-path "${TMPDIR:-/tmp}/onepitch-swift-cache" "$source_dir/main.swift" "$source_dir/ModelSettings.swift" -o "$contents/MacOS/OnePitch"
cat > "$contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>cn.onepitch.desktop</string>
<key>CFBundleName</key><string>夜航提案台</string>
<key>CFBundleExecutable</key><string>OnePitch</string>
<key>CFBundleIconFile</key><string>OnePitch.icns</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0.2</string>
<key>CFBundleVersion</key><string>4</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
if test "$profile" != desktop; then
  /usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier cn.onepitch.desktop.$profile" "$contents/Info.plist"
fi
if test -n "${NIGHTFLIGHT_PYTHON:-}"; then
  test -x "$NIGHTFLIGHT_PYTHON"
  /usr/bin/plutil -insert NightflightPython -string "$NIGHTFLIGHT_PYTHON" "$contents/Info.plist"
fi
cp "$source_dir/OnePitch.icns" "$contents/Resources/"
for item in tools docs skills scripts shared package.json; do cp -Rc "$repo/$item" "$runtime/"; done
cp -Rc "$repo/apps/workbench-preview/." "$runtime/apps/workbench-preview/"
# Include the dependency trees when building from a checkout sharing its node_modules.
for folder in apps/workbench-preview/node_modules tools/workbench/node_modules; do
  if test -L "$runtime/$folder"; then
    unlink "$runtime/$folder"
    cp -Rc "$repo/$folder/." "$runtime/$folder"
  fi
done
codesign --force --sign - "$app"
