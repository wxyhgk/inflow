"""我的链接：?id=小满-7k3q9f2m。每人一个，固定不变；在哪台设备上打开，都是同一个人。

认人只看最后那一串，前面的名字是给人看的，改了名旧链接照样能用。
"""

import re
import secrets
import sqlite3
import time
from collections import deque

from .. import db
from ..errors import api_error
from . import people, users

LETTERS = "abcdefghjkmnpqrstuvwxyz23456789"  # 去掉了 0 o 1 l i
LONG = 8
SHOWN = 6  # 名字只带前几个字，二维码才不会太密
WRONG = (10 * 60, 10)  # 多少秒内，同一台设备最多试错几次
_wrong: dict[str, deque[float]] = {}


def mine(conn: sqlite3.Connection, user_id: int) -> str:
    """第一次要的时候才生成。"""
    code = "".join(secrets.choice(LETTERS) for _ in range(LONG))
    conn.execute("INSERT INTO personal_links (user_id, code) VALUES (?, ?) ON CONFLICT (user_id) DO NOTHING", (user_id, code))
    code = conn.execute("SELECT code FROM personal_links WHERE user_id = ?", (user_id,)).fetchone()["code"]
    name = "".join(c for c in users.public(conn, user_id)["display_name"] if c.isalnum())[:SHOWN]
    return f"{name}-{code}" if name else code


def _useless(status: int, code: str) -> Exception:
    return api_error(status, code, "这个链接用不了。")


def find(conn: sqlite3.Connection, given: str, source: str) -> int:
    """这个链接是谁的。猜错几次就先不理这台设备。"""
    now, late = time.monotonic(), time.monotonic() - WRONG[0]
    for key in [k for k, times in _wrong.items() if times[-1] < late]:
        del _wrong[key]
    times = _wrong.get(source, deque())
    while times and times[0] < late:
        times.popleft()
    if len(times) >= WRONG[1]:
        raise _useless(429, "link_limit")
    code = re.search(rf"(?:^|-)([{LETTERS}]{{{LONG}}})$", given.strip().lower())
    found = code and conn.execute("SELECT user_id FROM personal_links WHERE code = ?", (code[1],)).fetchone()
    if not found:
        times.append(now)
        _wrong[source] = times
        raise _useless(404, "bad_link")
    return found["user_id"]


def let_in(conn: sqlite3.Connection, user_id: int) -> str:
    """给这台设备一个它自己的令牌。"""
    token = secrets.token_urlsafe(24)
    conn.execute("INSERT INTO passes (token_hash, user_id, created_at) VALUES (?, ?, ?)", (people.digest(token), user_id, db.now()))
    return token
