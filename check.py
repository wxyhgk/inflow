"""所有检查的总入口。

python3 check.py               全部跑，互不依赖的并行
python3 check.py device live   只跑这几块；live 会包含 live-board、live-events……
python3 check.py --list        看有哪些

新增检查不用改这个文件：backend/tests/ 下的每个文件夹、e2e/live/ 下的每个脚本都会自动成为一块。
"""

import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PY = [sys.executable, "-B"]
AT_ONCE = 5
LIMIT = 300


def modules() -> dict[str, list[str]]:
    found = {
        folder.name: [*PY, "-m", "pytest", "-q", "-p", "no:cacheprovider", str(folder)]
        for folder in sorted((ROOT / "backend/tests").iterdir())
        if any(folder.glob("test_*.py"))
    }
    loose = list((ROOT / "backend/tests").glob("test_*.py"))
    assert not loose, f"测试要放进模块文件夹：{[p.name for p in loose]}"
    for script in sorted((ROOT / "e2e/live").glob("*.py")):
        if script.stem != "service":
            found[f"live-{script.stem}"] = [*PY, str(script)]
    found["web"] = ["npm", "--prefix", "frontend", "test"]
    found["icons"] = ["node", "frontend/src/icons/check.mjs"]
    found["ios"] = ["sh", "ios/checks/run.sh"]
    found["browser"] = [*PY, "e2e/demo.py"]
    found["browser-mobile"] = [*PY, "e2e/demo.py", "--mobile"]
    return found


def run(name: str, command: list[str]) -> tuple[str, bool, float, str]:
    start = time.monotonic()
    try:
        done = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, timeout=LIMIT)
        ok, output = done.returncode == 0, done.stdout + done.stderr
    except subprocess.TimeoutExpired:
        ok, output = False, f"超过 {LIMIT} 秒"
    except FileNotFoundError as error:
        ok, output = False, f"没有这个命令：{error.filename}"
    return name, ok, time.monotonic() - start, output


def main() -> int:
    every, asked = modules(), sys.argv[1:]
    if asked == ["--list"]:
        print("\n".join(every))
        return 0
    chosen = {n: c for n, c in every.items() if not asked or any(n == a or n.startswith(a + "-") for a in asked)}
    unknown = [a for a in asked if not any(n == a or n.startswith(a + "-") for n in every)]
    if unknown:
        print(f"没有这一块：{'、'.join(unknown)}。可选：{'、'.join(every)}")
        return 2

    if any(name.startswith("browser") for name in chosen):  # 浏览器看的是构建结果，先保证它是新的
        _, ok, _, output = run("build", ["npm", "--prefix", "frontend", "run", "build"])
        if not ok:
            print(f"✗ 前端构建失败\n{output[-3000:]}")
            return 1

    failed = []
    with ThreadPoolExecutor(AT_ONCE) as pool:
        for task in as_completed([pool.submit(run, n, c) for n, c in chosen.items()]):
            name, ok, seconds, output = task.result()
            print(f"{'✓' if ok else '✗'} {name}  {seconds:.1f} 秒", flush=True)
            if not ok:
                failed.append(name)
                print("\n".join("    " + line for line in output.strip().splitlines()[-40:]), flush=True)
    print(f"\n{len(chosen) - len(failed)} 块通过" + (f"，{len(failed)} 块没过：{'、'.join(failed)}" if failed else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
