"""直接验证数据库约束会拒绝坏数据。只用空库，不依赖 seed。"""

import sqlite3
from datetime import datetime, timedelta

import pytest

from app import db

T = "2026-12-30T08:00:00.000+00:00"

# 每张表一行合法数据；测试只改动要验证的那一列。
VALID = {
    "users": {"display_name": "虚构甲", "city": "杭州", "bio": "虚构人物", "avatar_hue": 200},
    "items": {"user_id": 1, "title": "看日出", "target_year": 2026, "created_at": T},
    "explorations": {"user_id": 1, "item_id": 1, "created_at": T, "updated_at": T},
    "exploration_answers": {"exploration_id": 1, "step": 1, "question": "问", "answer": "答", "created_at": T},
    "match_profiles": {
        "user_id": 1, "exploration_id": 1, "activity_key": "sunrise_hike", "need_key": "companionship", "created_at": T,
    },
    "connections": {
        "requester_id": 1, "target_id": 2, "activity_key": "sunrise_hike", "need_key": "companionship",
        "created_at": T, "updated_at": T,
    },
    "messages": {"connection_id": 1, "sender_id": 1, "body": "你好", "created_at": T},
    "deep_links": {"connection_id": 1, "created_at": T, "updated_at": T},
    "deep_link_answers": {"deep_link_id": 1, "user_id": 1, "layer": 1, "answer": "答", "created_at": T},
    "persona_consents": {"user_id": 1, "status": "granted", "audience": "self", "granted_at": T},
    "twin_messages": {"owner_id": 1, "viewer_id": 1, "role": "user", "body": "你好", "created_at": T},
    "device_state": {"user_id": 1, "exploration_id": 1, "updated_at": T},
    "device_events": {"user_id": 1, "kind": "tap", "created_at": T},
    "media": {"item_id": 1, "mime": "image/png", "created_at": T},
    "scene_readings": {"item_id": 1, "title": "看日出", "scene_json": "{}", "created_at": T},
    "guests": {"user_id": 1, "token_hash": "x", "created_at": T},
    "deep_link_invites": {"deep_link_id": 1, "inviter_id": 1},
    "bonds": {"kind": "couple", "created_at": T},
    "bond_members": {"bond_id": 1, "user_id": 1, "state": "together", "since": T},
    "bond_hidden": {"bond_id": 1, "item_id": 1},
    "surprises": {"bond_id": 1, "made_by": 1, "form": "star", "seed": 1, "one": 1, "made_at": T},
    "surprise_openings": {"surprise_id": 1, "user_id": 1},
    "personal_links": {"user_id": 1, "code": "x"},
    "passes": {"token_hash": "x", "user_id": 1, "created_at": T},
}


def add(conn, table, **changes):
    values = VALID[table] | changes
    marks = ", ".join("?" * len(values))
    cur = conn.execute(f"INSERT INTO {table} ({', '.join(values)}) VALUES ({marks})", tuple(values.values()))
    return cur.lastrowid


def count(conn, table):
    return conn.execute(f"SELECT count(*) FROM {table}").fetchone()[0]


def rejects(conn, table, **changes):
    before = count(conn, table)
    with pytest.raises(sqlite3.IntegrityError):
        add(conn, table, **changes)
    assert count(conn, table) == before


@pytest.fixture
def empty():
    c = db.connect()
    db.init_db(c)
    yield c
    c.close()


@pytest.fixture
def base(empty):
    """两个人，其它每张表各一行。"""
    add(empty, "users", is_me=1)
    for table in VALID:
        add(empty, table)
    empty.commit()
    return empty


# ---- 连接与建表 ----


def test_connect_creates_parent_dir_and_sets_options(tmp_path):
    path = tmp_path / "a" / "b" / "x.db"
    c = db.connect(path)
    assert path.exists()
    assert c.execute("PRAGMA foreign_keys").fetchone()[0] == 1
    assert c.execute("PRAGMA busy_timeout").fetchone()[0] > 0
    assert c.execute("SELECT 7 AS n").fetchone()["n"] == 7
    c.close()


