import asyncio
import os
import sys

import pytest

pytest.importorskip("mcp")

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

from app import abilities, config


def talk(steps):
    """真的启动一个 MCP 子进程，用官方客户端和它对话。"""

    async def run():
        server = StdioServerParameters(
            command=sys.executable,
            args=["-B", "-m", "app.mcp_server"],
            cwd=config.ROOT / "backend",
            env=dict(os.environ),
        )
        async with stdio_client(server) as (read, write), ClientSession(read, write) as session:
            await session.initialize()
            return await steps(session)

    return asyncio.run(asyncio.wait_for(run(), 30))


def test_every_ability_becomes_a_tool_without_internal_parameters():
    async def steps(session):
        return (await session.list_tools()).tools

    tools = {t.name: t for t in talk(steps)}
    assert set(tools) == {a.name for a in abilities.load()} >= {"record_done", "add_wish", "read_tree"}
    assert set(tools["record_done"].inputSchema["properties"]) == {"title", "note"}
    assert tools["read_tree"].annotations.readOnlyHint and not tools["record_done"].annotations.readOnlyHint


def test_a_recorded_moment_shows_up_on_the_tree_and_in_the_app(client):
    async def steps(session):
        before = await session.call_tool("read_tree", {})
        added = await session.call_tool("record_done", {"title": "第一次一个人爬上了山顶"})
        after = await session.call_tool("read_tree", {})
        return before.structuredContent, added, after.structuredContent

    before, added, after = talk(steps)
    assert not added.isError
    assert after["count"] == before["count"] + 1
    assert after["items"][-1]["title"] == "第一次一个人爬上了山顶"
    assert "第一次一个人爬上了山顶" in {i["title"] for i in client.get("/api/items").json()["items"]}


def test_service_rules_come_back_as_readable_errors():
    async def steps(session):
        return await session.call_tool("record_done", {"title": "   "})

    result = talk(steps)
    assert result.isError and "不能为空" in result.content[0].text


def test_duplicate_names_are_refused():
    abilities.load()
    with pytest.raises(RuntimeError):

        @abilities.ability("重名")
        def read_tree(conn, user_id):
            return {}


def test_support_comes_first_and_nothing_is_recorded(client):
    async def steps(session):
        return await session.call_tool("record_done", {"title": "不想活了"})

    before = client.get("/api/items").json()["summary"]
    result = talk(steps)
    assert result.isError and "12356" in result.content[0].text
    refused = client.post("/api/items", json={"title": "不想活了", "status": "done"})
    assert (refused.status_code, refused.json()["detail"]["code"]) == (422, "support_notice")
    assert client.get("/api/items").json()["summary"] == before
