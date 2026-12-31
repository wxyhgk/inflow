"""两个人在一起、一家人，或者朋友：清单默认互相看得到，不想给看的自己藏起来。

加入要本人答应。只共享标题、进度和画面，不共享备注、遗憾程度和探索过程。
分开以后留成回忆：只剩分开之前的事，随时能藏起自己的，也能整个收起来不看。
"""

import sqlite3
from collections.abc import Iterable
from itertools import combinations

from .. import db, hooks
from ..errors import api_error, not_found
from . import neighbours, pairs, people, scenes, ties, users

MOST = {"couple": 2, "family": 12, "friends": 12}  # 越亲近的越靠前


def member(conn: sqlite3.Connection, bond_id: int, user_id: int, *states: str) -> sqlite3.Row:
    found = conn.execute(
        "SELECT m.*, b.kind, b.name FROM bond_members m JOIN bonds b ON b.id = m.bond_id"
        " WHERE m.bond_id = ? AND m.user_id = ?",
        (bond_id, user_id),
    ).fetchone()
    if found is None:
        raise not_found("关系")
    if states and found["state"] not in states:
        raise api_error(409, "bond_state", "现在不能这么做，请刷新看看。")
    return found


def _state(me: str, others: list[str]) -> str:
    """invited 等我答应，waiting 等对方答应，together 在一起，memory 已是回忆。"""
    if me != "together":
        return "invited" if me == "invited" else "memory"
    if "together" in others:
        return "together"
    return "waiting" if "invited" in others else "memory"


def _items(conn: sqlite3.Connection, me: sqlite3.Row) -> list[dict]:
    if me["state"] == "invited":
        return []  # 答应之前只看得到是谁在邀请
    rows = conn.execute(
        """SELECT i.id, i.title, i.status, i.completed_on, i.user_id AS by, h.item_id IS NOT NULL AS hidden
           FROM bond_members m JOIN items i ON i.user_id = m.user_id
           LEFT JOIN bond_hidden h ON h.bond_id = m.bond_id AND h.item_id = i.id
           WHERE m.bond_id = :bond AND m.state <> 'invited'
             AND (h.item_id IS NULL OR i.user_id = :me)
             AND (m.state = 'together' OR i.created_at <= m.since)
             AND (:here OR i.created_at <= :since)
           ORDER BY i.created_at, i.id""",
        {"bond": me["bond_id"], "me": me["user_id"], "here": me["state"] == "together", "since": me["since"]},
    ).fetchall()
    return [{**dict(r), "hidden": bool(r["hidden"]), "scene": scenes.of_item(conn, r["id"], r["title"])} for r in rows]


def view(conn: sqlite3.Connection, bond_id: int, user_id: int) -> dict:
    me = member(conn, bond_id, user_id)
    others = conn.execute(
        "SELECT user_id, state FROM bond_members WHERE bond_id = ? AND user_id <> ? ORDER BY since, user_id",
        (bond_id, user_id),
    ).fetchall()
    return {
        "id": bond_id,
        "kind": me["kind"],
        "name": me["name"],
        "state": _state(me["state"], [o["state"] for o in others]),
        "put_away": bool(me["put_away"]),
        "people": [{"user": users.public(conn, o["user_id"]), "state": o["state"]} for o in others],
        "items": _items(conn, me),
    }


def of(conn: sqlite3.Connection, user_id: int) -> list[dict]:
    rows = conn.execute("SELECT bond_id FROM bond_members WHERE user_id = ? ORDER BY bond_id", (user_id,)).fetchall()
    return [view(conn, r["bond_id"], user_id) for r in rows]


def between(conn: sqlite3.Connection, user_ids: Iterable[int]) -> str | None:
    """这几个人之间是什么关系：self 全是同一个人，couple、family、friends，或者 None（没说过）。

    后台规定过的先算；没有就看双方都答应、还在一起的。每两个人取最亲近的一种，
    几个人合起来取最远的那一种，有谁和谁没说过就是 None。
    """
    everyone = sorted(set(user_ids))
    if len(everyone) < 2:
        return "self" if everyone else None
    if told := ties.among(conn, everyone):
        return told
    marks = ", ".join("?" * len(everyone))
    found: dict[tuple[int, int], int] = {}
    kinds = list(MOST)
    for one, two, kind in conn.execute(
        f"""SELECT a.user_id, c.user_id, b.kind FROM bonds b
            JOIN bond_members a ON a.bond_id = b.id JOIN bond_members c ON c.bond_id = b.id AND c.user_id > a.user_id
            WHERE a.state = 'together' AND c.state = 'together' AND a.user_id IN ({marks}) AND c.user_id IN ({marks})""",
        (*everyone, *everyone),
    ):
        found[one, two] = min(kinds.index(kind), found.get((one, two), len(kinds)))
    far = max(found.get(pair, len(kinds)) for pair in combinations(everyone, 2))
    return kinds[far] if far < len(kinds) else None


def _ask(conn: sqlite3.Connection, bond_id: int, kind: str, user_id: int, person: int) -> None:
    if person == user_id or not users.is_real(conn, person):
        raise api_error(409, "real_people_only", "只能邀请现场的真人。")
    known = pairs.are_connected(conn, user_id, person)
    # 一家人和朋友可以在现场直接邀请；两个人在一起，得先已经认识
    if not known and (kind == "couple" or not people.is_here(person)):
        raise api_error(409, "not_connected", "先打个招呼，对方答应后再邀请。")
    if conn.execute("SELECT 1 FROM bond_members WHERE bond_id = ? AND user_id = ?", (bond_id, person)).fetchone():
        raise api_error(409, "already_in", "已经邀请过了。")
    count = conn.execute("SELECT COUNT(*) FROM bond_members WHERE bond_id = ?", (bond_id,)).fetchone()[0]
    if count >= MOST[kind]:
        raise api_error(409, "bond_full", f"最多 {MOST[kind]} 个人。")
    conn.execute(
        "INSERT INTO bond_members (bond_id, user_id, state, since) VALUES (?, ?, 'invited', ?)", (bond_id, person, db.now())
    )