def test_connect_uses_configured_path(tmp_path):
    db.connect().close()
    assert db.db_path() == tmp_path / "test.db"
    assert (tmp_path / "test.db").exists()


def test_init_creates_every_table(empty):
    assert set(db._tables(empty)) == set(VALID)
    assert empty.execute("PRAGMA user_version").fetchone()[0] == db.SCHEMA_VERSION


def test_init_survives_close_without_commit():
    first = db.connect()
    db.init_db(first)
    first.close()
    second = db.connect()
    assert db.is_empty(second)
    second.close()


def test_init_again_keeps_data_and_does_not_commit_callers_work(empty):
    add(empty, "users")
    empty.commit()
    add(empty, "users")
    db.init_db(empty)
    assert empty.in_transaction
    empty.rollback()
    assert count(empty, "users") == 1


LINKS = ["passes", "personal_links"]
BONDS = [*LINKS, "surprise_openings", "surprises", "bond_hidden", "bond_members", "bonds"]


@pytest.mark.parametrize(("version", "missing"), [
    (1, [*BONDS, "deep_link_invites", "guests", "scene_readings", "media"]),
    (3, [*BONDS, "deep_link_invites", "guests"]),
    (4, BONDS),
    (5, LINKS),
    (6, []),
])
def test_init_upgrades_earlier_versions_without_touching_data(empty, version, missing):
    add(empty, "users")
    add(empty, "items")
    for table in missing:
        empty.execute(f"DROP TABLE {table}")
    empty.execute(f"PRAGMA user_version = {version}")
    empty.commit()
    db.init_db(empty)
    assert set(db._tables(empty)) == set(VALID)
    assert (count(empty, "users"), count(empty, "items")) == (1, 1)
    assert empty.execute("PRAGMA user_version").fetchone()[0] == db.SCHEMA_VERSION


def test_upgrade_makes_room_for_friends_and_keeps_every_bond(base):
    """第 6 版的 bonds 只认 couple 和 family。重建以后成员、藏起来的、惊喜一样不少，编号也不重来。"""
    base.commit()
    old = base.execute("SELECT sql FROM sqlite_master WHERE name = 'bonds'").fetchone()[0].replace(", 'friends'", "")
    base.executescript(f"""PRAGMA foreign_keys = OFF; DROP TRIGGER bonds_without_anyone; DROP TABLE bonds; {old};
        INSERT INTO bonds VALUES (1, 'couple', '', '{T}'), (2, 'family', '我们家', '{T}');
        UPDATE sqlite_sequence SET seq = 9 WHERE name = 'bonds';
        PRAGMA user_version = 6; PRAGMA foreign_keys = ON;""")
    rejects(base, "bonds", kind="friends")
    base.rollback()
    before = {t: [tuple(r) for r in base.execute(f"SELECT * FROM {t}")] for t in VALID}
    db.init_db(base)
    assert {t: [tuple(r) for r in base.execute(f"SELECT * FROM {t}")] for t in VALID} == before
    assert set(db._tables(base)) == set(VALID)
    assert base.execute("PRAGMA foreign_key_check").fetchall() == []
    assert base.execute("PRAGMA foreign_keys").fetchone()[0] == 1
    assert add(base, "bonds", kind="friends") == 10
    base.execute("DELETE FROM bond_members")  # 人都走了，关系也跟着没有
    assert base.execute("SELECT id FROM bonds ORDER BY id").fetchall()[0][0] == 2
    base.execute("DELETE FROM users WHERE id = 1")
    assert count(base, "surprises") == 0


def test_init_rejects_other_version(empty):
    empty.execute("PRAGMA user_version = 99")
    with pytest.raises(RuntimeError, match="99"):
        db.init_db(empty)


def test_init_rejects_unversioned_existing_tables():
    c = db.connect()
    c.execute("CREATE TABLE users (id INTEGER)")
    with pytest.raises(RuntimeError, match="版本不符"):
        db.init_db(c)
    c.close()


