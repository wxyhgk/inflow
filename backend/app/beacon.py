"""局域网里自报家门：用 macOS 自带的 dns-sd 广播 Bonjour 服务，手机和板子不用填地址。"""

import shutil
import subprocess
from collections.abc import Iterator
from contextlib import contextmanager

SERVICE = "_lifelist._tcp"


@contextmanager
def announced(port: int, name: str = "LifeList") -> Iterator[bool]:
    """广播期间给出 True；没有 dns-sd 时给出 False，仍可手动填地址。"""
    if shutil.which("dns-sd") is None:
        yield False
        return
    process = subprocess.Popen(
        ["dns-sd", "-R", name, SERVICE, "local.", str(port)],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL,
    )
    try:
        yield True
    finally:
        process.terminate()
        process.wait(5)


def address() -> str:
    """这台 Mac 在局域网里的名字，换了 Wi-Fi 也不变。"""
    try:
        found = subprocess.run(["scutil", "--get", "LocalHostName"], capture_output=True, text=True, timeout=5)
        return f"{found.stdout.strip()}.local" if found.returncode == 0 else "本机的内网 IP"
    except (OSError, subprocess.TimeoutExpired):
        return "本机的内网 IP"
