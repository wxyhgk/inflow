"""一个人对别人露出来的样子。最底层，谁都可以用，它不依赖任何功能。"""

import sqlite3

from .. import db


def public(conn: sqlite3.Connection, user_id: int) -> dict:
    return db.row(
        conn.execute("SELECT id, display_name, city, bio, avatar_hue FROM users WHERE id = ?", (user_id,)).fetchone()
    )


def is_real(conn: sqlite3.Connection, user_id: int) -> bool:
    """现场加入的人，以及正在用这台电脑的主人。"""
    found = conn.execute("SELECT 1 FROM users WHERE id = ? AND (is_fictional = 0 OR is_me = 1)", (user_id,))
    return found.fetchone() is not None


def twin_available(conn: sqlite3.Connection, user_id: int) -> bool:
    found = conn.execute(
        "SELECT 1 FROM persona_consents WHERE user_id = ? AND status = 'granted' AND audience = 'connections'",
        (user_id,),
    )
    return found.fetchone() is not None
