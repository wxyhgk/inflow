"""在无头 Chromium 里走主线，每一步截图存到 e2e/output/。先构建前端。

python3 e2e/demo.py            走完全部，几段一起
python3 e2e/demo.py memory     只走这一段
加 --mobile 用手机大小的屏幕

一段是 e2e/scenes/ 里的一个文件：run(kit) 走页面；之前会先调用 prepare(kit) 备好数据（可以没有）。
新加的一段要写进下面的 ORDER。每段自己起服务，用临时数据库，不碰你的演示数据。
"""

import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from importlib import import_module
from pathlib import Path

from kit import ROOT, opened

AT_ONCE = 3
ORDER = ["tree", "town", "memory", "quotes", "themes", "list", "device", "explore", "match", "connect", "about", "people", "bonds", "surprises", "wall", "talk", "calm"]

PAUSED = ["twin"]  # 前端 features.js 里先拿掉了，登记回去再放进 ORDER


def main() -> int:
    args = sys.argv[1:]
    mobile = "--mobile" in args
    asked = [a for a in args if a != "--mobile"]
    here = {p.stem for p in (Path(__file__).parent / "scenes").glob("*.py")}
    assert here == {*ORDER, *PAUSED}, f"ORDER 和 e2e/scenes/ 对不上：{here ^ {*ORDER, *PAUSED}}"
    unknown = [a for a in asked if a not in ORDER]
    if unknown:
        print(f"没有这一段：{'、'.join(unknown)}。可选：{'、'.join(ORDER)}")
        return 2

    if len(asked) != 1:
        return together(asked or ORDER, mobile)
    [name] = asked
    out = ROOT / "e2e" / "output" / ("mobile" if mobile else "desktop") / name
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.png"):
        old.unlink()
    scene = import_module(f"scenes.{name}")
    print(name, flush=True)
    with opened(out, mobile) as kit:
        if hasattr(scene, "prepare"):
            scene.prepare(kit)
        scene.run(kit)
    print(f"走完了，截图在 {out}")
    return 0


def together(names: list[str], mobile: bool) -> int:
    """每一段各起一个服务、各用一个临时数据库，几段一起走。"""
    def walk(name):
        return name, subprocess.run([sys.executable, "-B", __file__, name, *["--mobile"] * mobile], capture_output=True, text=True)

    failed = []
    with ThreadPoolExecutor(AT_ONCE) as pool:
        for name, done in pool.map(walk, names):
            print(done.stdout, end="", flush=True)
            if done.returncode:
                failed.append(name)
                print(done.stderr[-2500:], flush=True)
    print(f"{len(names) - len(failed)} 段走通" + (f"，没走通：{'、'.join(failed)}" if failed else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
