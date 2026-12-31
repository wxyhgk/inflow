"""同一个服务再开一个加密的入口。手机浏览器只在 https 页面里给麦克风。

证书是这台电脑自己签的，手机第一次打开会提醒「不是私密连接」，本人点继续才进得去。钥匙只在 backend/data 里。
"""

import asyncio
import contextlib
import os
import shutil
import socket
import subprocess
from pathlib import Path

import uvicorn

from . import config, hosts

DAYS = 30


def port() -> int | None:
    """加密入口开着才有。"""
    return int(os.environ["LIFELIST_SAFE_PORT"]) if os.environ.get("LIFELIST_SAFE_PORT") else None


def certificate(address: str) -> tuple[Path, Path] | None:
    """给这个地址签一张；换了 Wi-Fi 地址就另签。没有 openssl 就不开。"""
    if shutil.which("openssl") is None:
        return None
    folder = config.db_path().parent / "tls"
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    cert, key = folder / f"{address}.crt", folder / f"{address}.key"
    if cert.is_file() and key.is_file() and _fresh(cert):
        return cert, key
    made = subprocess.run(
        ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", str(DAYS), "-subj", "/CN=inflow",
         "-addext", f"subjectAltName=IP:{address},IP:127.0.0.1,DNS:localhost", "-addext", "extendedKeyUsage=serverAuth",
         "-keyout", str(key), "-out", str(cert)],
        capture_output=True, timeout=20,
    )
    if made.returncode:
        return None
    key.chmod(0o600)
    return cert, key


def _fresh(cert: Path) -> bool:
    return subprocess.run(["openssl", "x509", "-checkend", "86400", "-noout", "-in", str(cert)], capture_output=True, timeout=5).returncode == 0


class _Second(uvicorn.Server):
    """停止信号只由第一个入口来接。"""

    def capture_signals(self):
        return contextlib.nullcontext()


def run(port_: int, safe_port: int) -> None:
    """两个入口、同一个 app、同一个事件循环：拼屏这类只在内存里的东西两边都看得到。加密的开不了时，原来的照常。"""
    options = {"timeout_graceful_shutdown": 1}
    first = uvicorn.Server(uvicorn.Config("app.main:app", host="0.0.0.0", port=port_, **options))
    second = listener = None
    address = hosts.address()
    pair = certificate(address) if address else None
    if pair:
        listener = socket.socket()
        listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            listener.bind(("0.0.0.0", safe_port))
        except OSError:
            listener.close()
            pair = None
    if pair:
        os.environ["LIFELIST_SAFE_PORT"] = str(safe_port)
        second = _Second(uvicorn.Config("app.main:app", lifespan="off", ssl_certfile=pair[0], ssl_keyfile=pair[1], **options))
        print(f"手机要用麦克风：https://{address}:{safe_port}（第一次打开要点「继续访问」）")

    async def both() -> None:
        async def follow() -> None:
            while not first.started and not first.should_exit:
                await asyncio.sleep(0.05)
            if first.started:
                await second.serve(sockets=[listener])

        extra = asyncio.create_task(follow()) if second else None
        await first.serve()
        if extra:
            second.should_exit = True
            await extra

    asyncio.run(both())
