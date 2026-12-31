"""启动真实的服务进程，用临时数据库和空闲端口，不碰演示数据。live/ 里的检查都从这里起服务。"""

import os
import signal
import socket
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@contextmanager
def workspace():
    """本次检查专用的环境变量，里面指明了临时数据库。"""
    with tempfile.TemporaryDirectory() as folder:
        yield {**os.environ, "LIFELIST_DB": str(Path(folder) / "live.db"), "PYTHONDONTWRITEBYTECODE": "1"}


@contextmanager
def running(env: dict, *args: str):
    """启动 run.py，等端口能连上再交出地址；离开时按 Ctrl+C 的方式停止。"""
    port = _free_port()
    process = subprocess.Popen(
        [sys.executable, str(ROOT / "run.py"), "--port", str(port), *args],
        env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        for _ in range(150):
            try:
                socket.create_connection(("127.0.0.1", port), 0.2).close()
                break
            except OSError:
                assert process.poll() is None, "服务启动失败"
                time.sleep(0.1)
        else:
            raise AssertionError("服务 15 秒内没有启动")
        yield f"http://127.0.0.1:{port}"
    finally:
        process.send_signal(signal.SIGINT)
        try:
            process.wait(10)
        except subprocess.TimeoutExpired:
            process.kill()
            raise AssertionError("按 Ctrl+C 后 10 秒没有退出") from None


def until(condition, what: str, seconds: float = 5):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if condition():
            return
        time.sleep(0.02)
    raise AssertionError(f"{seconds} 秒内没有等到：{what}")
