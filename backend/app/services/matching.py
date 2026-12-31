"""匹配：想做的事和需求都相同，且双方都主动开启。"""

import sqlite3

from .. import db, hooks
from ..catalog import activity_tag, need_tag
from ..errors import api_error
from . import explorations, pairs, users

RULE = "只有想做的事和内心的需求都相同，而且双方都主动开启了匹配，才会出现在这里。没有合适的人时，不会用别人凑数。"


def _profile(r: sqlite3.Row) -> dict:
    return {
        "id": r["id"],
        "exploration_id": r["exploration_id"],
        "activity": activity_tag(r["activity_key"]),
        "need": need_tag(r["need_key"]),
        "share_note": r["share_note"],
        "active": bool(r["active"]),
    }


def _find_profile(conn, user_id: int, activity_key: str, need_key: str) -> dict | None:
    r = conn.execute(
        "SELECT * FROM match_profiles WHERE user_id = ? AND activity_key = ? AND need_key = ?",
        (user_id, activity_key, need_key),
    ).fetchone()
    return _profile(r) if r else None


def _open_exploration(conn, user_id: int, exploration_id: int) -> dict:
    exploration = explorations.get(conn, user_id, exploration_id)
    if exploration["support_notice"]:
        raise api_error(409, "support_first", "现在先照顾好自己，匹配可以以后再说。")
    return exploration


def get_profiles(conn: sqlite3.Connection, user_id: int) -> list[dict]:
    found = conn.execute("SELECT * FROM match_profiles WHERE user_id = ? ORDER BY id DESC", (user_id,))
    return [_profile(r) for r in found]


def save_profile(
    conn: sqlite3.Connection, user_id: int, exploration_id: int, share_note: str, active: bool
) -> dict:
    exploration = _open_exploration(conn, user_id, exploration_id)

    if not active:
        # 即使清单里的活动后来改了或清空了，也必须能关掉已经开启的匹配。
        closed = conn.execute(
            "UPDATE match_profiles SET active = 0, share_note = ? WHERE user_id = ? AND exploration_id = ? RETURNING *",
            (share_note, user_id, exploration_id),
        ).fetchall()
        if closed:
            return _profile(closed[0])

    if exploration["status"] != "confirmed":
        raise api_error(409, "not_confirmed", "请先完成探索，并确认你的需求。")
    item = conn.execute("SELECT status FROM items WHERE id = ?", (exploration["item_id"],)).fetchone()
    if item["status"] == "done":
        raise api_error(409, "item_done", "这件事已经完成了，不用再为它找同伴。")
    activity_key = exploration["activity_key"]
    if not activity_key:
        raise api_error(409, "activity_required", "请先在清单里为这件事选择一个活动，才能找到想做同一件事的人。")
    need_key = exploration["confirmed_need"]["key"]

    # 活动改过之后，不能让旧活动的匹配继续悄悄开着。
    conn.execute(
        "DELETE FROM match_profiles WHERE user_id = ? AND exploration_id = ? AND NOT (activity_key = ? AND need_key = ?)",
        (user_id, exploration_id, activity_key, need_key),
    )
    conn.execute(
        """INSERT INTO match_profiles (user_id, exploration_id, activity_key, need_key, share_note, active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (user_id, activity_key, need_key) DO UPDATE SET
             exploration_id = excluded.exploration_id,
             share_note = excluded.share_note,
             active = excluded.active""",
        (user_id, exploration_id, activity_key, need_key, share_note, int(active), db.now()),
    )
    return _find_profile(conn, user_id, activity_key, need_key)


def find_matches(conn: sqlite3.Connection, user_id: int, exploration_id: int) -> dict:
    exploration = _open_exploration(conn, user_id, exploration_id)
    profile = None
    if exploration["status"] == "confirmed" and exploration["activity_key"]:
        profile = _find_profile(
            conn, user_id, exploration["activity_key"], exploration["confirmed_need"]["key"]
        )

    matches = []
    if profile and profile["active"]:
        found = conn.execute(
            """SELECT m.user_id, m.share_note FROM match_profiles m
               WHERE m.activity_key = ? AND m.need_key = ? AND m.active = 1 AND m.user_id <> ?
               ORDER BY m.user_id""",
            (profile["activity"]["key"], profile["need"]["key"], user_id),
        ).fetchall()
        matches = [
            {
                "user": users.public(conn, r["user_id"]),
                "activity": profile["activity"],
                "need": profile["need"],
                "share_note": r["share_note"],
                "twin_available": users.twin_available(conn, r["user_id"]),
                "real": users.is_real(conn, r["user_id"]),
                "connection": pairs.between(conn, user_id, r["user_id"]),
            }
            for r in found
        ]
    return {"profile": profile, "matches": matches, "rule": RULE, "simulated": True}


def is_match(
    conn: sqlite3.Connection, user_id: int, other_id: int, activity_key: str, need_key: str
) -> bool:
    if user_id == other_id:
        return False
    active = conn.execute(
        """SELECT COUNT(*) FROM match_profiles
           WHERE user_id IN (?, ?) AND activity_key = ? AND need_key = ? AND active = 1""",
        (user_id, other_id, activity_key, need_key),
    ).fetchone()[0]
    return active == 2


@hooks.on("item_changed")
def _stop(conn: sqlite3.Connection, item_id: int, user_id: int, done: bool, same_wish: bool) -> None:
    """已不是「同一件想做的事」：停止匹配，由本人重新开启。"""
    if done or not same_wish:
        conn.execute(
            "UPDATE match_profiles SET active = 0 WHERE user_id = ?"
            " AND exploration_id IN (SELECT id FROM explorations WHERE item_id = ?)",
            (user_id, item_id),
        )