def test_failed_init_leaves_nothing_behind(tmp_path, monkeypatch):
    broken = tmp_path / "broken.sql"
    broken.write_text("CREATE TABLE half (id INTEGER); CREATE TABLE oops (;", encoding="utf-8")
    c = db.connect()
    with monkeypatch.context() as m:
        m.setattr(db, "SCHEMA_PATH", broken)
        with pytest.raises(sqlite3.OperationalError):
            db.init_db(c)
    assert not c.in_transaction
    assert db._tables(c) == []
    db.init_db(c)
    assert set(db._tables(c)) == set(VALID)
    c.close()


# ---- 清空 ----


def test_reset_clears_everything_and_restarts_ids(base):
    assert not db.is_empty(base)
    assert all(count(base, t) for t in VALID)
    db.reset_db(base)
    assert db.is_empty(base)
    assert [t for t in VALID if count(base, t)] == []
    assert add(base, "users") == 1
    assert add(base, "items") == 1


def test_reset_is_left_for_the_caller_to_commit(base):
    db.reset_db(base)
    base.rollback()
    assert all(count(base, t) for t in VALID)
    assert add(base, "users") == 3


def test_deleted_ids_are_not_reused(base):
    base.execute("DELETE FROM items WHERE id = 1")
    assert add(base, "items") == 2


# ---- 约束 ----


@pytest.mark.parametrize(
    ("table", "changes"),
    [
        ("users", {"is_me": 1}),  # 已经有一个「我」
        ("users", {"is_me": 2}),
        ("items", {"title": ""}),
        ("items", {"title": " \n\t\u3000"}),
        ("items", {"status": "later"}),
        ("items", {"regret_level": 4}),
        ("items", {"regret_level": -1}),
        ("items", {"target_year": "明年"}),
        ("items", {"status": "done"}),  # 完成却没有日期
        ("items", {"completed_on": "2026-12-30"}),  # 未完成却有日期
        ("items", {"status": "done", "completed_on": "2026-02-31"}),
        ("items", {"status": "done", "completed_on": "昨天"}),
        ("items", {"user_id": 99}),
        ("explorations", {}),  # 同一事项已有 active
        ("explorations", {"status": "confirmed"}),
        ("explorations", {"status": "abandoned", "confirmed_need": "courage"}),
        ("explorations", {"status": "abandoned", "step": 5}),
        ("explorations", {"status": "abandoned", "step": 0}),
        ("explorations", {"status": "abandoned", "candidates_json": "{}"}),
        ("explorations", {"status": "abandoned", "candidates_json": "不是 JSON"}),
        ("explorations", {"status": "abandoned", "item_id": 99}),
        ("exploration_answers", {}),  # 同一步重复回答
        ("exploration_answers", {"step": 4}),
        ("match_profiles", {}),
        ("match_profiles", {"need_key": "courage", "active": 2}),
        ("match_profiles", {"need_key": "courage", "exploration_id": 99}),
        ("connections", {"target_id": 1}),  # 连自己
        ("connections", {}),
        ("connections", {"requester_id": 2, "target_id": 1}),  # 反方向也算重复
        ("connections", {"need_key": "courage", "status": "accepted"}),  # 换需求也不行
        ("connections", {"status": "unknown"}),
        ("messages", {"body": " \n"}),
        ("messages", {"connection_id": 99}),
        ("messages", {"sender_id": 99}),
        ("messages", {"simulated": 5}),
        ("deep_links", {}),
        ("deep_links", {"status": "active"}),
        ("deep_links", {"status": "ended", "layer": 5}),
        ("deep_link_answers", {}),
        ("deep_link_answers", {"layer": 4}),
        ("persona_consents", {}),
        ("persona_consents", {"user_id": 2, "audience": "public"}),
        ("persona_consents", {"user_id": 2, "tone_json": "[]"}),
        ("persona_consents", {"user_id": 2, "allowed_topics_json": "{}"}),
        ("persona_consents", {"user_id": 2, "status": "revoked"}),  # 没有撤回时间
        ("persona_consents", {"user_id": 2, "status": "revoked", "revoked_at": T, "tone_json": '{"openers":["嗯"]}'}),
        ("twin_messages", {"role": "system"}),
        ("device_state", {"user_id": 2, "page": "settings"}),
        ("device_state", {"user_id": 2, "shielded": 2}),
        ("device_events", {"user_id": 99}),
    ],
)
def test_bad_rows_are_rejected(base, table, changes):
    rejects(base, table, **changes)


