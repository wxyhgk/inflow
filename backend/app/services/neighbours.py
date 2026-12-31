"""首页地图上的邻岛：已经连接的人，以及别的功能报上来的更亲近的人（现在是「在一起」）。

普通连接只给名字和做成了几件；更亲近的才给每件事是哪一类。标题一律不给。
"""

import sqlite3

from .. import hooks
from . import connections


def _done(conn: sqlite3.Connection, user_id: int) -> int:
    return conn.execute("SELECT COUNT(*) FROM items WHERE user_id = ? AND status = 'done'", (user_id,)).fetchone()[0]


def one(user: dict, tie: str, tie_id: int, count: int, things: list[dict] | None = None) -> dict:
    return {"id": user["id"], "name": user["display_name"], "tie": tie, "tie_id": tie_id, "count": count, "things": things}


def of(conn: sqlite3.Connection, user_id: int) -> list[dict]:
    """越亲近的越靠前，每个人只出现一次。"""
    found: list[dict] = []
    hooks.emit("neighbours_wanted", conn, user_id=user_id, found=found)
    for link in connections.list_connections(conn, user_id):
        if link["status"] == "accepted":
            found.append(one(link["other"], "friend", link["id"], _done(conn, link["other"]["id"])))
    seen: set[int] = set()
    return [n for n in found if not (n["id"] in seen or seen.add(n["id"]))]
