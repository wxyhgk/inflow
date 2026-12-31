"""两个人认不认识。只读，连接怎么建立和结束由 connections.py 管。"""

import sqlite3

from .. import db

LIVE = ("pending", "accepted")


def between(conn: sqlite3.Connection, a: int, b: int) -> dict | None:
    """两人之间最近的一条连接；进行中的总是最近的，因为它存在时不能再发起新的。"""
    return db.row(
        conn.execute(
            """SELECT id, status FROM connections
               WHERE (requester_id = ? AND target_id = ?) OR (requester_id = ? AND target_id = ?)
               ORDER BY id DESC LIMIT 1""",
            (a, b, b, a),
        ).fetchone()
    )


def is_live(conn: sqlite3.Connection, a: int, b: int) -> bool:
    link = between(conn, a, b)
    return link is not None and link["status"] in LIVE


def are_connected(conn: sqlite3.Connection, a: int, b: int) -> bool:
    link = between(conn, a, b)
    return link is not None and link["status"] == "accepted"