def start(conn: sqlite3.Connection, user_id: int, kind: str, name: str, persons: list[int]) -> dict:
    if kind == "couple" and conn.execute(
        "SELECT 1 FROM bonds b JOIN bond_members a ON a.bond_id = b.id JOIN bond_members c ON c.bond_id = b.id"
        " WHERE b.kind = 'couple' AND a.user_id = ? AND c.user_id = ? AND a.state <> 'apart' AND c.state <> 'apart'",
        (user_id, persons[0]),
    ).fetchone():
        raise api_error(409, "already_in", "已经邀请过了。")
    now = db.now()
    bond_id = conn.execute("INSERT INTO bonds (kind, name, created_at) VALUES (?, ?, ?)", (kind, name, now)).lastrowid
    conn.execute(
        "INSERT INTO bond_members (bond_id, user_id, state, since) VALUES (?, ?, 'together', ?)", (bond_id, user_id, now)
    )
    for person in persons:
        _ask(conn, bond_id, kind, user_id, person)
    return view(conn, bond_id, user_id)


def invite(conn: sqlite3.Connection, user_id: int, bond_id: int, person: int) -> dict:
    _ask(conn, bond_id, member(conn, bond_id, user_id, "together")["kind"], user_id, person)
    return view(conn, bond_id, user_id)


def answer(conn: sqlite3.Connection, user_id: int, bond_id: int, accept: bool) -> dict | None:
    kind = member(conn, bond_id, user_id, "invited")["kind"]
    if accept:
        conn.execute(
            "UPDATE bond_members SET state = 'together', since = ? WHERE bond_id = ? AND user_id = ?",
            (db.now(), bond_id, user_id),
        )
        return view(conn, bond_id, user_id)
    if kind == "couple":
        conn.execute("DELETE FROM bonds WHERE id = ?", (bond_id,))
    else:
        conn.execute("DELETE FROM bond_members WHERE bond_id = ? AND user_id = ?", (bond_id, user_id))
    return None


def leave(conn: sqlite3.Connection, user_id: int, bond_id: int, hide_mine: bool) -> dict | None:
    """两个人里有一个离开，两边都成为回忆；一家人和朋友里只有离开的那个是。还没人答应过就直接撤回。"""
    me = member(conn, bond_id, user_id, "together")
    others = {p["state"] for p in view(conn, bond_id, user_id)["people"]}
    if others == {"invited"}:
        conn.execute("DELETE FROM bonds WHERE id = ?", (bond_id,))
        return None
    if hide_mine:
        conn.execute(
            "INSERT OR IGNORE INTO bond_hidden (bond_id, item_id) SELECT ?, id FROM items WHERE user_id = ?",
            (bond_id, user_id),
        )
    who = "" if me["kind"] == "couple" else " AND user_id = :me"
    conn.execute(
        f"UPDATE bond_members SET state = 'apart', since = :now WHERE bond_id = :bond AND state = 'together'{who}",
        {"now": db.now(), "bond": bond_id, "me": user_id},
    )
    return view(conn, bond_id, user_id)


def put_away(conn: sqlite3.Connection, user_id: int, bond_id: int, on: bool) -> dict:
    member(conn, bond_id, user_id, "together", "apart")
    conn.execute("UPDATE bond_members SET put_away = ? WHERE bond_id = ? AND user_id = ?", (on, bond_id, user_id))
    return view(conn, bond_id, user_id)


def hide(conn: sqlite3.Connection, user_id: int, bond_id: int, item_id: int, on: bool) -> dict:
    """自己的事给不给看，随时能改，分开以后也能。"""
    member(conn, bond_id, user_id, "together", "apart")
    if conn.execute("SELECT 1 FROM items WHERE id = ? AND user_id = ?", (item_id, user_id)).fetchone() is None:
        raise not_found("事情")
    if on:
        conn.execute("INSERT OR IGNORE INTO bond_hidden (bond_id, item_id) VALUES (?, ?)", (bond_id, item_id))
    else:
        conn.execute("DELETE FROM bond_hidden WHERE bond_id = ? AND item_id = ?", (bond_id, item_id))
    return view(conn, bond_id, user_id)


@hooks.on("neighbours_wanted")
def _next_door(conn: sqlite3.Connection, user_id: int, found: list[dict]) -> None:
    """在一起的人是最近的邻岛。只报每件事是哪一类；藏起来的不报，自己收起来的关系也不报。"""
    here = [b for b in of(conn, user_id) if b["state"] == "together" and not b["put_away"]]
    for bond in sorted(here, key=lambda b: list(MOST).index(b["kind"])):
        for person in bond["people"]:
            if person["state"] != "together":
                continue
            things = [
                {"id": i["id"], "icon": i["scene"]["icon"], "done": i["status"] == "done"}
                for i in bond["items"]
                if i["by"] == person["user"]["id"]
            ]
            tie, tie_id = bond["kind"], bond["id"]
            if tie == "friends":  # 地图上和普通连接一样叫 friend，点开去连接页；没打过招呼的就没有桥
                link = pairs.between(conn, user_id, person["user"]["id"])
                if link is None or link["status"] != "accepted":
                    continue
                tie, tie_id = "friend", link["id"]
            found.append(neighbours.one(person["user"], tie, tie_id, sum(t["done"] for t in things), things))
