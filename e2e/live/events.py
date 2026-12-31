"""另一个进程（MCP）记一件事，开着的页面马上收到通知。"""

import asyncio
import sys
import threading

import httpx
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from service import ROOT, running, until, workspace


def listen(base: str, got: list) -> None:
    try:
        with httpx.stream("GET", base + "/api/events", timeout=20, trust_env=False) as stream:
            for line in stream.iter_lines():
                got.append(line)
    except httpx.HTTPError:
        pass  # 服务停止时断开


async def record(env: dict) -> dict:
    server = StdioServerParameters(command=sys.executable, args=["-m", "app.mcp_server"], cwd=ROOT / "backend", env=env)
    async with stdio_client(server) as (read, write), ClientSession(read, write) as session:
        await session.initialize()
        return (await session.call_tool("record_done", {"title": "在海边等到了一次日落"})).structuredContent


with workspace() as env, running(env) as base:
    got: list[str] = []
    threading.Thread(target=listen, args=(base, got), daemon=True).start()
    until(lambda: got, "事件流接通")
    assert asyncio.run(record(env))["scene"]["icon"] == "sea"
    until(lambda: "event: change" in got, "改动通知")
    print("✓ 别的进程一写入，页面就收到通知")
