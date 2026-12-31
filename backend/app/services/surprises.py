"""惊喜：包的人和收的人都不知道里面是什么，各自拆开才看到。

算法从大家互相开放的事里挑两件，合成一件小物。只是画面，没有接任何商家。
"""

import random
import secrets
import sqlite3

from .. import db
from ..errors import api_error, not_found
from . import bonds, users

FORMS = {
    "lantern": "一盏灯笼", "music_box": "一只八音盒", "snow_globe": "一颗水晶球", "paper_boat": "一只纸船",
    "tiny_house": "一间小房子", "kite": "一只风筝", "star": "一颗星星", "clock": "一只小钟",
}


def _choose(items: list[dict], dice: random.Random) -> list[dict]:
    """先挑两个人都有的那一类；没有就各挑一件；只有一个人写过就用他的。"""
    pairs = [(a, b) for a in items for b in items if a["by"] < b["by"]]
    alike = [(a, b) for a, b in pairs if a["scene"]["icon"] == b["scene"]["icon"]]
    if pairs:
        return list(dice.choice(alike or pairs))
    return dice.sample(items, min(2, len(items)))


def _view(conn: sqlite3.Connection, r: sqlite3.Row, user_id: int, shown: dict[int, dict]) -> dict:
    opened = {
        o["user_id"] for o in conn.execute("SELECT user_id FROM surprise_openings WHERE surprise_id = ?", (r["id"],))
    }
    inside = None
    if user_id in opened:
        # 后来藏起来或删掉的事，这里也跟着不见
        made_of = [
            {"title": item["title"], "by": item["by"], "icon": item["scene"]["icon"]}
            for item in map(shown.get, (r["one"], r["two"])) if item
        ]
        inside = {"form": r["form"], "name": FORMS[r["form"]], "seed": r["seed"], "made_of": made_of}
    return {
        "id": r["id"], "made_by": users.public(conn, r["made_by"]), "made_at": r["made_at"],
        "opened_by": sorted(opened), "inside": inside,
    }


def of_bond(conn: sqlite3.Connection, user_id: int, bond_id: int) -> list[dict]:
    me = bonds.member(conn, bond_id, user_id, "together", "apart")
    shown = {item["id"]: item for item in bonds.view(conn, bond_id, user_id)["items"] if not item["hidden"]}
    rows = conn.execute(
        "SELECT * FROM surprises WHERE bond_id = ? AND (? OR made_at <= ?) ORDER BY id",
        (bond_id, me["state"] == "together", me["since"]),
    ).fetchall()
    return [_view(conn, r, user_id, shown) for r in rows]


def wrap(conn: sqlite3.Connection, user_id: int, bond_id: int) -> dict:
    bond = bonds.view(conn, bond_id, user_id)
    if bond["state"] != "together":
        raise api_error(409, "not_together", "要先在一起，才能准备惊喜。")
    waiting = [s for s in of_bond(conn, user_id, bond_id) if not {p["user"]["id"] for p in bond["people"]} & set(s["opened_by"])]
    if waiting:
        raise api_error(409, "still_wrapped", "上一份惊喜还没有人拆开。")
    items = [item for item in bond["items"] if not item["hidden"]]
    if not items:
        raise api_error(409, "nothing_yet", "先写下一件事，才有东西可以做成惊喜。")
    seed = secrets.randbelow(1 << 31)
    dice = random.Random(seed)
    one, two = ([item["id"] for item in _choose(items, dice)] + [None])[:2]
    conn.execute(
        "INSERT INTO surprises (bond_id, made_by, form, seed, one, two, made_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (bond_id, user_id, dice.choice(list(FORMS)), seed, one, two, db.now()),
    )
    return of_bond(conn, user_id, bond_id)[-1]


def unwrap(conn: sqlite3.Connection, user_id: int, bond_id: int, surprise_id: int) -> dict:
    if surprise_id not in {s["id"] for s in of_bond(conn, user_id, bond_id)}:
        raise not_found("惊喜")
    conn.execute("INSERT OR IGNORE INTO surprise_openings (surprise_id, user_id) VALUES (?, ?)", (surprise_id, user_id))
    return next(s for s in of_bond(conn, user_id, bond_id) if s["id"] == surprise_id)
