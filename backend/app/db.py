import sqlite3
from collections.abc import Iterable
from datetime import datetime, timezone
from pathlib import Path

from . import config

SCHEMA_VERSION = 7
# 这些旧版本只比现在少几张表：重跑一遍 schema.sql（全是 IF NOT EXISTS）就能补齐，数据不动。
UPGRADABLE = {1, 2, 3, 4, 5, 6}
# 7：bonds 多了 friends。约束不能直接改，只好放到一边、按新的样子重建、再放回来，编号都不变。
_ASIDE = """
CREATE TABLE bonds_was AS SELECT * FROM bonds;
CREATE TABLE bonds_seq AS SELECT seq FROM sqlite_sequence WHERE name = 'bonds';
DROP TRIGGER IF EXISTS bonds_without_anyone;
DROP TABLE bonds;
"""
_BACK = """
INSERT INTO bonds (id, kind, name, created_at) SELECT id, kind, name, created_at FROM bonds_was;
DELETE FROM sqlite_sequence WHERE name = 'bonds';
INSERT INTO sqlite_sequence (name, seq) SELECT 'bonds', seq FROM bonds_seq;
DROP TABLE bonds_was;
DROP TABLE bonds_seq;
"""
SCHEMA_PATH = Path(__file__).with_name("schema.sql")


def db_path() -> Path:
    return config.db_path()


def connect(path: str | Path | None = None) -> sqlite3.Connection:
    target = Path(path) if path is not None else db_path()
    target.parent.mkdir(parents=True, exist_ok=True)
    # FastAPI 可能在不同线程里打开和使用同一个请求的连接。
    conn = sqlite3.connect(target, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 5000")
    return conn


def _tables(conn: sqlite3.Connection) -> list[str]:
    found = conn.execute(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT GLOB 'sqlite_*'"
    )
    return [r["name"] for r in found]


def init_db(conn: sqlite3.Connection) -> None:
    """建表，或把旧版本补齐。已是当前版本时什么也不做，也不影响调用者未提交的事务。"""
    # 先看表再看版本：另一个进程恰好在中间建完表时，读到的版本已是最新，不会误报。
    has_tables = bool(_tables(conn))
    version = conn.execute("PRAGMA user_version").fetchone()[0]
    if version == SCHEMA_VERSION:
        return
    if version not in UPGRADABLE and (version != 0 or has_tables):
        raise RuntimeError(
            f"数据库结构版本不符：需要 {SCHEMA_VERSION}，实际是 {version}。"
            "请把旧的数据库文件移走，或用 LIFELIST_DB 指定新文件，然后重新启动。"
        )
    old = conn.execute("SELECT 1 FROM sqlite_master WHERE name = 'bonds' AND sql NOT LIKE '%''friends''%'").fetchone()
    aside, back = (_ASIDE, _BACK) if old else ("", "")
    # 拆掉 bonds 时外键要先关上，不然成员会跟着删光；这个开关只在事务外面有效。
    # executescript 会先提交已有事务，且自身不开事务；显式 BEGIN/COMMIT 让建表和版本号一起生效。
    try:
        conn.executescript(
            f"PRAGMA foreign_keys = OFF;\nBEGIN IMMEDIATE;\n{aside}{SCHEMA_PATH.read_text(encoding='utf-8')}\n{back}"
            f"PRAGMA user_version = {SCHEMA_VERSION};\nCOMMIT;"
        )
    except BaseException:
        conn.rollback()
        raise
    finally:
        conn.execute("PRAGMA foreign_keys = ON")


def reset_db(conn: sqlite3.Connection) -> None:
    """清空所有业务表并让 id 从 1 重新开始。不提交，由调用者决定。"""
    # 所有外键都是 CASCADE 或 SET NULL，所以删除顺序无关紧要。
    for table in _tables(conn):
        conn.execute(f'DELETE FROM "{table}"')
    conn.execute("DELETE FROM sqlite_sequence")


def is_empty(conn: sqlite3.Connection) -> bool:
    return conn.execute("SELECT 1 FROM users LIMIT 1").fetchone() is None


def now() -> str:
    """固定精度的 UTC 时间，按文本排序即按时间排序。"""
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def row(r: sqlite3.Row | None) -> dict | None:
    return None if r is None else dict(r)


def rows(rs: Iterable[sqlite3.Row]) -> list[dict]:
    return [dict(r) for r in rs]
