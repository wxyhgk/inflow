"""微信和 QQ 机器人：另起一个进程（python -m channels serve），这里只管拉起它、替网页问它。

run.py --bots 才会打开；没打开时别的功能照常。二维码和凭据都由那个进程向平台要，凭据不会到这里来。
两边用管道一问一答，写法见 channels/hub.py。这个进程不管怎么退出，管道一断，机器人就跟着退出。
"""

import atexit
import json
import logging
import os
import select
import subprocess
import sys
import threading
import time
from collections import deque
from pathlib import Path

from .. import config
from ..errors import api_error

LABELS = {"weixin": "微信", "qq": "QQ"}
PATIENCE = 5  # 它不等网络，都是马上回答
TAKEN = 75  # 同一份凭据已经有另一个机器人进程在用
EACH = (10 * 60, 10, 80)  # 多少秒内，每个平台自己扫最多换几张码；在这台电脑上给现场的人扫，最多几张
OWNER = "owner"  # 主人没有令牌，机器人照本机的请求记事
log = logging.getLogger("uvicorn.error")

_lock = threading.Lock()
_over = threading.Event()
_over.set()
_process: subprocess.Popen | None = None
_asked = 0
_used: dict[str, deque[float]] = {}


def data() -> Path:
    return Path(os.environ.get("LIFELIST_BOTS_DATA", config.ROOT / "channels" / "data"))


def command() -> list[str]:
    backend = f"http://127.0.0.1:{os.environ['LIFELIST_BOTS']}"
    return [sys.executable, "-m", "channels", "serve", "--backend", backend, "--data", str(data())]


def running() -> bool:
    return _process is not None and _process.poll() is None


def start() -> None:
    """没有用 --bots 打开，就什么也不做。"""
    if os.environ.get("LIFELIST_BOTS") and _over.is_set():
        _over.clear()
        threading.Thread(target=_keep, daemon=True).start()


def _keep() -> None:
    """退出了就再拉起来，一次比一次等得久。"""
    global _process
    wait = 1
    while not _over.is_set():
        started = time.monotonic()
        with _lock:
            if _over.is_set():
                return
            process = _process = subprocess.Popen(command(), cwd=config.ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        code = process.wait()
        if _over.is_set():
            return
        if code == TAKEN:
            log.warning("已经有另一个机器人进程在跑，这里就不开了。")
            _over.set()
            return
        wait = 1 if time.monotonic() - started > 60 else min(60, wait * 2)
        log.warning("机器人进程退出了（%s），%s 秒后重新启动。", code, wait)
        _over.wait(wait)


def stop() -> None:
    """关掉管道，等它告诉平台下线；等不到就直接结束。"""
    global _process
    _over.set()
    with _lock:
        if _process is None:
            return
        for pipe in (_process.stdin, _process.stdout):
            try:
                pipe.close()
            except OSError:
                pass
        try:
            _process.wait(5)
        except subprocess.TimeoutExpired:
            _process.kill()
            _process.wait()
        _process = None


atexit.register(stop)


def _read(process: subprocess.Popen, number: int) -> dict:
    deadline, line = time.monotonic() + PATIENCE, b""
    out = process.stdout.fileno()
    while True:
        while b"\n" not in line:
            left = deadline - time.monotonic()
            if left <= 0 or not select.select([out], [], [], left)[0]:
                raise TimeoutError
            piece = os.read(out, 65536)
            if not piece:
                raise EOFError
            line += piece
        first, _, line = line.partition(b"\n")
        answer = json.loads(first)
        if answer.get("id") == number:  # 上次等超时的回答可能这时才到
            return answer


def _ask(**question) -> dict:
    global _asked
    with _lock:
        if not running():
            raise api_error(503, "no_bots", "机器人没有打开。")
        _asked += 1
        try:
            _process.stdin.write(json.dumps({"id": _asked, **question}).encode() + b"\n")
            _process.stdin.flush()
            found = _read(_process, _asked)
        except (OSError, EOFError, TimeoutError, ValueError):
            raise api_error(503, "no_bots", "机器人没有回应，等一会儿再试。") from None
    return {key: found.get(key, "") for key in ("platform", "state", "url", "note")}  # 只给网页这几样


def _who(user_id: int, platform: str, guest: bool) -> str:
    """每个平台各有一张码，互不影响。"""
    return f"{user_id}-{platform}" + ("-guest" if guest else "")


def scan(user_id: int, platform: str, token: str | None, guest: bool = False) -> dict:
    """换一张新的二维码。guest：给现场没加入的人扫，不记进任何人的清单，他发第一句话时自动加入。"""
    who, now = _who(user_id, platform, guest), time.monotonic()
    times = _used.setdefault(who, deque())
    while times and now - times[0] > EACH[0]:
        times.popleft()
    if len(times) >= EACH[2 if guest else 1]:
        raise api_error(429, "scan_limit", "换得有点多了，过几分钟再来。")
    times.append(now)
    return _ask(do="start", who=who, platform=platform, token=None if guest else token or OWNER)


def look(user_id: int, platform: str, guest: bool = False) -> dict:
    return _ask(do="look", who=_who(user_id, platform, guest))


def digits(user_id: int, platform: str, text: str, guest: bool = False) -> dict:
    return _ask(do="digits", who=_who(user_id, platform, guest), digits=text)
