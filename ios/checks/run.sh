#!/bin/bash
# 不需要模拟器的检查。用法：bash ios/checks/run.sh [forms|town|icons|acts|client|talk|bonds|surprises|apart …]，不写就全跑。
set -u
cd "$(dirname "$0")/.."
all=(forms town icons acts client talk bonds surprises apart)
picked=("$@")
[ $# -eq 0 ] && picked=("${all[@]}")
for name in "${picked[@]}"; do
  [[ " ${all[*]} " == *" $name "* ]] || { echo "没有「${name}」这一块，可选：${all[*]}" >&2; exit 2; }
done
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT

sources() {
  case $1 in
    forms) echo App/Forms/Tree/Growth.swift ;;
    town) echo App/Core/Item.swift App/Forms/Picks.swift App/Forms/Form.swift App/Forms/Tree/*.swift App/Forms/Town/*.swift App/Stage/*.swift App/Acts/*.swift Shared/Themes/*.swift ;;
    icons) echo App/Core/Scenes.swift Shared/Themes/*.swift ;;
    acts) echo App/Core/Item.swift App/Forms/Picks.swift App/Forms/Form.swift App/Forms/Tree/*.swift App/Stage/*.swift App/Acts/*.swift Shared/Themes/*.swift ;;
    bonds) echo App/Bonds/Bond.swift App/Core/Item.swift ;;
    surprises) echo App/Surprises/Surprise.swift App/Surprises/ToyView.swift Shared/Themes/*.swift App/Surprises/Art/*.swift App/Surprises/Art/Toys/*.swift App/Bonds/Bond.swift App/Core/Item.swift App/Core/API.swift App/Core/Quote.swift App/Core/Speech.swift ;;
    client | talk) echo App/Core/Quote.swift App/Core/API.swift App/Core/Item.swift App/Core/Finder.swift App/Core/Passes.swift App/Core/Speech.swift ;;
  esac
}

# 附加功能：目录:登记的名字；要一起拿掉的写在一行
addons=("Surprises:SurprisesAddon" "Bonds:BondsAddon Surprises:SurprisesAddon")

# 拿掉一个附加功能（删目录、删登记的那一行），其余的仍然编得过
apart() {
  local sdk bad=0; sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
  for addon in "${addons[@]}"; do
    local copy="$out/without-${addon%%:*}" gone="" one
    mkdir -p "$copy" && cp -R App Shared "$copy/"
    for one in $addon; do
      rm -r "$copy/App/${one%%:*}"
      sed -i '' "/${one##*:}()/d" "$copy/App/Addons.swift"
      gone="$gone ${one%%:*}"
    done
    if find "$copy" -name '*.swift' -print0 | xargs -0 swiftc -typecheck -swift-version 5 -sdk "$sdk" -target "$(uname -m)-apple-ios18.0-simulator" -module-name LifeTree 2> "$copy.log"; then
      echo "  通过 拿掉${gone}，其他功能照常编译"
    else
      echo "  失败 拿掉${gone} 后编不过"; grep error: "$copy.log" | head -5; bad=1
    fi
  done
  return $bad
}

one() {
  [ "$1" = apart ] && { apart; return; }
  local target=()
  # 画面用到 UIKit，按 Mac Catalyst 编译，就能直接在 Mac 上跑
  if [ "$1" = acts ] || [ "$1" = town ]; then
    local sdk; sdk=$(xcrun --sdk macosx --show-sdk-path)
    target=(-target "$(uname -m)-apple-ios18.0-macabi" -sdk "$sdk" -Fsystem "$sdk/System/iOSSupport/System/Library/Frameworks" -I "$sdk/System/iOSSupport/usr/lib/swift" -L "$sdk/System/iOSSupport/usr/lib/swift")
  fi
  # shellcheck disable=SC2046
  swiftc -O "${target[@]+"${target[@]}"}" -parse-as-library -module-name "check_$1" -o "$out/$1" checks/Check.swift checks/"$1"/*.swift $(sources "$1") || return 1
  if [ -f "checks/$1/expected.mjs" ]; then
    node "checks/$1/expected.mjs" > "$out/$1.json" && "$out/$1" < "$out/$1.json"
  else
    "$out/$1" < /dev/null
  fi
}

# 各块互不相关，一起跑；输出按顺序打印
for name in "${picked[@]}"; do (one "$name" > "$out/$name.log" 2>&1; echo $? > "$out/$name.code") & done
wait
bad=0
for name in "${picked[@]}"; do
  echo "$name"
  cat "$out/$name.log"
  [ "$(cat "$out/$name.code")" = 0 ] || { bad=1; echo "  $name 没有通过"; }
done
exit $bad
