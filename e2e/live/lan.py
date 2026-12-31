"""局域网模式：能被自动发现，不用密钥，停下后不再广播。几秒内就关掉。"""

import re
import shutil
import subprocess
import sys

import httpx
from service import ROOT, running, until, workspace

sys.path.insert(0, str(ROOT / "board"))
from fake_board import Board  # noqa: E402


def discovered(port: str) -> bool:
    """按端口认刚启动的这一个：同时有别的服务在广播时，系统会给重名的改名。dns-sd 不会自己结束，所以限时取输出。"""
    try:
        subprocess.run(["dns-sd", "-Z", "_lifelist._tcp", "local."], capture_output=True, timeout=2)
    except subprocess.TimeoutExpired as found:
        return bool(re.search(rf"SRV\s+0\s+0\s+{port}\s", (found.stdout or b"").decode()))
    return False


with workspace() as env, running(env, "--lan") as base:
    port = base.rsplit(":", 1)[1]
    if shutil.which("dns-sd"):
        until(lambda: discovered(port), "被局域网发现", 10)
        print("✓ 手机和板子能自动找到")
    assert Board(base, "not-needed").press("跑完十公里")["icon"] == "run"
    items = httpx.get(base + "/api/items", headers={"Host": f"my-mac.local:{port}"}, trust_env=False)
    assert "跑完十公里" in items.text
    assert httpx.get(base + "/api/items", headers={"Host": "evil.example"}, trust_env=False).status_code == 400
    print("✓ 同一个端口，网页和板子都能直接用")

with workspace() as env, running(env) as base:
    host = {"Host": f"my-mac.local:{base.rsplit(':', 1)[1]}"}
    assert httpx.get(base + "/api/items", headers=host, trust_env=False).status_code == 400
    assert httpx.get(base + "/board/state", trust_env=False).status_code == 404
    print("✓ 不加 --lan 时只有本机能用")
