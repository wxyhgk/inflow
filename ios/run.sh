#!/bin/bash
# 构建并在已经开着的 iPhone 模拟器里打开。用法：bash ios/run.sh [服务地址]。
# 写了地址就只连它，不通就停在离线；不写就和平时一样自己找（先本机 8000，再 Wi-Fi）。
# 想看灵动岛，请先开一台带灵动岛的机型，例如 iPhone 18 Pro。
set -eu
cd "$(dirname "$0")"
xcrun simctl list devices booted | grep -q Booted || { echo "先在 Xcode 里打开一台 iPhone 模拟器。" >&2; exit 1; }
out=${TMPDIR:-/tmp}/lifetree-build
xcodebuild -quiet -project LifeTree.xcodeproj -scheme LifeTree -destination 'generic/platform=iOS Simulator' -derivedDataPath "$out" build
xcrun simctl install booted "$out/Build/Products/Debug-iphonesimulator/LifeTree.app"
xcrun simctl launch --terminate-running-process booted local.lifelist.tree ${1:+-server "$1"}
