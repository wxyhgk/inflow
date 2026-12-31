#!/bin/bash
# 打正式包并传到 TestFlight。用法：
#   bash ios/scripts/testflight.sh          只打包、签名、导出，不上传
#   bash ios/scripts/testflight.sh upload   打包并上传
# 用 Xcode 里登录的开发者账号；有多个团队时用 TEAM=团队号 指定。构建号取当前时间，每次都比上次大。
set -euo pipefail
cd "$(dirname "$0")/.."
team=${TEAM:-$(defaults export com.apple.dt.Xcode - | python3 -c '
import plistlib, sys
teams = {t["teamID"] for group in plistlib.loads(sys.stdin.buffer.read()).get("IDEProvisioningTeamByIdentifier", {}).values() for t in group if not t.get("isFreeProvisioningTeam")}
if len(teams) != 1:
    sys.exit("Xcode 里没有登录付费团队，或者有好几个，请用 TEAM=团队号 指定。")
print(teams.pop())')}
out=${OUT:-${TMPDIR:-/tmp}/lifetree-testflight}
rm -rf "$out/LifeTree.xcarchive" "$out/export"
mkdir -p "$out"
where=export
[ "${1:-}" = upload ] && where=upload
cat > "$out/options.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>method</key><string>app-store-connect</string>
<key>destination</key><string>$where</string>
<key>teamID</key><string>$team</string>
<key>signingStyle</key><string>automatic</string>
</dict></plist>
PLIST
xcodebuild -quiet -project LifeTree.xcodeproj -scheme LifeTree -configuration Release -destination 'generic/platform=iOS' \
  -derivedDataPath "$out/build" -archivePath "$out/LifeTree.xcarchive" -allowProvisioningUpdates \
  DEVELOPMENT_TEAM="$team" CURRENT_PROJECT_VERSION="$(date +%Y%m%d%H%M)" archive
xcodebuild -exportArchive -archivePath "$out/LifeTree.xcarchive" -exportPath "$out/export" \
  -exportOptionsPlist "$out/options.plist" -allowProvisioningUpdates
