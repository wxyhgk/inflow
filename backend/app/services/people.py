"""现场的真人：输入名字就加入，同一个 Wi-Fi 里能互相看见。

别人只看得到名字和做成了几件事，看不到写了什么。要说话得对方先答应。
"""

import hashlib
import secrets
import sqlite3
import time

from .. import db, hooks
from ..errors import api_error
from . import pairs, scenes, users

HERE = 45  # 这么多秒没有动静就算离开
FULL = 300
_seen: dict[int, float] = {}  # 只在内存里：记进数据库会让每个人的页面不停刷新


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def join(conn: sqlite3.Connection, name: str) -> tuple[dict, str]:
    if conn.execute("SELECT COUNT(*) FROM guests").fetchone()[0] >= FULL:
        raise api_error(503, "full", "现场的人太多了，请稍后再来。")
    token = secrets.token_urlsafe(24)
    user_id = conn.execute(
        "INSERT INTO users (display_name, city, bio, avatar_hue, is_fictional) VALUES (?, '', '', ?, 0)",
        (name, secrets.randbelow(360)),
    ).lastrowid
    conn.execute(
        "INSERT INTO guests (user_id, token_hash, created_at) VALUES (?, ?, ?)", (user_id, digest(token), db.now())
    )
    here(user_id)
    return users.public(conn, user_id), token


def rename(conn: sqlite3.Connection, user_id: int, name: str) -> dict:
    """只换名字：清单、令牌和链接都不变。"""
    if conn.execute("UPDATE users SET display_name = ? WHERE id = ? AND is_fictional = 0", (name, user_id)).rowcount == 0:
        raise api_error(403, "not_a_guest", "这台电脑主人的名字不能改。")
    return users.public(conn, user_id)


def leave(conn: sqlite3.Connection, user_id: int) -> None:
    """带走自己的一切：清单、照片登记、对话都随外键删除。"""
    if conn.execute("DELETE FROM users WHERE id = ? AND is_fictional = 0", (user_id,)).rowcount == 0:
        raise api_error(403, "not_a_guest", "这是演示用的虚构人物，不能删除。")
    _seen.pop(user_id, None)
    hooks.emit("person_left", conn, user_id=user_id)


def by_token(conn: sqlite3.Connection, token: str) -> int | None:
    """加入时拿到的令牌，或者用自己的链接在另一台设备上打开时拿到的。"""
    found = conn.execute(
        "SELECT user_id FROM guests WHERE token_hash = ?1 UNION ALL SELECT user_id FROM passes WHERE token_hash = ?1",
        (digest(token),),
    ).fetchone()
    return found["user_id"] if found else None


def here(user_id: int) -> None:
    _seen[user_id] = time.monotonic()


def is_here(user_id: int) -> bool:
    return time.monotonic() - _seen.get(user_id, float("-inf")) < HERE


def guests(conn: sqlite3.Connection) -> list[dict]:
    """进来过、还没离开的人，新来的在前。只有名字、件数和在不在，不带写了什么。"""
    found = conn.execute(
        "SELECT g.user_id AS id, COUNT(i.id) AS count FROM guests g"
        " LEFT JOIN items i ON i.user_id = g.user_id AND i.status = 'done' GROUP BY g.user_id ORDER BY g.user_id DESC"
    ).fetchall()
    return [{"user": users.public(conn, r["id"]), "count": r["count"], "here": is_here(r["id"])} for r in found]


def _wishes(conn: sqlite3.Connection, user_id: int) -> set[str]:
    rows = conn.execute("SELECT id, title FROM items WHERE user_id = ? AND status = 'open'", (user_id,)).fetchall()
    return {scenes.of_item(conn, r["id"], r["title"])["icon"] for r in rows} - {scenes.FALLBACK}


def nearby(conn: sqlite3.Connection, user_id: int) -> dict:
    present = [i for i in list(_seen) if is_here(i) and i != user_id and users.is_real(conn, i)]
    mine = _wishes(conn, user_id)
    people = []
    for other in sorted(present):
        lamps = conn.execute(
            # 对我藏起来的不算：和邻岛上的件数一减，就知道藏了几件
            """SELECT COUNT(*) FROM items WHERE user_id = ? AND status = 'done' AND id NOT IN (
                   SELECT h.item_id FROM bond_hidden h JOIN bond_members m ON m.bond_id = h.bond_id WHERE m.user_id = ?)""",
            (other, user_id),
        ).fetchone()[0]
        link = pairs.between(conn, user_id, other)
        people.append({"user": users.public(conn, other), "lamps": lamps, "connection": link})
    # 只说人数，不说是谁，也不说是哪件事
    return {"people": people, "same_wish": sum(bool(mine & _wishes(conn, i)) for i in present)}
