"""只接受发往本机的请求，挡住 DNS 重绑定；局域网模式下再放行内网地址和 .local 名字。"""

import ipaddress
import os
import socket
import subprocess

from starlette.responses import PlainTextResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from . import config

LOCAL = {"127.0.0.1", "localhost", "testserver"}


def allowed(host: str) -> bool:
    name = host.rsplit(":", 1)[0] if host.count(":") == 1 else host
    if name in LOCAL:
        return True
    if not config.lan():
        return False
    try:
        address = ipaddress.ip_address(name)
    except ValueError:
        return name.lower().rstrip(".").endswith(".local")
    return address.is_private or address.is_link_local


def address() -> str | None:
    """这台电脑在 Wi-Fi 或网线上的 IP。只问实体网卡（en0、en1……）：开着 VPN 时，默认出口的地址别人连不上。

    用 IP 不用 .local，安卓才认得。
    """
    for _, name in socket.if_nameindex():
        if not name.startswith("en"):
            continue
        try:
            found = subprocess.run(["ipconfig", "getifaddr", name], capture_output=True, text=True, timeout=2).stdout.strip()
        except (OSError, subprocess.TimeoutExpired):
            return None
        if found and allowed(found):
            return found
    return None


def lan_url(port: int | None) -> str | None:
    """别的设备要打开的网址；没开局域网，或者没连 Wi-Fi，就没有。"""
    here = address() if config.lan() else None
    port = int(os.environ.get("LIFELIST_PORT") or 0) or port  # 从加密的入口问，也给大家都能直接打开的那个
    return here and f"http://{here}:{port or 80}"


class LocalOnly:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            host = next((v.decode("latin-1") for k, v in scope["headers"] if k == b"host"), "")
            if not allowed(host):
                await PlainTextResponse("这个地址不能访问。", status_code=400)(scope, receive, send)
                return
        await self.app(scope, receive, send)
