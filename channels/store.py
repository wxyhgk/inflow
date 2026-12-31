"""谁对应哪个令牌、哪些消息处理过、收到了哪里。只有本机用户能读；平台标识只存摘要。"""

import hashlib
import os
import sqlite3
import time
from pathlib import Path

KEEP = 3 * 86400  # 处理过的消息记三天，比平台补发的时间长得多


def _digest(*parts: str) -> str:
    return hashlib.sha256("\0".join(parts).encode()).hexdigest()


class Store:
    def __init__(self, path: Path):
        path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        os.close(os.open(path, os.O_RDWR | os.O_CREAT, 0o600))
        path.chmod(0o600)
        self.db = sqlite3.connect(path, timeout=10, isolation_level=None)
        self.db.executescript(
            """CREATE TABLE IF NOT EXISTS people (who TEXT PRIMARY KEY, token TEXT NOT NULL);
               CREATE TABLE IF NOT EXISTS linked (who TEXT PRIMARY KEY);
               CREATE TABLE IF NOT EXISTS seen (message TEXT PRIMARY KEY, at REAL NOT NULL);
               CREATE TABLE IF NOT EXISTS marks (name TEXT PRIMARY KEY, value TEXT NOT NULL);"""
        )

    def token(self, channel: str, person: str) -> str | None:
        found = self.db.execute("SELECT token FROM people WHERE who = ?", (_digest(channel, person),)).fetchone()
        return found[0] if found else None

    def remember(self, channel: str, person: str, token: str, linked: bool = False) -> None:
        """linked：这是他在网页上的那个人，不是聊天里自动加入的。"""
        who = _digest(channel, person)
        self.db.execute("INSERT OR REPLACE INTO people VALUES (?, ?)", (who, token))
        self.db.execute("INSERT OR IGNORE INTO linked VALUES (?)" if linked else "DELETE FROM linked WHERE who = ?", (who,))

    def is_linked(self, channel: str, person: str) -> bool:
        return self.db.execute("SELECT 1 FROM linked WHERE who = ?", (_digest(channel, person),)).fetchone() is not None

    def forget(self, channel: str, person: str) -> None:
        who = _digest(channel, person)
        self.db.execute("DELETE FROM people WHERE who = ?", (who,))
        self.db.execute("DELETE FROM linked WHERE who = ?", (who,))

    def first_time(self, channel: str, message: str) -> bool:
        """处理之前就记下：宁可漏一条，也不把同一件事记两遍。"""
        now = time.time()
        self.db.execute("DELETE FROM seen WHERE at < ?", (now - KEEP,))
        added = self.db.execute("INSERT OR IGNORE INTO seen VALUES (?, ?)", (_digest(channel, message), now))
        return added.rowcount == 1

    def mark(self, name: str) -> str:
        found = self.db.execute("SELECT value FROM marks WHERE name = ?", (_digest(name),)).fetchone()
        return found[0] if found else ""

    def set_mark(self, name: str, value: str) -> None:
        self.db.execute("INSERT OR REPLACE INTO marks VALUES (?, ?)", (_digest(name), value))

    def close(self) -> None:
        self.db.close()
