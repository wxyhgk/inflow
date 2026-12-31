"""听：whisper-large-v3-turbo，放在一个常驻子进程里（见 hear_worker.py）。

以后换成 SenseVoice 之类，只要保持 run(pcm) -> 文字。
"""

import atexit
import json
import os
import select
import struct
import subprocess
import sys
import threading
import time
from pathlib import Path

from .. import config
from ..errors import api_error
from . import switch

REPO = "models--mlx-community--whisper-large-v3-turbo"
TIMEOUT = 45  # 一段最长 60 秒的录音，正常只要几秒
LOAD_TIMEOUT = 120

_lock = threading.RLock()
_worker: subprocess.Popen | None = None


def model_path() -> Path | None:
    """只认已经完整下载好的权重。"""
    cache = Path(os.environ.get("HF_HOME", Path.home() / ".cache" / "huggingface")) / "hub"
    for folder in sorted((cache / REPO / "snapshots").glob("*")):
        if (folder / "config.json").is_file() and (folder / "weights.safetensors").is_file():
            return folder
    return None


def available() -> bool:
    return switch.on() and model_path() is not None


def _missing(why: str):
    return api_error(501, "no_transcriber", f"这台电脑上的语音识别用不了：{why}。可以改用打字。")


def _read(worker: subprocess.Popen, seconds: float) -> dict:
    """读一条「长度 + JSON」；超时或子进程退出都抛 TimeoutError / EOFError。"""
    deadline, data, need = time.monotonic() + seconds, b"", 4
    out = worker.stdout.fileno()
    while len(data) < need:
        left = deadline - time.monotonic()
        if left <= 0 or not select.select([out], [], [], left)[0]:
            raise TimeoutError
        piece = os.read(out, need - len(data))
        if not piece:
            raise EOFError
        data += piece
        if need == 4 and len(data) == 4:
            need = 4 + struct.unpack(">I", data)[0]
    return json.loads(data[4:])


def _start() -> subprocess.Popen:
    global _worker
    if _worker and _worker.poll() is None:
        return _worker
    if not switch.on():
        raise api_error(501, "no_transcriber", "还没有接入语音识别。")
    path = model_path()
    if path is None:
        raise _missing("没有找到完整的模型文件")
    _worker = subprocess.Popen(
        [sys.executable, "-m", "app.models.hear_worker", str(path)],
        cwd=config.ROOT / "backend",
        env={**os.environ, "HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1"},
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
    )
    try:
        ready = _read(_worker, LOAD_TIMEOUT)
    except (TimeoutError, EOFError):
        ready = {"error": "模型加载失败"}
    if "error" in ready:
        stop()
        raise _missing(ready["error"])
    return _worker


def stop() -> None:
    global _worker
    with _lock:
        if _worker:
            _worker.kill()
            _worker.wait()
            _worker = None


atexit.register(stop)


def run(pcm: bytes) -> str:
    """16 kHz 单声道 16 位 PCM → 文字。一次只处理一段，排队由调用方负责。"""
    with _lock:
        worker = _start()
        try:
            worker.stdin.write(struct.pack(">I", len(pcm)) + pcm)
            worker.stdin.flush()
            answer = _read(worker, TIMEOUT)
        except (TimeoutError, EOFError, BrokenPipeError):
            stop()  # 下一次会重新启动
            raise api_error(504, "listen_timeout", "这段没有听完，请再说一遍。") from None
    if "error" in answer:
        raise api_error(500, "listen_failed", "这段没有听清，请再说一遍。")
    return answer["text"]


def warm() -> None:
    try:
        with _lock:
            _start()
    except Exception:  # noqa: BLE001  预热失败不影响启动；真正用到时会给出原因
        pass
