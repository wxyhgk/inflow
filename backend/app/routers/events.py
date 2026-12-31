import asyncio
from collections.abc import AsyncIterator

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from .. import db
from ..deps import who
from ..errors import api_error
from ..services import people

router = APIRouter(tags=["events"])
POLL = 0.25
HEARTBEAT = 15


async def changes(request: Request, me: int | None = None) -> AsyncIterator[str]:
    """数据库每有别处提交就推一次 change，内容由页面自己重新读取。

    data_version 由 SQLite 维护，任何连接、任何进程（例如 MCP）写入都会变，不需要额外的消息队列。
    """
    conn = db.connect()
    try:
        seen = conn.execute("PRAGMA data_version").fetchone()[0]
        yield "retry: 1000\n\n"
        quiet = 0.0
        while not await request.is_disconnected():
            await asyncio.sleep(POLL)
            quiet += POLL
            if me:
                people.here(me)  # 页面开着就算在场
            now = conn.execute("PRAGMA data_version").fetchone()[0]
            if now != seen:
                seen, quiet = now, 0.0
                yield "event: change\ndata: {}\n\n"
            elif quiet >= HEARTBEAT:
                quiet = 0.0
                yield ": 还在\n\n"
    finally:
        conn.close()


@router.get("/events")
async def events(request: Request):
    conn = db.connect()
    try:
        me = who(request, conn)
    finally:
        conn.close()
    if me is None:
        raise api_error(401, "join_first", "先告诉大家怎么称呼你。")
    return StreamingResponse(changes(request, me), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})
