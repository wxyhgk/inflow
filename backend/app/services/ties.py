"""主人在后台规定的关系：谁和谁是情侣、家人、朋友。

只是一个 JSON 文件，放在数据库旁边，不进数据库。它只决定几块屏拼成什么画面、彼此怎么称呼，
不会让任何人看到别人的清单；互相看清单仍要本人答应，见 bonds.py。
"""

import json
import os
import sqlite3
import threading

from .. import config
from ..errors import api_error, not_found
from . import users

MOST = {"couple": 2, "family": 12, "friends": 12}
_writing = threading.Lock()


def _file():
    return config.db_path().parent / "ties.json"


def _read() -> list[dict]:
    try:
        return json.loads(_file().read_text(encoding="utf-8"))
    except FileNotFoundError:
        return []


def _write(ties: list[dict]) -> None:
    draft = _file().with_suffix(".tmp")
    draft.write_text(json.dumps(ties, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(draft, _file())


def _joined(conn: sqlite3.Connection, user_id: int) -> str | None:
    """哪一刻加入的，主人是空串，没有这个人是 None。恢复演示数据后编号会重新用，靠它分清是不是同一个人。"""
    if not users.is_real(conn, user_id):
        return None
    found = conn.execute("SELECT created_at FROM guests WHERE user_id = ?", (user_id,)).fetchone()
    return found["created_at"] if found else ""


def _good(conn: sqlite3.Connection) -> list[dict]:
    """人都还在的那些。"""
    return [t for t in _read() if all(_joined(conn, p["id"]) == p["joined"] for p in t["people"])]


def _view(conn: sqlite3.Connection, tie: dict) -> dict:
    return {"id": tie["id"], "kind": tie["kind"], "people": [users.public(conn, p["id"]) for p in tie["people"]]}


def every(conn: sqlite3.Connection) -> list[dict]:
    return [_view(conn, t) for t in reversed(_good(conn))]


def set_kind(conn: sqlite3.Connection, kind: str, persons: list[int]) -> dict:
    """同样这几个人再定一次，就是改。"""
    chosen = sorted(set(persons))
    if len(chosen) < 2:
        raise api_error(422, "need_two", "至少选两个人。")
    if len(chosen) > MOST[kind]:
        raise api_error(422, "too_many", f"最多 {MOST[kind]} 个人。")
    joined = [_joined(conn, p) for p in chosen]
    if None in joined:
        raise not_found("这个人")
    with _writing:
        now = _good(conn)
        kept = [t for t in now if [p["id"] for p in t["people"]] != chosen]
        # 名字只是给打开文件的人看的
        people = [{"id": p, "name": users.public(conn, p)["display_name"], "joined": j} for p, j in zip(chosen, joined)]
        tie = {"id": max((t["id"] for t in now), default=0) + 1, "kind": kind, "people": people}
        _write([*kept, tie])
    return _view(conn, tie)


def drop(tie_id: int) -> None:
    with _writing:
        now = _read()
        kept = [t for t in now if t["id"] != tie_id]
        if len(kept) == len(now):
            raise not_found("关系")
        _write(kept)


def among(conn: sqlite3.Connection, user_ids: list[int]) -> str | None:
    """这几个人都在同一条关系里时，是哪一种；几种都有时情侣先，再家人、朋友。"""
    asked = set(user_ids)
    if len(asked) < 2:
        return None
    kinds = {t["kind"] for t in _good(conn) if asked <= {p["id"] for p in t["people"]}}
    return next((k for k in MOST if k in kinds), None)
