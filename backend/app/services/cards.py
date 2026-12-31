"""交换名片：两边都点了，才看得到对方写的那一句。

名片和交换记录只是一个 JSON 文件，放在数据库旁边，不进数据库。
内容只给换过的那个人：不写日志，不进后台，不上大屏，不发给任何 AI。
"""

import json
import os
import sqlite3
import threading
from collections.abc import Iterator
from contextlib import contextmanager

from .. import config, db, hooks
from ..errors import not_found
from . import neighbours, pairs, people, users

MOST = 80
EMPTY = {"cards": [], "swaps": []}
_writing = threading.Lock()


def _file():
    return config.db_path().parent / "cards.json"


def _read() -> dict:
    try:
        return json.loads(_file().read_text(encoding="utf-8"))
    except FileNotFoundError:
        return EMPTY


def _write(book: dict) -> None:
    draft = _file().with_suffix(".tmp")
    draft.unlink(missing_ok=True)
    with os.fdopen(os.open(draft, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as f:
        f.write(json.dumps(book, ensure_ascii=False, indent=2) + "\n")
    os.replace(draft, _file())


def _joined(conn: sqlite3.Connection, user_id: int) -> str | None:
    """哪一刻加入的，主人是空串，没有这个人是 None。编号会重新用，靠它分清是不是同一个人，和 ties.py 一样。"""
    if not users.is_real(conn, user_id):
        return None
    found = conn.execute("SELECT created_at FROM guests WHERE user_id = ?", (user_id,)).fetchone()
    return found["created_at"] if found else ""


@contextmanager
def _book(conn: sqlite3.Connection) -> Iterator[dict]:
    """打开、改、存回去，一次只有一个人在改。已经不在的人，连同他的名片和交换都不留在文件里。"""
    with _writing:
        before = _read()
        now: dict[int, str | None] = {}

        def still(person: dict) -> bool:
            if person["id"] not in now:
                now[person["id"]] = _joined(conn, person["id"])
            return now[person["id"]] == person["joined"]

        book = {
            "cards": [dict(c) for c in before["cards"] if still(c)],
            "swaps": [{**s, "told": [*s["told"]]} for s in before["swaps"] if still(s["asker"]) and still(s["asked"])],
        }
        yield book
        if book != before:
            _write(book)


def _ring(conn: sqlite3.Connection) -> None:
    """名片不在数据库里，页面却是靠数据库的变化得知有新消息的（见 routers/events.py）。碰一下没人用的编号，让它们重新读。"""
    now = conn.execute("PRAGMA application_id").fetchone()[0]
    conn.execute(f"PRAGMA application_id = {(now + 1) % (1 << 30)}")


def _person(conn: sqlite3.Connection, user_id: int) -> dict:
    return {"id": user_id, "joined": _joined(conn, user_id)}


def _text(book: dict, user_id: int) -> str | None:
    return next((c["text"] for c in book["cards"] if c["id"] == user_id), None)


def _put(conn: sqlite3.Connection, book: dict, user_id: int, text: str) -> None:
    book["cards"] = [c for c in book["cards"] if c["id"] != user_id] + [{**_person(conn, user_id), "text": " ".join(text.split())}]


def _between(book: dict, a: int, b: int) -> dict | None:
    return next((s for s in book["swaps"] if {s["asker"]["id"], s["asked"]["id"]} == {a, b}), None)


def _seen_by(conn: sqlite3.Connection, book: dict, swap: dict, me: int) -> dict | None:
    """这条记录在我这边是什么样子。没换成之前，不带对方写的字，连他写没写过也不说。"""
    asked_me = swap["asked"]["id"] == me
    other = swap["asker" if asked_me else "asked"]["id"]
    entry = {"user": users.public(conn, other), "at": swap["at"], "told": me in swap["told"]}
    match swap["state"]:
        case "swapped":
            return {**entry, "state": "swapped", "text": _text(book, other) or ""}
        case "asked":
            return {**entry, "state": "asking" if asked_me else "waiting"}
        case "refused" if not asked_me:
            return {**entry, "state": "declined"}
    return None


def every(conn: sqlite3.Connection, me: int) -> dict:
    with _book(conn) as book:
        mine = [_seen_by(conn, book, s, me) for s in book["swaps"] if me in (s["asker"]["id"], s["asked"]["id"])]
        return {
            "mine": {"user": users.public(conn, me), "text": _text(book, me)},
            "people": sorted(filter(None, mine), key=lambda e: e["at"], reverse=True),
        }


def write(conn: sqlite3.Connection, me: int, text: str) -> dict:
    with _book(conn) as book:
        _put(conn, book, me, text)
    _ring(conn)
    return {"user": users.public(conn, me), "text": " ".join(text.split())}


def _can_ask(conn: sqlite3.Connection, me: int, other: int) -> bool:
    """得在现场，或者已经认识。"""
    return people.is_here(other) or pairs.are_connected(conn, me, other) or other in {n["id"] for n in neighbours.of(conn, me)}


def offer(conn: sqlite3.Connection, me: int, other: int, text: str | None = None) -> dict:
    """我愿意给。对方先点过，就换成了；没点过，就去问他。

    自己、虚构人物、没有的编号、不在场也不认识的人，回答都一样，猜不出编号后面有没有人。
    """
    with _book(conn) as book:
        swap = _between(book, me, other)
        if me == other or not users.is_real(conn, other) or not (swap or _can_ask(conn, me, other)):
            raise not_found("这个人")
        if text is not None:
            _put(conn, book, me, text)
        mine = swap is not None and swap["asker"]["id"] == me
        if swap and swap["state"] == "asked" and not mine:
            swap.update(state="swapped", at=db.now(), told=[])
        elif swap and mine and swap["state"] == "back":  # 收回过又来：对方看得到，但不再弹
            swap.update(state="asked", at=db.now())
        elif swap is None or (not mine and swap["state"] in ("refused", "back")):  # 说过不用了的人，自己可以改主意
            if swap:
                book["swaps"].remove(swap)
            swap = {"asker": _person(conn, me), "asked": _person(conn, other), "state": "asked", "at": db.now(), "told": []}
            book["swaps"].append(swap)
        entry = _seen_by(conn, book, swap, me)
    _ring(conn)
    return entry


@contextmanager
def _ours(conn: sqlite3.Connection, me: int, other: int, *states: str) -> Iterator[tuple[dict, dict]]:
    """我和他之间、我看得到的那一条。"""
    with _book(conn) as book:
        swap = _between(book, me, other)
        entry = swap and _seen_by(conn, book, swap, me)
        if not entry or entry["state"] not in states:
            raise not_found("交换")
        yield book, swap


def refuse(conn: sqlite3.Connection, me: int, other: int) -> None:
    with _ours(conn, me, other, "asking") as (_, swap):
        swap["state"] = "refused"
    _ring(conn)


def told(conn: sqlite3.Connection, me: int, other: int) -> None:
    """提示弹过了，或者换到的那张看过了，不再弹第二次。"""
    with _ours(conn, me, other, "asking", "swapped") as (_, swap):
        if me not in swap["told"]:
            swap["told"].append(me)


def take_back(conn: sqlite3.Connection, me: int, other: int) -> None:
    """收回：换成了的，两边都看不到了；还在等的，不再等。"""
    with _ours(conn, me, other, "waiting", "swapped") as (book, swap):
        if swap["state"] == "asked" and swap["told"]:
            swap["state"] = "back"  # 记着弹过，免得反复收回再问，一直弹
        else:
            book["swaps"].remove(swap)
    _ring(conn)


@hooks.on("person_left")
def _forget(conn: sqlite3.Connection, user_id: int) -> None:
    with _book(conn):
        pass


@hooks.on("demo_reset")
def _start_over(conn: sqlite3.Connection) -> None:
    with _writing:
        _file().unlink(missing_ok=True)