def test_revoking_requires_clearing_tone(base):
    base.execute("""UPDATE persona_consents SET tone_json = '{"openers":["嗯"]}'""")
    with pytest.raises(sqlite3.IntegrityError):
        base.execute("UPDATE persona_consents SET status = 'revoked', revoked_at = ?", (T,))
    base.execute("UPDATE persona_consents SET status = 'revoked', revoked_at = ?, tone_json = '{}'", (T,))


def test_done_item_with_date_is_accepted(base):
    add(base, "items", status="done", completed_on="2026-12-30", regret_level=0)


def test_defaults_are_private_and_unfinished(base):
    item = base.execute("SELECT * FROM items").fetchone()
    assert (item["status"], item["regret_level"], item["note"], item["completed_on"]) == ("open", 0, "", None)
    device = base.execute("SELECT * FROM device_state").fetchone()
    assert (device["page"], device["cursor"], device["shielded"], device["muted"]) == ("clock", 0, 1, 0)
    assert base.execute("SELECT is_fictional FROM users").fetchone()[0] == 1


@pytest.mark.parametrize("ended", ["abandoned", "confirmed"])
def test_new_exploration_allowed_after_previous_one_ends(base, ended):
    need = "courage" if ended == "confirmed" else None
    base.execute("UPDATE explorations SET status = ?, confirmed_need = ?", (ended, need))
    add(base, "explorations")
    rejects(base, "explorations")


@pytest.mark.parametrize("ended", ["declined", "closed"])
def test_pair_can_reconnect_after_ending(base, ended):
    base.execute("UPDATE connections SET status = ?", (ended,))
    add(base, "connections", requester_id=2, target_id=1)
    rejects(base, "connections")


@pytest.mark.parametrize("ended", ["declined", "ended"])
def test_deep_link_can_be_invited_again_after_ending(base, ended):
    base.execute("UPDATE deep_links SET status = ?", (ended,))
    add(base, "deep_links")
    rejects(base, "deep_links")


# ---- 级联 ----


def test_deleting_item_removes_what_came_from_it(base):
    base.execute("DELETE FROM items WHERE id = 1")
    for table in ("explorations", "exploration_answers", "match_profiles"):
        assert count(base, table) == 0
    assert base.execute("SELECT exploration_id FROM device_state").fetchone()[0] is None
    assert count(base, "connections") == 1


def test_deleting_connection_removes_messages_and_deep_links(base):
    base.execute("DELETE FROM connections WHERE id = 1")
    for table in ("messages", "deep_links", "deep_link_answers"):
        assert count(base, table) == 0


def test_common_lookups_use_indexes(empty):
    queries = [
        "SELECT * FROM items WHERE user_id = 1",
        "SELECT * FROM explorations WHERE item_id = 1",
        "SELECT * FROM match_profiles WHERE activity_key = 'a' AND need_key = 'b' AND active = 1",
        "SELECT * FROM connections WHERE requester_id = 1 OR target_id = 1",
        "SELECT * FROM messages WHERE connection_id = 1",
        "SELECT * FROM deep_links WHERE connection_id = 1",
        "SELECT * FROM twin_messages WHERE viewer_id = 1 AND owner_id = 2",
        "SELECT * FROM device_events WHERE user_id = 1 ORDER BY id DESC",
    ]
    for query in queries:
        plan = " ".join(r["detail"] for r in empty.execute(f"EXPLAIN QUERY PLAN {query}"))
        assert "SCAN" not in plan, f"{query}: {plan}"


# ---- 小工具 ----


def test_now_is_utc_iso():
    assert datetime.fromisoformat(db.now()).utcoffset() == timedelta(0)


def test_row_helpers(base):
    found = base.execute("SELECT id FROM users ORDER BY id")
    assert db.rows(found) == [{"id": 1}, {"id": 2}]
    assert db.row(base.execute("SELECT id FROM users WHERE id = 2").fetchone()) == {"id": 2}
    assert db.row(None) is None
