"""说：本机 Ollama 里的对话模型。只用存在本机的，绝不用名字带 cloud 的远端模型。"""

import asyncio
import json
import os
import time
from collections.abc import AsyncIterator

import httpx

from ..errors import api_error
from . import switch

URL = "http://127.0.0.1:11434"
# 按顺序用第一个已经下载好的；装了千问会自动换过去
PREFERRED = ("qwen3:4b", "qwen3:8b", "qwen3:latest", "qwen3:1.7b", "minicpm5:2b")
FIRST_WORD = 90  # 第一次要加载模型
BETWEEN_WORDS = 15
MAX_SECONDS = 60  # 从第一个字算起
OPTIONS = {"temperature": 0.3, "num_predict": 160, "num_ctx": 4096}

_found: tuple[float, str] | None = None


def _missing(why: str):
    return api_error(501, "no_chat_model", f"这台电脑上的对话模型用不了：{why}。")


def _client() -> httpx.AsyncClient:
    # 只连本机的 http，不需要证书；加载证书会在事件循环里白白卡住几十毫秒
    return httpx.AsyncClient(base_url=URL, trust_env=False, verify=False, timeout=httpx.Timeout(FIRST_WORD, connect=3))


def choose(models: list[dict]) -> str | None:
    local = {m["name"] for m in models if not m.get("remote_host") and not m["name"].endswith("cloud")}
    wanted = os.environ.get("LIFELIST_CHAT_MODEL")
    return next((name for name in ((wanted,) if wanted else PREFERRED) if name in local), None)


async def model() -> str:
    """找到能用的模型；结果记一分钟，不必每句话都查。"""
    global _found
    if not switch.on():
        raise api_error(501, "no_chat_model", "还没有接入对话模型。")
    if _found and time.monotonic() - _found[0] < 60:
        return _found[1]
    try:
        async with _client() as http:
            listed = (await http.get("/api/tags", timeout=10)).raise_for_status().json()["models"]
    except (httpx.HTTPError, ValueError, KeyError):
        raise _missing("Ollama 没有在运行") from None
    name = choose(listed)
    if name is None:
        raise _missing("Ollama 里没有合适的模型")
    _found = (time.monotonic(), name)
    return name


async def run(name: str, messages: list[dict]) -> AsyncIterator[str]:
    """逐段给出文字。调用方停止读取时连接随之关闭，Ollama 会停止生成。"""
    body = {
        "model": name, "messages": messages, "stream": True, "think": False, "keep_alive": "2h", "options": OPTIONS,
    }
    try:
        async with _client() as http, http.stream("POST", "/api/chat", json=body) as reply:
            if reply.status_code != 200:
                raise _missing(f"模型没有启动（{reply.status_code}）")
            lines, stop_at = reply.aiter_lines(), None
            while line := await asyncio.wait_for(anext(lines, ""), BETWEEN_WORDS if stop_at else FIRST_WORD):
                part = json.loads(line)
                if "error" in part:
                    raise _missing("模型中途出错")
                if text := part.get("message", {}).get("content"):
                    yield text
                stop_at = stop_at or time.monotonic() + MAX_SECONDS
                if time.monotonic() > stop_at:
                    return
    except (httpx.HTTPError, ValueError, TimeoutError):
        raise api_error(504, "talk_timeout", "它想得太久了，请再说一遍。") from None


def warm() -> None:
    """只加载，不生成。"""
    async def load() -> None:
        async with _client() as http:
            await http.post("/api/generate", json={"model": await model(), "keep_alive": "2h"}, timeout=180)

    try:
        asyncio.run(load())
    except Exception:  # noqa: BLE001
        pass
