import sqlite3
from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Request

from . import config, db
from .errors import api_error
from .services import people

COOKIE = "lifelist_person"
HEADER = "X-LifeList-Person"


def get_conn() -> Iterator[sqlite3.Connection]:
    conn = db.connect()
    try:
        yield conn
        conn.commit()
    except BaseException:
        conn.rollback()
        raise
    finally:
        conn.close()


# scope="function"：在响应发出之前提交，前端紧接着的读取才不会看到旧数据。
Conn = Annotated[sqlite3.Connection, Depends(get_conn, scope="function")]


def owner(conn: sqlite3.Connection) -> int:
    """这台电脑的主人：没有加入过的本机请求、MCP 和板子都算作他。"""
    found = conn.execute("SELECT id FROM users WHERE is_me = 1").fetchone()
    if found is None:
        raise api_error(503, "no_demo_data", "演示数据还没有准备好，请重置演示。")
    return found["id"]


def on_this_computer(request: Request) -> bool:
    return not config.lan() or (request.client is not None and request.client.host in ("127.0.0.1", "::1"))


def who(request: Request, conn: sqlite3.Connection) -> int | None:
    """App 用请求头带令牌，网页用 cookie。令牌失效（例如演示被重置）时要重新加入，不能变成主人。"""
    token = request.headers.get(HEADER) or request.cookies.get(COOKIE)
    if token:
        return people.by_token(conn, token)
    return owner(conn) if on_this_computer(request) else None


def get_me(request: Request, conn: Conn) -> int:
    found = who(request, conn)
    if found is None:
        raise api_error(401, "join_first", "先告诉大家怎么称呼你。")
    people.here(found)
    return found


def owner_only(request: Request, conn: Conn) -> None:
    if not on_this_computer(request) or who(request, conn) != owner(conn):
        raise api_error(403, "owner_only", "只有这台电脑的主人能这么做。")


Me = Annotated[int, Depends(get_me, scope="function")]
